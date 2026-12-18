package expo.modules.vexycall

import android.content.Context
import android.content.Intent
import androidx.core.content.ContextCompat
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * vexy-call (round 46 K2): the call keeps going when the app leaves the
 * screen. start / update / stop the foreground service; its notification's
 * buttons arrive as `onAction` events ("mute" / "leave").
 */
class VexyCallModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("VexyCall")
    Events("onAction")

    OnCreate {
      CallService.onAction = { action -> sendEvent("onAction", mapOf("action" to action)) }
      CallService.onRingAction = { action, room -> sendEvent("onAction", mapOf("action" to action, "room" to room)) }
    }
    // The JavaScript that ran the call is going away (the app closed, a
    // reload): its WebRTC connections would otherwise go on sending the
    // microphone with nothing left to mute them (round 47 K2) — close them,
    // and the call's notification goes.
    OnDestroy {
      CallService.onAction = null
      CallService.onRingAction = null
      closeWebRtc()
      appContext.reactContext?.let { ctx ->
        try { ctx.stopService(Intent(ctx, CallService::class.java)) } catch (_: Exception) {}
        CallService.running = false
      }
    }

    /** info: { title, text, muted, camera, labels: { mute, unmute, leave } } */
    Function("start") { info: Map<String, Any?> ->
      val ctx = appContext.reactContext ?: return@Function false
      apply(info)
      CallService.ensureChannel(ctx)
      return@Function try {
        ContextCompat.startForegroundService(ctx, Intent(ctx, CallService::class.java))
        true
      } catch (e: Exception) { false }
    }

    /** New text / mute / camera state: the service posts its notification again (and its types). */
    Function("update") { info: Map<String, Any?> ->
      val ctx = appContext.reactContext ?: return@Function false
      apply(info)
      if (!CallService.running) return@Function false
      return@Function try { ContextCompat.startForegroundService(ctx, Intent(ctx, CallService::class.java)); true } catch (e: Exception) { false }
    }

    Function("stop") {
      val ctx = appContext.reactContext ?: return@Function false
      ctx.stopService(Intent(ctx, CallService::class.java))
      CallService.running = false
      true
    }

    Function("isRunning") { CallService.running }

    /**
     * The app lock on screen (round 49): FLAG_SECURE — screenshots, screen
     * recordings, casting and the recents thumbnail show black while it is set.
     */
    /** An incoming call in the shade (round 50): loud when the app is away, quiet behind its own screen. */
    Function("showIncoming") { info: Map<String, Any?> ->
      val ctx = appContext.reactContext ?: return@Function false
      val room = info["room"] as? String ?: return@Function false
      @Suppress("UNCHECKED_CAST")
      val labels = (info["labels"] as? Map<String, Any?>)?.mapValues { it.value?.toString() ?: "" } ?: emptyMap()
      IncomingCall.show(ctx, room, info["caller"] as? String ?: "", info["text"] as? String ?: "", info["loud"] == true, labels)
      true
    }
    Function("cancelIncoming") { room: String? ->
      val ctx = appContext.reactContext ?: return@Function false
      IncomingCall.cancel(ctx, room)
      true
    }
    /** Declines pressed on the notification while the app was not running (host room ids). */
    Function("takeDeclines") {
      val ctx = appContext.reactContext ?: return@Function emptyList<String>()
      IncomingCall.takeDeclines(ctx)
    }
    /** May calls show over the lock screen (Android 14+ asks)? And its settings page. */
    Function("fullScreenAllowed") {
      val ctx = appContext.reactContext ?: return@Function true
      IncomingCall.fullScreenAllowed(ctx)
    }
    Function("openFullScreenSettings") {
      val ctx = appContext.reactContext ?: return@Function false
      try {
        val i = if (android.os.Build.VERSION.SDK_INT >= 34) Intent("android.settings.MANAGE_APP_USE_FULL_SCREEN_INTENT", android.net.Uri.parse("package:${ctx.packageName}"))
          else Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, ctx.packageName)
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        ctx.startActivity(i)
        true
      } catch (_: Exception) { false }
    }
    /** The call screen is gone: the app no longer shows over the lock screen. */
    Function("setOverLock") { on: Boolean ->
      val activity = appContext.currentActivity ?: return@Function false
      VexyCallActivityLifecycle.showOverLock(activity, on)
      true
    }

    Function("setSecure") { on: Boolean ->
      val activity = appContext.currentActivity ?: return@Function false
      activity.runOnUiThread {
        try {
          if (on) activity.window.addFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE)
          else activity.window.clearFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE)
        } catch (_: Exception) {}
      }
      true
    }
  }

  /** Every peer connection the WebRTC module still holds, closed (its map is private: reflection). */
  private fun closeWebRtc() {
    try {
      val rc = appContext.reactContext as? com.facebook.react.bridge.ReactContext ?: return
      val module = rc.getNativeModule(com.oney.WebRTCModule.WebRTCModule::class.java) ?: return
      val field = module.javaClass.getDeclaredField("mPeerConnectionObservers")
      field.isAccessible = true
      val map = field.get(module) as? android.util.SparseArray<*> ?: return
      val ids = (0 until map.size()).map { map.keyAt(it) }
      for (id in ids) {
        try { module.peerConnectionClose(id) } catch (_: Exception) {}
      }
    } catch (_: Throwable) {}
  }

  private fun apply(info: Map<String, Any?>) {
    (info["title"] as? String)?.let { CallService.title = it.take(80) }
    (info["text"] as? String)?.let { CallService.text = it.take(160) }
    (info["muted"] as? Boolean)?.let { CallService.muted = it }
    (info["camera"] as? Boolean)?.let { CallService.camera = it }
    (info["labels"] as? Map<*, *>)?.let { l ->
      (l["mute"] as? String)?.let { CallService.muteLabel = it }
      (l["unmute"] as? String)?.let { CallService.unmuteLabel = it }
      (l["leave"] as? String)?.let { CallService.leaveLabel = it }
    }
  }
}

