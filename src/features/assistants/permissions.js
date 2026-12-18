/**
 * Ownership model. Today everything local is yours. The shape is here so the
 * marketplace doesn't require touching every call site later.
 *
 * assistant.source:    'local' | 'installed' | 'server' | 'builtin'
 * assistant.ownerId:   creator's user id (null for built-ins)
 * assistant.locked:    creator forbade overrides (published assistants)
 */
import { LLM_MODELS } from '../../constants/models';

const DEFAULT_LLM_ID = LLM_MODELS[0]?.id || null;

export function canEditAssistant(assistant, userId) {
  if (!assistant) return false;
  if (assistant.isBuiltIn) return false;              // clone to customise
  if (assistant.locked) return false;
  if (assistant.source === 'installed') return false; // someone else's
  return !assistant.ownerId || assistant.ownerId === userId;
}

/** Provider choice is separable: built-ins and installed ones may still switch it. */
export function canChangeModel(assistant, userId) {
  if (!assistant) return true;
  if (assistant.locked) return false;
  if (assistant.isBuiltIn) return true;
  if (assistant.source === 'installed') return true;
  return canEditAssistant(assistant, userId);
}

/** What actually runs: assistant's pick → user default → app default. */
export function resolveModelId(assistant, userDefaultId) {
  return assistant?.model || userDefaultId || DEFAULT_LLM_ID;
}
