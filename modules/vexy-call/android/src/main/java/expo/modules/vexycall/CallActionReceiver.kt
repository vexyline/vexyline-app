package expo.modules.vexycall

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/**
 * Decline on an incoming call's notification (round 50): the notification
 * goes; the app is told at once when it runs (`onAction { action: "decline",
 * room }`), else the decline is kept and sent when it next starts.
 */
class CallActionReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != IncomingCall.ACTION_DECLINE) return
    val room = intent.getStringExtra(IncomingCall.EXTRA_ROOM) ?: return
    IncomingCall.cancel(context, null)
    val tell = CallService.onRingAction
    if (tell != null) tell("decline", room) else IncomingCall.keepDecline(context, room)
  }
}
