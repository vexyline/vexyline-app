import { toTurn, emptyPointers } from './shared';

/**
 * Every turn starts clean: the system prompt, the injectors, and this message.
 *
 * Not a degraded mode — it is the right shape for one-shot work (rewrite this,
 * classify that) where yesterday's conversation is contamination rather than
 * context. Assistant memory still reaches the prompt, because memory is an
 * injector and lives above the strategy.
 */
export default async function none({ turnMessages, multiparty }) {
  return {
    messages: turnMessages.map(m => toTurn(m, { multiparty })),
    pointers: {
      ...emptyPointers(),
      verbatimMessageIds: turnMessages.map(m => m.id).filter(Boolean),
    },
  };
}
