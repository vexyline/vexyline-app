package expo.modules.vexycall

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat

/**
 * The call's foreground service: while it runs, Android keeps the microphone
 * (and the camera, when it is on) working with the app in the background or
 * the screen locked, and shows an ongoing notification — the call's room,
 * who is in it, and Mute / Leave — on the lock screen.
 */
class CallService : Service() {
  companion object {
    // A new id (round 48): the first one was created LOW — hidden on the lock screen,
    // and a channel's importance cannot be raised once made.
    const val CHANNEL = "vexy-call-active"
    const val NOTIFICATION_ID = 4646
    const val ACTION_MUTE = "expo.modules.vexycall.MUTE"
    const val ACTION_LEAVE = "expo.modules.vexycall.LEAVE"
    const val ACTION_OPEN = "expo.modules.vexycall.OPEN"

    /** What the notification shows now (set before start / update). */
    @Volatile var title: String = "Call"
    @Volatile var text: String = ""
    @Volatile var muted: Boolean = true
    @Volatile var camera: Boolean = false
    @Volatile var muteLabel: String = "Mute"
    @Volatile var unmuteLabel: String = "Unmute"
    @Volatile var leaveLabel: String = "Leave"
    @Volatile var running: Boolean = false

    /** The module hears the buttons. */
    @Volatile var onAction: ((String) -> Unit)? = null
    /** …and an incoming call's Decline (round 50): (action, host room id). */
    @Volatile var onRingAction: ((String, String) -> Unit)? = null

    fun ensureChannel(ctx: Context) {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (nm.getNotificationChannel(CHANNEL) == null) {
          val ch = NotificationChannel(CHANNEL, "Call in progress", NotificationManager.IMPORTANCE_DEFAULT)
          ch.description = "The call you are in — on the lock screen, with Mute and Leave"
          ch.setShowBadge(false)
          ch.setSound(null, null)
          ch.enableVibration(false)
          ch.lockscreenVisibility = Notification.VISIBILITY_PUBLIC
          nm.createNotificationChannel(ch)
        }
      }
    }
  }

  private val receiver = object : BroadcastReceiver() {
    override fun onReceive(context: Context?, intent: Intent?) {
      when (intent?.action) {
        ACTION_MUTE -> onAction?.invoke("mute")
        ACTION_LEAVE -> onAction?.invoke("leave")
      }
    }
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    val filter = IntentFilter().apply { addAction(ACTION_MUTE); addAction(ACTION_LEAVE) }
    ContextCompat.registerReceiver(this, receiver, filter, ContextCompat.RECEIVER_NOT_EXPORTED)
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    ensureChannel(this)
    val n = build()
    try {
      // Typed foreground services for the microphone / camera exist from Android 11.
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        var type = ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
        if (camera) type = type or ServiceInfo.FOREGROUND_SERVICE_TYPE_CAMERA
        startForeground(NOTIFICATION_ID, n, type)
      } else {
        startForeground(NOTIFICATION_ID, n)
      }
      running = true
    } catch (e: Exception) {
      // Not allowed now (started from the background, a permission missing): no service, the call goes on in front.
      running = false
      stopSelf()
    }
    return START_NOT_STICKY
  }

  override fun onDestroy() {
    running = false
    try { unregisterReceiver(receiver) } catch (_: Exception) {}
    super.onDestroy()
  }

  private fun pending(action: String, code: Int): PendingIntent {
    val i = Intent(action).setPackage(packageName)
    return PendingIntent.getBroadcast(this, code, i, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  fun build(): Notification {
    // Tap → the call screen (round 48): the app's own link, which the app opens on the call.
    val open = Intent(Intent.ACTION_VIEW, android.net.Uri.parse("vexyline://call")).apply {
      setPackage(packageName)
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    }
    val openPending = PendingIntent.getActivity(this, 3, open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    val icon = applicationInfo.icon.takeIf { it != 0 } ?: android.R.drawable.sym_call_outgoing
    val person = androidx.core.app.Person.Builder().setName(title).setImportant(true).build()
    val b = NotificationCompat.Builder(this, CHANNEL)
      .setSmallIcon(resources.getIdentifier("notification_icon", "drawable", packageName).takeIf { it != 0 } ?: icon)
      .setContentTitle(title)
      .setContentText(text)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setSilent(true)
      .setCategory(NotificationCompat.CATEGORY_CALL)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
      .setContentIntent(openPending)
      .addAction(0, if (muted) unmuteLabel else muteLabel, pending(ACTION_MUTE, 1))
    // The system's call layout (a red Hang up), also on the lock screen.
    try {
      b.setStyle(NotificationCompat.CallStyle.forOngoingCall(person, pending(ACTION_LEAVE, 2)))
    } catch (_: Exception) {
      b.addAction(0, leaveLabel, pending(ACTION_LEAVE, 2))
    }
    return b.build()
  }
}
