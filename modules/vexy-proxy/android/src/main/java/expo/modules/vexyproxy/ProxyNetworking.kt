package expo.modules.vexyproxy

import java.io.IOException
import java.net.Authenticator
import java.net.InetSocketAddress
import java.net.PasswordAuthentication
import java.net.Proxy
import java.net.ProxySelector
import java.net.SocketAddress
import java.net.URI
import java.util.concurrent.TimeUnit
import okhttp3.ConnectionPool
import okhttp3.Credentials
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.Route

/** Loopback, private ranges (RFC 1918), link-local, *.local — "your own network". */
internal fun isLocalHost(host: String): Boolean {
  val h = host.lowercase().trim('[', ']')
  if (h == "localhost" || h.endsWith(".local") || h.endsWith(".localhost")) return true
  val parts = h.split('.')
  if (parts.size == 4 && parts.all { it.toIntOrNull() in 0..255 }) {
    val a = parts[0].toInt(); val b = parts[1].toInt()
    return a == 10 || a == 127 || (a == 172 && b in 16..31) || (a == 192 && b == 168) || (a == 169 && b == 254)
  }
  return h == "::1" || h.startsWith("fe80:") || h.startsWith("fc") || h.startsWith("fd")
}

private fun proxyOf(cfg: ProxyConfig): Proxy = Proxy(
  if (cfg.type == "socks") Proxy.Type.SOCKS else Proxy.Type.HTTP,
  // Unresolved: for SOCKS the TARGET host is resolved by the proxy (no DNS
  // leak); the proxy's own address is resolved when connecting.
  InetSocketAddress.createUnresolved(cfg.host, cfg.port),
)

/** Reads the CURRENT config on every connection: changes apply at once. */
class DynamicProxySelector(private val fixed: ProxyConfig? = null) : ProxySelector() {
  override fun select(uri: URI?): List<Proxy> {
    val cfg = fixed ?: ProxyStore.config ?: return listOf(Proxy.NO_PROXY)
    val host = uri?.host ?: return listOf(Proxy.NO_PROXY)
    if (cfg.bypassLocal && isLocalHost(host)) return listOf(Proxy.NO_PROXY)
    return listOf(proxyOf(cfg))
  }

  override fun connectFailed(uri: URI?, sa: SocketAddress?, ioe: IOException?) {
    ProxyStore.lastError = "Proxy connection failed: ${ioe?.message ?: "unknown error"}"
  }
}

/** HTTP proxy: Proxy-Authorization on 407 (also for the CONNECT tunnel). */
class HttpProxyAuthenticator(private val fixed: ProxyConfig? = null) : okhttp3.Authenticator {
  override fun authenticate(route: Route?, response: Response): Request? {
    val cfg = fixed ?: ProxyStore.config ?: return null
    if (cfg.username == null) return null
    if (response.request.header("Proxy-Authorization") != null) return null   // tried; wrong credentials
    return response.request.newBuilder()
      .header("Proxy-Authorization", Credentials.basic(cfg.username, cfg.password ?: ""))
      .build()
  }
}

/**
 * SOCKS5 username/password: Java's SOCKS client asks the default
 * Authenticator (protocol "SOCKS5", host = the proxy). Answers ONLY for the
 * configured proxy over SOCKS — never for anything else asking.
 */
object SocksAuthenticator : Authenticator() {
  override fun getPasswordAuthentication(): PasswordAuthentication? {
    val cfg = ProxyStore.config ?: return null
    if (cfg.type != "socks" || cfg.username == null) return null
    if (requestingProtocol?.startsWith("SOCKS", ignoreCase = true) != true) return null
    val host = requestingHost
    if (host != null && !host.equals(cfg.host, ignoreCase = true)) return null
    return PasswordAuthentication(cfg.username, (cfg.password ?: "").toCharArray())
  }
}

/**
 * One pool for every client we build, emptied when the proxy changes —
 * otherwise kept-alive connections opened before the change would keep
 * going straight to the server.
 */
object SharedPool {
  val pool = ConnectionPool()
  fun reset() = pool.evictAll()
}

/** A one-off client through a given proxy, for "Test". */
fun testClient(cfg: ProxyConfig): OkHttpClient = OkHttpClient.Builder()
  .proxySelector(DynamicProxySelector(cfg))
  .proxyAuthenticator(HttpProxyAuthenticator(cfg))
  .connectTimeout(12, TimeUnit.SECONDS)
  .readTimeout(15, TimeUnit.SECONDS)
  .build()
