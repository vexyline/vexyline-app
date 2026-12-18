package expo.modules.vexycall

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.Person

/**
 * An INCOMING call as a notification (round 50).
 *
 *   loud   the app is not on screen (closed, in the background, the phone
 *          locked): the ringtone over and over, a full-screen call that turns
 *          the screen on over the lock screen (where Android allows it), the
 *          system's Answer / Decline layout.
 *   quiet  the app is open and its incoming screen was put away: no sound, no
 *          pop-up — only in the shade, "behind" the screen, with Answer /
 *          Decline, until the ring ends.
 *
 * Answer opens the app on `vexyline://call?room=…&answer=1`; the full-screen
 * part on `vexyline://call?room=…&ring=1`; Decline goes to CallActionReceiver
 * (the app hears it when it runs, else it is kept for its next start).
 * Gone when the ring ends: the host's "call.cancel" push, the app, or after 45 s.
 */
object IncomingCall {
  const val CHANNEL_LOUD = "vexy-call-incoming"
  const val CHANNEL_QUIET = "vexy-call-ringing"
  const val NOTIFICATION_ID = 4647
  const val ACTION_DECLINE = "expo.modules.vexycall.DECLINE"
  const val EXTRA_ROOM = "room"
  private const val PREFS = "vexy-call"

  @Volatile var currentRoom: String? = null

  fun ensureChannels(ctx: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (nm.getNotificationChannel(CHANNEL_LOUD) == null) {
      val ch = NotificationChannel(CHANNEL_LOUD, "Incoming calls", NotificationManager.IMPORTANCE_HIGH)
      ch.description = "Someone calls you: it rings, also over the lock screen"
      ch.lockscreenVisibility = Notification.VISIBILITY_PUBLIC
      ch.enableVibration(true)
      ch.vibrationPattern = longArrayOf(0, 600, 400, 600, 1200)
      val attrs = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()
      ch.setSound(ringtoneUri(ctx), attrs)
      nm.createNotificationChannel(ch)
    }
    if (nm.getNotificationChannel(CHANNEL_QUIET) == null) {
      val ch = NotificationChannel(CHANNEL_QUIET, "Ringing (app open)", NotificationManager.IMPORTANCE_LOW)
      ch.description = "A call ringing while the app is open: in the shade, with Answer and Decline"
      ch.setSound(null, null)
      ch.enableVibration(false)
      ch.setShowBadge(false)
      ch.lockscreenVisibility = Notification.VISIBILITY_PUBLIC
      nm.createNotificationChannel(ch)
    }
  }

