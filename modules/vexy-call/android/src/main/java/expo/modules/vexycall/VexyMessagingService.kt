package expo.modules.vexycall

import android.content.Context
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import org.json.JSONObject

/**
 * Every push reaches this first (round 50). The manifest takes
 * expo-notifications' own push service away, and this one hands that library
 * everything that is not a call (messages, the push address, deleted
 * messages), so other notifications work exactly as before.
 *
 * Round 50 fix: no compile-time link to expo-notifications (SDK 57 does not
 * expose it as a Gradle project). Its handler,
 * expo.modules.notifications.service.delegates.FirebaseMessagingDelegate, is
 * found by name when the app runs.
 *
 * A call push ("kind": "call" ringing, or "call.ring" — an assistant): the
 * app's incoming call (IncomingCall, loud) when the app is not on screen — it
 * runs even when the app was closed. "call.cancel": that ring ended — gone.
 * Expo's push service sends Android pushes as data: title, message, and the
 * sender's data as JSON in "body".
 */
class VexyMessagingService : FirebaseMessagingService() {
  private val expo: Any? by lazy {
    try {
      Class.forName("expo.modules.notifications.service.delegates.FirebaseMessagingDelegate")
        .getConstructor(Context::class.java).newInstance(this)
    } catch (_: Throwable) { null }
  }

  private fun toExpo(method: String, arg: Any?, type: Class<*>?) {
    val d = expo ?: return
    try {
      if (type == null) d.javaClass.getMethod(method).invoke(d)
      else d.javaClass.getMethod(method, type).invoke(d, arg)
    } catch (_: Throwable) {}
  }

  override fun onNewToken(token: String) = toExpo("onNewToken", token, String::class.java)
  override fun onDeletedMessages() = toExpo("onDeletedMessages", null, null)

  override fun onMessageReceived(remoteMessage: RemoteMessage) {
    val d = remoteMessage.data
    val body = try { JSONObject(d["body"] ?: "{}") } catch (_: Exception) { JSONObject() }
    val kind = body.optString("kind", "")
    val room = body.optString("room", "")
    when {
      kind == "call.cancel" && room.isNotEmpty() -> { IncomingCall.cancel(this, room); return }
      room.isNotEmpty() && ((kind == "call" && body.optBoolean("ringing", true)) || kind == "call.ring") -> {
        // On screen: the app shows its own incoming screen (it hears the call over its connection).
        if (VexyCallLifecycle.inFront) return
        IncomingCall.show(this, room, d["title"] ?: remoteMessage.notification?.title ?: "",
          d["message"] ?: remoteMessage.notification?.body ?: "", loud = true)
        return
      }
    }
    toExpo("onMessageReceived", remoteMessage, RemoteMessage::class.java)
  }
}
