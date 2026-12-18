/**
 * A spirit is asked privately INSIDE a conversation it isn't part of. It
 * needs to see that conversation to be useful ("what did she mean?"), so a
 * spirit turn carries a compact view of it: the last messages, a few hundred
 * characters each, private asides excluded. Only on spirit turns (ctx.aside).
 */
export default {
  id: 'roomAside',
  applies: (ctx) => !!ctx.aside?.transcript,
  system: (ctx) => `You are being asked privately (only this user sees your answer) about the conversation below. Don't address the others in it.\nConversation so far${ctx.aside.title ? ` — "${ctx.aside.title}"` : ''}:\n${ctx.aside.transcript}`,
};
