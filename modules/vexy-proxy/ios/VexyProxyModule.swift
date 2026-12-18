import ExpoModulesCore
import Foundation
import Security
import React   // RCTSetCustomNSURLSessionConfigurationProvider

// MARK: - Config and storage

struct ProxyConfig {
  let type: String          // "http" | "socks"
  let host: String
  let port: Int
  let username: String?
  let password: String?
  let bypassLocal: Bool

  init?(_ map: [String: Any]?) {
    guard let map = map,
          let type = (map["type"] as? String)?.lowercased(), type == "http" || type == "socks",
          let host = (map["host"] as? String)?.trimmingCharacters(in: .whitespaces), !host.isEmpty,
          let port = (map["port"] as? NSNumber)?.intValue, (1...65535).contains(port) else { return nil }
    self.type = type; self.host = host; self.port = port
    self.username = (map["username"] as? String).flatMap { $0.isEmpty ? nil : $0 }
    self.password = (map["password"] as? String).flatMap { $0.isEmpty ? nil : $0 }
    self.bypassLocal = (map["bypassLocal"] as? Bool) ?? true
  }

  init(type: String, host: String, port: Int, username: String?, password: String?, bypassLocal: Bool) {
    self.type = type; self.host = host; self.port = port
    self.username = username; self.password = password; self.bypassLocal = bypassLocal
  }

  /// URLSession's connectionProxyDictionary. HTTP covers http and https
  /// (CONNECT); SOCKS resolves target hosts on the proxy. Keys without a
  /// public iOS constant are used by their documented string values.
  var dictionary: [AnyHashable: Any] {
    var d: [AnyHashable: Any] = [:]
    if type == "socks" {
      d["SOCKSEnable"] = 1
      d["SOCKSProxy"] = host
      d["SOCKSPort"] = port
      if let u = username { d[kCFStreamPropertySOCKSUser as String] = u; d[kCFStreamPropertySOCKSPassword as String] = password ?? "" }
    } else {
      d[kCFNetworkProxiesHTTPEnable as String] = 1
      d[kCFNetworkProxiesHTTPProxy as String] = host
      d[kCFNetworkProxiesHTTPPort as String] = port
      d["HTTPSEnable"] = 1
      d["HTTPSProxy"] = host
      d["HTTPSPort"] = port
      if let u = username { d[kCFProxyUsernameKey as String] = u; d[kCFProxyPasswordKey as String] = password ?? "" }
    }
    if bypassLocal {
      d["ExceptionsList"] = ["localhost", "*.local", "127.0.0.1", "10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16", "169.254.0.0/16"]
      d["ExcludeSimpleHostnames"] = 1
    }
    return d
  }
}

/// Settings in UserDefaults; the password in the Keychain.
enum ProxyStore {
  private static let key = "vexy.proxy.v1"
  private static let service = "vexy.proxy"

  static func load() -> ProxyConfig? {
    guard let m = UserDefaults.standard.dictionary(forKey: key),
          let type = m["type"] as? String, let host = m["host"] as? String, let port = m["port"] as? Int else { return nil }
    return ProxyConfig(type: type, host: host, port: port, username: m["username"] as? String,
                       password: readPassword(), bypassLocal: (m["bypassLocal"] as? Bool) ?? true)
  }

  static func save(_ c: ProxyConfig?) {
    deletePassword()
    guard let c = c else { UserDefaults.standard.removeObject(forKey: key); return }
    var m: [String: Any] = ["type": c.type, "host": c.host, "port": c.port, "bypassLocal": c.bypassLocal]
    if let u = c.username { m["username"] = u }
    UserDefaults.standard.set(m, forKey: key)
    if let p = c.password { writePassword(p) }
  }

  private static func query() -> [String: Any] {
    [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service, kSecAttrAccount as String: "proxy"]
  }
  private static func writePassword(_ p: String) {
    var q = query()
    q[kSecValueData as String] = Data(p.utf8)
    q[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
    SecItemAdd(q as CFDictionary, nil)
  }
  private static func readPassword() -> String? {
    var q = query()
    q[kSecReturnData as String] = true
    q[kSecMatchLimit as String] = kSecMatchLimitOne
    var out: AnyObject?
    guard SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess, let data = out as? Data else { return nil }
    return String(data: data, encoding: .utf8)
  }
  private static func deletePassword() { SecItemDelete(query() as CFDictionary) }
}

// MARK: - App launch: React Native's URLSession gets the proxy

/// React Native creates its URLSession ONCE, at the first request, from this
/// configuration — so the proxy is in force from the first request, and a
/// change applies on the next app start.
public class VexyProxyAppDelegate: ExpoAppDelegateSubscriber {
  public func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
    let cfg = ProxyStore.load()
    RCTSetCustomNSURLSessionConfigurationProvider {
      // What React Native's default configuration sets, plus the proxy.
      let c = URLSessionConfiguration.default
      c.httpShouldSetCookies = true
      c.httpCookieAcceptPolicy = .always
      c.httpCookieStorage = HTTPCookieStorage.shared
      if let cfg = cfg { c.connectionProxyDictionary = cfg.dictionary }
      return c
    }
    return true
  }
}

// MARK: - The module

public class VexyProxyModule: Module {
  private var active: ProxyConfig? = ProxyStore.load()

  public func definition() -> ModuleDefinition {
    Name("VexyProxy")

    Function("setProxy") { (config: [String: Any]?) -> Bool in
      let cfg = ProxyConfig(config)
      if config != nil && cfg == nil { throw Exception(name: "InvalidProxy", description: "Invalid proxy: type http|socks, host, port 1–65535") }
      ProxyStore.save(cfg)
      return true
    }

    Function("getStatus") { () -> [String: Any] in
      // Plain values or NSNull — no Swift optionals across the bridge.
      let saved = ProxyStore.load()
      return [
        "platform": "ios",
        "active": saved != nil,
        "type": saved?.type ?? NSNull(),
        "host": saved?.host ?? NSNull(),
        "port": saved?.port ?? NSNull(),
        "hasCredentials": saved?.username != nil,
        "bypassLocal": saved?.bypassLocal ?? true,
        "appliesImmediately": false,
        "inForce": self.active.map { "\($0.type)://\($0.host):\($0.port)" } ?? NSNull(),
        "lastError": NSNull(),
      ]
    }

    AsyncFunction("testProxy") { (config: [String: Any], url: String?, promise: Promise) in
      guard let cfg = ProxyConfig(config) else { promise.reject("InvalidProxy", "Invalid proxy"); return }
      let conf = URLSessionConfiguration.ephemeral
      conf.connectionProxyDictionary = cfg.dictionary
      conf.timeoutIntervalForRequest = 15
      let session = URLSession(configuration: conf)
      let target = URL(string: url ?? "https://api.ipify.org?format=json")!
      let started = Date()
      session.dataTask(with: target) { data, response, error in
        let ms = Int(Date().timeIntervalSince(started) * 1000)
        if let error = error {
          promise.resolve(["ok": false, "error": error.localizedDescription, "ms": ms])
        } else {
          let status = (response as? HTTPURLResponse)?.statusCode ?? 0
          let body = data.flatMap { String(data: $0.prefix(300), encoding: .utf8) } ?? ""
          promise.resolve(["ok": (200..<300).contains(status), "status": status, "ms": ms, "body": body])
        }
        session.finishTasksAndInvalidate()
      }.resume()
    }
  }
}
