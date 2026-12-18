/**
 * Skill "pronunciation": the assistant marks words the user should hear —
 *   {{palabra|/paˈla.βɾa/|es}}   word | phonetic transcription | language
 * The bubble shows the word underlined; tapping it opens a small card with
 * the transcription and a play button (components/room/bubble/SayWord).
 * Only for assistants with the skill (services/skills).
 */
import { hasSkill } from '../../skills';

export default {
  id: 'pronunciation',
  applies: (ctx) => hasSkill(ctx.assistant, 'pronunciation'),
  system: () => 'Pronunciation: when a foreign word or phrase matters, write it as {{word|/IPA/|lang}} (e.g. {{gracias|/ˈɡɾa.θjas/|es}}). The user can tap it to hear it and see the transcription. Use it for the words being taught, not every word.',
};
