package expo.modules.vexyproxy

import android.content.Context
import android.content.SharedPreferences
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKeys

/** A proxy: HTTP (CONNECT for https) or SOCKS5; credentials optional. */
data class ProxyConfig(
  val type: String,            // "http" | "socks"
  val host: String,
  val port: Int,
  val username: String?,
  val password: String?,
  val bypassLocal: Boolean,
) {
  companion object {
    fun from(map: Map<String, Any?>?): ProxyConfig? {
      if (map == null) return null
      val type = (map["type"] as? String)?.lowercase() ?: return null
      val host = (map["host"] as? String)?.trim().orEmpty()
      val port = (map["port"] as? Number)?.toInt() ?: return null
      if ((type != "http" && type != "socks") || host.isEmpty() || port !in 1..65535) return null
      return ProxyConfig(
        type, host, port,
        (map["username"] as? String)?.takeIf { it.isNotEmpty() },
        (map["password"] as? String)?.takeIf { it.isNotEmpty() },
        (map["bypassLocal"] as? Boolean) ?: true,
      )
    }
  }
}

/**
 * The active proxy, in memory for the selector, and persisted — encrypted
 * (the password included) — so it is in force from process start, before
 * any JavaScript runs: no request goes out directly while the app starts.
 */
object ProxyStore {
  @Volatile var config: ProxyConfig? = null
  @Volatile var lastError: String? = null

  private const val FILE = "vexy_proxy"

  private fun prefs(context: Context): SharedPreferences =
    EncryptedSharedPreferences.create(
      FILE,
      MasterKeys.getOrCreate(MasterKeys.AES256_GCM_SPEC),
      context.applicationContext,
      EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
      EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM,
    )

  fun load(context: Context) {
    config = try {
      val p = prefs(context)
      val type = p.getString("type", null)
      val host = p.getString("host", null)
      val port = p.getInt("port", 0)
      if (type == null || host == null || port == 0) null
      else ProxyConfig(type, host, port, p.getString("username", null), p.getString("password", null), p.getBoolean("bypassLocal", true))
    } catch (e: Exception) {
      lastError = "Could not read the saved proxy: ${e.message}"
      null
    }
  }

  fun save(context: Context, cfg: ProxyConfig?) {
    config = cfg
    lastError = null
    val e = prefs(context).edit().clear()
    if (cfg != null) {
      e.putString("type", cfg.type).putString("host", cfg.host).putInt("port", cfg.port)
        .putString("username", cfg.username).putString("password", cfg.password)
        .putBoolean("bypassLocal", cfg.bypassLocal)
    }
    e.apply()
  }
}
