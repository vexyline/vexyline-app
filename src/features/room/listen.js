/**
 * WHEN A ROOM'S ASSISTANTS ANSWER (round 85, asked for): 'mention' — only a message that @mentions
 * them; 'all' — they read every message and decide whether to write (they may stay silent). Pure —
 * tested; the host decides the same for its rooms (rooms::answers_unmentioned).
 */

/** The room's choice, else its default: with other people in it, 'mention'; your own room, 'all'. */
export const listenFor = (room, shared) => (room?.listen === 'mention' || room?.listen === 'all' ? room.listen : (shared ? 'mention' : 'all'));

/** Does the room's assistant take this message without being @mentioned? */
export const answersUnmentioned = (room, othersHere) => listenFor(room, othersHere) === 'all';
