/**
 * Shared by every strategy.
 *
 * A strategy turns a room into messages and reports POINTERS to everything it
 * used. Pointers are what make a turn auditable afterwards; a strategy that
 * returns messages without them is incomplete, because the snapshot panel then
 * has nothing to resolve.
 *
 * Signature:
 *   strategy({ roomId, turnMessages, budget, retrieval, assistant, history,
 *              summarize, currentUserId }) -> { messages, pointers }
 *
 * `history` is INJECTED (newest first, the shape messageStore holds) rather
 * than read from the db here: services/context stays free of a db import, and
 * a strategy becomes testable with a plain array.
 */
import { estimateTokens } from '../../llm/types';

/** Per-message overhead of role tags and separators in any chat format. */
export const MESSAGE_OVERHEAD = 8;

/**
 * In a multi-human room the speaker's name is part of the meaning — "no, I
 * disagree" from two different people is two different facts. In a 1:1
 * assistant room it is noise that costs tokens on every turn.
 */
export function toTurn(m, { multiparty = false } = {}) {
  const role = m.role === 'assistant' ? 'assistant' : 'user';
  const text = textOf(m);
  return {
    role,
    content: multiparty && role === 'user' && m.displayName
      ? `${m.displayName}: ${text}`
      : text,
  };
}

/**
 * WHAT A MESSAGE CARRIED, IN WORDS (round 74). The model read only a message's text, so a photo sent
 * alone was skipped and a forwarded one was "↪ Forwarded: title" — it could not tell which picture
 * came when, or name it to a tool, and "make a picture of the last image" used an older one. Now
 * every picture, video and entry is a mark with its id, where it was in the conversation:
 *
 *   [photo img_1 "Beach"]   [forwarded photo img_2 "Logo"]   [picture made: img_3]   [entry art_4 "Plan"]
 *
 * Pure — tested.
 */
export function attachmentMarks(m) {
  const own = m.role === 'assistant';
  const marks = [];
  for (const a of m.attachments || []) {
    const id = a.artifactId || null;
    const title = a.title ? ` "${String(a.title).replace(/"/g, "'").slice(0, 60)}"` : '';
    if (a.type === 'image') {
      if (!id) { marks.push(a.videoFrame ? '[video frame]' : '[photo]'); continue; }
      marks.push(own ? `[picture made: ${id}]` : `[${m.forwarded ? 'forwarded photo' : 'photo'} ${id}${title}]`);
    } else if (a.type === 'video') marks.push(`[${m.forwarded ? 'forwarded video' : 'video'}${id ? ` ${id}` : ''}${title}]`);
    else if (a.type === 'artifact' && id) marks.push(`[${m.forwarded ? 'forwarded entry' : 'entry'} ${id}${title}]`);
    else if (a.type === 'audio' || a.type === 'voice') marks.push('[voice message]');
  }
  return marks.join(' ');
}

/** The text the model reads for a message: its words and its marks. */
export function textOf(m) {
  const text = String(m.originalText ?? m.content ?? '');
  const marks = attachmentMarks(m);
  if (!marks) return text;
  // "↪ Forwarded: <title>" says nothing the mark doesn't (and hid the id).
  const words = m.forwarded ? text.replace(/^\s*↪\s*Forwarded:.*$/m, '').trim() : text.trim();
  return words ? `${words}\n${marks}` : marks;
}

export const costOf = (m) => estimateTokens(textOf(m)) + MESSAGE_OVERHEAD;

export const hasText = (m) => !!textOf(m).trim();

export const emptyPointers = () => ({
  verbatimMessageIds: [],
  summarizedMessageIds: [],
  chunkIds: [],
  memoryIds: [],
  summaryIncluded: false,
});
