package expo.modules.vexycall

import android.app.Activity
import android.app.Application
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.view.WindowManager
import com.oney.WebRTCModule.WebRTCModuleOptions
import expo.modules.core.interfaces.ApplicationLifecycleListener
import expo.modules.core.interfaces.Package
import expo.modules.core.interfaces.ReactActivityLifecycleListener

// Its own file, named *Package.kt (round 48 C6): Expo's autolinking only looks
// for packages there — inside VexyCallModule.kt it was never found, so
// WebRTC's screen-sharing service stayed off and screen sharing failed.

/** At app start: WebRTC's own screen-sharing foreground service on (Android 10+ needs one for MediaProjection). */
class VexyCallLifecycle : ApplicationLifecycleListener {
  companion object {
    /** The app on screen (the push service leaves calls to the app then). */
    @Volatile var inFront: Boolean = false
  }
  override fun onCreate(application: Application) {
    WebRTCModuleOptions.getInstance().enableMediaProjectionService = true
  }
}

/**
 * Opened by an incoming call (round 50: its full-screen part, Answer, a tap):
 * the app shows over the lock screen and turns the screen on — only for that
 * opening; the app turns it off again when the call screen goes (setOverLock).
 */
class VexyCallActivityLifecycle : ReactActivityLifecycleListener {
  private var activity: Activity? = null

  private fun overLockFor(intent: Intent?) {
    val a = activity ?: return
    val data = intent?.data ?: return
    if (data.scheme != "vexyline" || data.host != "call" || data.getQueryParameter("room") == null) return
    showOverLock(a, true)
  }

  override fun onCreate(activity: Activity, savedInstanceState: Bundle?) { this.activity = activity; overLockFor(activity.intent) }
  override fun onResume(activity: Activity) { this.activity = activity; VexyCallLifecycle.inFront = true }
  override fun onPause(activity: Activity) { VexyCallLifecycle.inFront = false }
  override fun onDestroy(activity: Activity) { VexyCallLifecycle.inFront = false; if (this.activity === activity) this.activity = null }
  override fun onNewIntent(intent: Intent): Boolean { overLockFor(intent); return false }

  companion object {
    fun showOverLock(a: Activity, on: Boolean) {
      a.runOnUiThread {
        try {
          if (Build.VERSION.SDK_INT >= 27) { a.setShowWhenLocked(on); a.setTurnScreenOn(on) }
          else {
            @Suppress("DEPRECATION")
            val f = WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
            if (on) a.window.addFlags(f) else a.window.clearFlags(f)
          }
        } catch (_: Exception) {}
      }
    }
  }
}

class VexyCallPackage : Package {
  override fun createApplicationLifecycleListeners(context: Context): List<ApplicationLifecycleListener> =
    listOf(VexyCallLifecycle())
  override fun createReactActivityLifecycleListeners(activityContext: Context): List<ReactActivityLifecycleListener> =
    listOf(VexyCallActivityLifecycle())
}
