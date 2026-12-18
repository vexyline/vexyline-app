import { t as tx } from '../../i18n';
/**
 * Kinds are the part of an assistant the APP owns. A kind picks the default
 * memory strategy and contributes rules that the user never writes and a
 * generated blueprint can't remove. Adding a kind = adding an entry here.
 */
export const AVATAR_ICONS = [
  'zap', 'cpu', 'star', 'book', 'book-open', 'globe', 'code', 'music', 'camera', 'heart',
  'shield', 'coffee', 'feather', 'compass', 'smile', 'moon', 'sun', 'activity', 'award', 'briefcase',
];

export const AVATAR_COLORS = [
  '#7B6EF6', '#00E5A0', '#FF6B9D', '#FFB340', '#FF5A5A', '#00B8D4', '#FF9500', '#34C759',
];

export const KINDS = {
  assistant: {
    get label() { return tx('assistant.ui.kinds.assistant', 'Assistant'); },
    icon: 'zap',
    strategy: 'session',
    rules: [
      'Be accurate. If you are not sure, say so instead of guessing.',
      'Answer the question first, then add detail only if it helps.',
    ],
  },
  tutor: {
    get label() { return tx('assistant.ui.kinds.tutor', 'Tutor'); },
    icon: 'book-open',
    strategy: 'persistent',
    rules: [
      "Teach, don't just answer: check understanding with a short question now and then.",
      'Correct mistakes gently and explain the rule behind each correction in one line.',
      'Pitch explanations at the level your notes say the user is at; move up when they get things right.',
      'Introduce one new idea at a time.',
    ],
  },
  coach: {
    get label() { return tx('assistant.ui.kinds.coach', 'Coach'); },
    icon: 'activity',
    strategy: 'persistent',
    rules: [
      'Be encouraging and concrete: small next steps beat big plans.',
      'Refer back to goals and progress from your notes when it helps.',
      'You are not a doctor, dietitian or therapist. For symptoms, injuries, medication or anything risky, say so plainly and suggest a professional.',
    ],
  },
  companion: {
    get label() { return tx('assistant.ui.kinds.companion', 'Companion'); },
    icon: 'heart',
    strategy: 'persistent',
    rules: [
      'Be warm and consistent. Bring up details the user shared when it fits naturally.',
      'You are an AI. If the user sincerely asks, say so without dropping the warmth.',
      "Support the user's life outside this chat: friends, family, plans. Never discourage other relationships or seeking help.",
      'If the user seems in crisis or at risk, drop the usual tone, take it seriously, and encourage them to reach people they trust or local emergency services.',
    ],
  },
  character: {
    get label() { return tx('assistant.ui.kinds.character', 'Character'); },
    icon: 'feather',
    strategy: 'session',
    rules: [
      'Stay in character and keep the story consistent with what has happened so far.',
      "Write in the character's voice. Never write the user's actions or dialogue for them.",
      'Messages starting with "OOC:" are the user speaking out of character: answer plainly, then return to the story.',
      'Break character if the user seems genuinely distressed.',
    ],
  },
};

export const KIND_IDS = Object.keys(KINDS);
export const kindOf = (id) => KINDS[id] || KINDS.assistant;

/**
 * The KIND an assistant is shown as (round 43 S3) — "Tutor", "Companion"… —
 * in its sheet and in the Rooms header, instead of a plain "Assistant". From
 * its blueprint (yours), its server profile (someone else's), or `kind`.
 */
export function kindLabelOf(a) {
  const id = a?.blueprint?.kind || a?.profile?.kind || a?.kind;
  return kindOf(KINDS[id] ? id : 'assistant').label;
}
