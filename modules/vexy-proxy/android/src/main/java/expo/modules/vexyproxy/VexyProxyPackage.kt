package expo.modules.vexyproxy

import android.app.Application
import android.content.Context
import com.facebook.react.modules.network.OkHttpClientFactory
import com.facebook.react.modules.network.OkHttpClientProvider
import expo.modules.core.interfaces.ApplicationLifecycleListener
import expo.modules.core.interfaces.Package
import java.net.Authenticator
import okhttp3.OkHttpClient

/**
 * Installed in Application.onCreate — before React Native's networking module
 * builds its client, and before any JavaScript runs. Every fetch / XHR (LLM
 * providers, streaming, search, speech) goes through this client, so the
 * proxy applies to all of them with no change to request code.
 */
class VexyProxyLifecycle : ApplicationLifecycleListener {
  override fun onCreate(application: Application) {
    ProxyStore.load(application)
    Authenticator.setDefault(SocksAuthenticator)
    OkHttpClientProvider.setOkHttpClientFactory(object : OkHttpClientFactory {
      override fun createNewNetworkModuleClient(): OkHttpClient =
        OkHttpClientProvider.createClientBuilder(application.applicationContext)
          .proxySelector(DynamicProxySelector())
          .proxyAuthenticator(HttpProxyAuthenticator())
          .connectionPool(SharedPool.pool)
          .build()
    })
  }
}

class VexyProxyPackage : Package {
  override fun createApplicationLifecycleListeners(context: Context): List<ApplicationLifecycleListener> =
    listOf(VexyProxyLifecycle())
}
