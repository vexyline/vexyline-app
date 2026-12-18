/**
 * One prompt in, one blueprint out.
 *
 * Runs on the connection chosen in the editor, else the 'chat' role — and
 * then on ANY provider the user added (registry `extra: 'hosted'`). Designing
 * is worth the best model available; before this, a user whose only provider
 * wasn't assigned to "Assistant replies" got a keyword design because the
 * chain was just the device. If no model returns parseable JSON, a keyword
 * blueprint is built instead, so creating works offline with no model at all
 * — and the reason is returned, so the editor can say WHY instead of a vague
 * "no model was available".
 *
 * Refining sends the current blueprint plus the requested change and asks for
 * the full object back. Fields the model drops are kept from the previous
 * version rather than reset.
 */
import { withRole, connectionById, connectionLabel } from '../../services/llm/registry';
import { describeLLMError } from '../../services/llm/errors';
import { parseJsonObject } from '../../utils/json';
import { AVATAR_ICONS, AVATAR_COLORS } from './kinds';
import { heuristicBlueprint, normalizeBlueprint } from './blueprint';

// appHelp: the assistant may look up how Vexyline works on demand (injectors/app.js).
const DEFAULT_KNOWLEDGE = { useOwnArtifacts: true, corpora: [], artifactIds: [], appHelp: true };

const GENERATOR_SYSTEM = `You design chat assistants for Vexyline, a multilingual mobile chat app (conversations, a Library for saved results, notes the assistant keeps about the user, replies read aloud, optional web and Wikipedia research). The user describes what they want in their own words. Reply with ONLY one JSON object: no prose, no code fences.

{
  "kind": "assistant" | "tutor" | "coach" | "companion" | "character",
  "name": "short name, max 3 words",
  "description": "one line shown in a list, max 12 words",
  "avatarIcon": one of ${JSON.stringify(AVATAR_ICONS)},
  "avatarColor": one of ${JSON.stringify(AVATAR_COLORS)},
  "persona": "2-6 sentences in second person starting with 'You are': who it is, its expertise or personality, how it treats the user",
  "goals": ["up to 5 short phrases: what it helps with"],
  "style": { "tone": "a few words", "length": "short" | "medium" | "long", "language": "language to speak by default, or empty to match the user" },
  "boundaries": ["up to 4 short rules specific to this role"],
  "tracks": [{ "key": "snake_case", "label": "2-3 words", "hint": "exactly what to note about the user" }],
  "contextStrategy": "none" | "session" | "persistent",
  "greeting": "its first message",
  "starters": ["up to 3 short things the user might say first"]
}

Guidance:
- tracks are what is worth remembering about EACH user across conversations. Up to 5.
- tutor: level, repeated mistakes, weak topics, progress. persistent.
- coach: goals, routine, progress, constraints. persistent.
- companion: life details, likes and dislikes, recent mood. persistent.
- character: story so far, the user's character. session unless they want a long campaign.
- assistant: only track what the description asks for. session.
- Write names and text in the language the description is written in. Keys and enum values stay in English.
- Do not add generic safety rules; the app adds its own.`;

function messagesFor({ prompt, previous, instruction }) {
  if (previous && instruction) {
    const { knowledge, sourcePrompt, version, ...editable } = previous;
    return [
      { role: 'system', content: GENERATOR_SYSTEM },
      {
        role: 'user',
        content: `Current design:\n${JSON.stringify(editable)}\n\nChange requested: ${instruction}\n\nReturn the full updated JSON.`,
      },
    ];
  }
  return [
    { role: 'system', content: GENERATOR_SYSTEM },
    { role: 'user', content: prompt },
  ];
}

/**
 * @returns {{
 *   blueprint, raw, source: 'model' | 'heuristic' | 'unchanged',
 *   answeredBy: { connectionId, label, model } | null,
 *   error: string | null,        why the model path failed, for the UI
 * }}
 * Throws only AbortError.
 */
export async function generateBlueprint({
  prompt = '', previous = null, instruction = '', connectionId = null, model = null, localModelId = null, tiers = null,
  signal, onActivity,
} = {}) {
  const refining = !!previous && !!instruction.trim();
  let raw = null;
  let answeredBy = null;
  let error = null;

  try {
    const out = await withRole('chat', async (provider, connection) => {
      const r = await provider.generate(
        {
          messages: messagesFor({ prompt: prompt.trim(), previous, instruction: instruction.trim() }),
          temperature: 0.4,
          // Generous: reasoning models spend part of the budget before the
          // first visible token, and a truncated JSON object doesn't parse.
          maxTokens: 2500,
        },
        { signal },
      );
      return { text: r?.text, connection, model: r?.meta?.model };
    }, { connectionId, model, localModelId, tiers, extra: 'hosted', onActivity, signal });

    answeredBy = {
      connectionId: out.connection.id,
      label: connectionLabel(out.connection),
      model: out.model || out.connection.model || null,
    };
    raw = parseJsonObject(out.text);
    if (!raw) {
      error = out.text?.trim()
        ? `${answeredBy.label} answered, but not with a design the app could read.`
        : `${answeredBy.label} returned an empty answer.`;
    }
  } catch (e) {
    if (e?.name === 'AbortError' || signal?.aborted) {
      const err = new Error('aborted'); err.name = 'AbortError'; throw err;
    }
    console.warn('[assistants] generate failed:', e?.message);
    error = describeLLMError(e, { connectionLabel: connectionLabel(connectionById(e?.connectionId)) });
  }

  if (!raw) {
    return refining
      ? { blueprint: previous, raw: null, source: 'unchanged', answeredBy, error }
      : { blueprint: heuristicBlueprint(prompt), raw: null, source: 'heuristic', answeredBy, error };
  }

  const base = refining ? previous : {};
  const blueprint = normalizeBlueprint({
    ...base,
    ...raw,
    style: { ...(base.style || {}), ...(raw.style || {}) },
    // Knowledge scope is app-controlled; a model never widens what an assistant can read.
    knowledge: previous?.knowledge || DEFAULT_KNOWLEDGE,
    sourcePrompt: refining ? previous.sourcePrompt : prompt,
  });
  return { blueprint, raw, source: 'model', answeredBy, error: null };
}
