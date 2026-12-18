/**
 * Blueprint → contact record. The compiled systemPrompt/memoryFocus are stored
 * as a cache for older code paths and for export; at run time
 * systemPromptFor() recompiles from the blueprint, so rules updates apply.
 */
import { generateLocalId } from '../../utils/guestId';
import { compileSystemPrompt, compileMemoryFocus } from './blueprint';
import { RULES_VERSION } from './rules';

export function toContactRecord(bp, { existing = null, ownerId = null, connectionId = null } = {}) {
  const now = new Date().toISOString();
  const base = {
    type: 'assistant',
    kind: bp.kind,
    name: bp.name,
    description: bp.description || null,
    avatarIcon: bp.avatarIcon,
    avatarColor: bp.avatarColor,
    avatarUri: bp.avatarUri || null,
    bannerUri: bp.bannerUri || null,
    skills: bp.skills || [],
    blueprint: bp,
    rulesVersion: RULES_VERSION,
    systemPrompt: compileSystemPrompt(bp),
    memoryFocus: compileMemoryFocus(bp),
    contextStrategy: bp.contextStrategy,
    knowledge: bp.knowledge,
    // null = follow the 'chat' role from Settings → Providers.
    connectionId: connectionId || null,
    // The on-device model is whatever Models has active; hosted connections
    // carry their own model. Nothing per-assistant to store.
    model: null,
    updatedAt: now,
  };

  if (existing) return { ...base, id: existing.id };

  return {
    ...base,
    id: `assistant_${generateLocalId()}`,
    ownerId,
    source: 'local',
    locked: false,
    isBuiltIn: false,
    createdAt: now,
  };
}
