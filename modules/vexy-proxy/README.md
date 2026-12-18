# vexy-proxy

HTTP and SOCKS5 proxy for **all** of the app's networking — every fetch /
XHR, including streamed replies, search and speech providers — with no
change to request code. A local Expo module (autolinked from `modules/`),
built on the Expo Modules API: New Architecture native, no third-party
native dependency.

## How it works

| | Android | iOS |
|---|---|---|
| Hook | `OkHttpClientProvider.setOkHttpClientFactory` in `Application.onCreate` (before React Native's networking builds its client, before any JS) | `RCTSetCustomNSURLSessionConfigurationProvider` at launch (React Native builds its URLSession once, at the first request) |
| Proxy | dynamic `ProxySelector` — reads the current config per connection | `connectionProxyDictionary` (HTTP + HTTPS, or SOCKS) |
| Change applies | **immediately** (the shared connection pool is emptied, so no kept-alive connection bypasses it) | **next app start** |
| HTTP auth | `proxyAuthenticator` (Proxy-Authorization on 407, CONNECT too) | proxy username/password keys |
| SOCKS5 auth | `java.net.Authenticator` (answers only for the configured proxy) | SOCKS user/password keys |
| DNS with SOCKS | on the proxy (unresolved target) | on the proxy |
| Storage | EncryptedSharedPreferences (password included) | UserDefaults + Keychain (password) |
| Local network bypass | loopback, 10/8, 172.16/12, 192.168/16, 169.254/16, *.local | same, via the exceptions list |

Rules: in force from the first request (stored natively); if the proxy fails,
requests FAIL — never silently direct; `testProxy` makes one request through a
given proxy (default https://api.ipify.org?format=json → exit IP).

## Not covered
- WebSockets (React Native's WebSocket module builds its own OkHttp client)
  and image loading (Fresco / SDWebImage) — not used for assistant traffic today.
- Downloads by expo-file-system (on-device model files) use their own client.
- In development builds, the network inspector may install its own OkHttp
  factory; test in a release/preview build.
- iOS HTTP proxy WITH a password is less reliable than on Android
  (URLSession's proxy auth); SOCKS5 with a password is the safer choice there.

## Device test plan
1. `npm uninstall react-native-tcp-socket` (not used), then rebuild
   (`npx expo run:android` / an EAS build).
2. Settings → Security and privacy → Proxy: status says "Off" (not "not in
   this build").
3. Paste a SOCKS5 proxy with login → Test → "Works — N ms, the internet sees
   you as <proxy IP>". A wrong password → "Didn't work".
4. Use → send a message to an assistant (streaming must still stream).
5. Stop the proxy server → the next request fails (does NOT go direct).
6. With "Skip it for my local network" on, the command runner on
   192.168.x.x still works.
7. Kill and reopen the app → the proxy is still in force from the first
   request; Turn off → direct again.