  /** The app's own ringtone (res/raw/call_ring, put there by expo-notifications), else the phone's. */
  private fun ringtoneUri(ctx: Context): Uri {
    val id = ctx.resources.getIdentifier("call_ring", "raw", ctx.packageName)
    return if (id != 0) Uri.parse("android.resource://${ctx.packageName}/$id")
    else RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)
  }

  private fun link(ctx: Context, room: String, extra: String, code: Int): PendingIntent {
    val uri = Uri.parse("vexyline://call?room=${Uri.encode(room)}&$extra=1")
    val i = Intent(Intent.ACTION_VIEW, uri).apply {
      setPackage(ctx.packageName)
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
    }
    return PendingIntent.getActivity(ctx, code, i, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  private fun decline(ctx: Context, room: String): PendingIntent {
    val i = Intent(ctx, CallActionReceiver::class.java).setAction(ACTION_DECLINE).putExtra(EXTRA_ROOM, room)
    return PendingIntent.getBroadcast(ctx, 7, i, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  /** May this app show a call over the lock screen (Android 14 asks the person)? */
  fun fullScreenAllowed(ctx: Context): Boolean {
    if (Build.VERSION.SDK_INT < 34) return true
    val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    return try { nm.canUseFullScreenIntent() } catch (_: Exception) { true }
  }

  fun show(ctx: Context, room: String, caller: String, text: String, loud: Boolean, labels: Map<String, String> = emptyMap()) {
    ensureChannels(ctx)
    currentRoom = room
    val icon = ctx.resources.getIdentifier("notification_icon", "drawable", ctx.packageName).takeIf { it != 0 }
      ?: ctx.applicationInfo.icon.takeIf { it != 0 } ?: android.R.drawable.sym_call_incoming
    val answer = link(ctx, room, "answer", 5)
    val no = decline(ctx, room)
    val b = NotificationCompat.Builder(ctx, if (loud) CHANNEL_LOUD else CHANNEL_QUIET)
      .setSmallIcon(icon)
      .setContentTitle(caller.ifBlank { "Vexyline" })
      .setContentText(text)
      .setCategory(NotificationCompat.CATEGORY_CALL)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setOngoing(true)
      .setAutoCancel(false)
      .setTimeoutAfter(45_000)
      .setContentIntent(link(ctx, room, "ring", 4))
      .setPriority(if (loud) NotificationCompat.PRIORITY_MAX else NotificationCompat.PRIORITY_LOW)
    if (loud) {
      b.setFullScreenIntent(link(ctx, room, "ring", 6), true)
      val person = Person.Builder().setName(caller.ifBlank { "Vexyline" }).setImportant(true).build()
      try {
        b.setStyle(NotificationCompat.CallStyle.forIncomingCall(person, no, answer))
      } catch (_: Exception) {
        b.addAction(0, labels["decline"] ?: "Decline", no).addAction(0, labels["answer"] ?: "Answer", answer)
      }
    } else {
      // No CallStyle here: Android wants a full-screen intent (or a service) with it, and this one must not pop up.
      b.setSilent(true).setOnlyAlertOnce(true)
        .addAction(0, labels["decline"] ?: "Decline", no)
        .addAction(0, labels["answer"] ?: "Answer", answer)
    }
    // Some phones refuse a call-style notification when it is built (round 57: "the incoming
    // screen crashed the app"): any refusal falls back to a plain one with two buttons — a
    // ring must never take the app down.
    val n = try { b.build() } catch (_: Exception) {
      try {
        NotificationCompat.Builder(ctx, if (loud) CHANNEL_LOUD else CHANNEL_QUIET)
          .setSmallIcon(icon).setContentTitle(caller.ifBlank { "Vexyline" }).setContentText(text)
          .setCategory(NotificationCompat.CATEGORY_CALL).setOngoing(true).setTimeoutAfter(45_000)
          .setContentIntent(link(ctx, room, "ring", 4))
          .addAction(0, labels["decline"] ?: "Decline", no).addAction(0, labels["answer"] ?: "Answer", answer)
          .build()
      } catch (_: Exception) { return }
    }
    if (loud) n.flags = n.flags or Notification.FLAG_INSISTENT   // rings until answered, declined or gone
    try {
      (ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).notify(NOTIFICATION_ID, n)
    } catch (_: Exception) { /* notifications not allowed, or refused by the system */ }
  }

  /** The ring ended (any room, or only `room`'s). */
  fun cancel(ctx: Context, room: String? = null) {
    if (room != null && currentRoom != null && room != currentRoom) return
    currentRoom = null
    try { (ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).cancel(NOTIFICATION_ID) } catch (_: Exception) {}
  }

  // Declines pressed while the app was not running: the app sends them when it starts.
  fun keepDecline(ctx: Context, room: String) {
    val p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val set = (p.getStringSet("declines", emptySet()) ?: emptySet()).toMutableSet()
    set.add("$room|${System.currentTimeMillis()}")
    p.edit().putStringSet("declines", set).apply()
  }

  fun takeDeclines(ctx: Context): List<String> {
    val p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val set = p.getStringSet("declines", emptySet()) ?: emptySet()
    p.edit().remove("declines").apply()
    val now = System.currentTimeMillis()
    // Only recent ones: a ring lasts 40 s.
    return set.mapNotNull { s -> val i = s.lastIndexOf('|'); val at = s.substring(i + 1).toLongOrNull() ?: 0; if (now - at < 120_000) s.substring(0, i) else null }
  }
}
