package expo.modules.vexyproxy

import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import okhttp3.Request

class VexyProxyModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("VexyProxy")

    /** Set (or clear with null) the proxy. Applies at once; saved encrypted. */
    Function("setProxy") { config: Map<String, Any?>? ->
      val ctx = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      val cfg = ProxyConfig.from(config)
      if (config != null && cfg == null) throw IllegalArgumentException("Invalid proxy: type http|socks, host, port 1–65535")
      ProxyStore.save(ctx, cfg)
      SharedPool.reset()   // no kept-alive connection bypasses the change
      true
    }

    Function("getStatus") {
      val c = ProxyStore.config
      mapOf(
        "platform" to "android",
        "active" to (c != null),
        "type" to c?.type, "host" to c?.host, "port" to c?.port,
        "hasCredentials" to (c?.username != null),
        "bypassLocal" to (c?.bypassLocal ?: true),
        "appliesImmediately" to true,
        "lastError" to ProxyStore.lastError,
      )
    }

    /** One request through the given proxy: status, time, response head (exit IP). */
    AsyncFunction("testProxy") { config: Map<String, Any?>, url: String? ->
      val cfg = ProxyConfig.from(config) ?: throw IllegalArgumentException("Invalid proxy")
      val started = System.currentTimeMillis()
      try {
        testClient(cfg).newCall(Request.Builder().url(url ?: "https://api.ipify.org?format=json").build()).execute().use { res ->
          mapOf(
            "ok" to res.isSuccessful, "status" to res.code,
            "ms" to (System.currentTimeMillis() - started),
            "body" to (res.body?.string()?.take(300) ?: ""),
          )
        }
      } catch (e: Exception) {
        mapOf("ok" to false, "error" to (e.message ?: e.javaClass.simpleName), "ms" to (System.currentTimeMillis() - started))
      }
    }
  }
}
