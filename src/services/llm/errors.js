/**
 * One sentence a user can act on, from whatever a provider threw.
 *
 * Used for the text of a failed reply bubble. The full error (status and the
 * provider's own message) stays in the snapshot, where Message info shows it.
 */
import { t as tx } from '../../i18n';
// Round 188: in the app's language (they were English in every language) — the failed reply's text is
// written when it fails, so it reads in the language the person uses then.
const byStatus = {
  400: () => tx('llm.error.rejected', 'The provider rejected the request'),
  401: () => tx('llm.error.keyRejected', 'The API key was rejected'),
  403: () => tx('llm.error.noAccess', 'The API key has no access to this model'),
  404: () => tx('llm.error.noModel', 'The model id was not found'),
  408: () => tx('llm.error.timedOut', 'The provider timed out'),
  413: () => tx('llm.error.tooLong', 'The conversation is too long for this model'),
  429: () => tx('llm.error.rateLimited', 'Rate limited or out of credit'),
  500: () => tx('llm.error.providerError', 'The provider had an error'),
  502: () => tx('llm.error.unavailable', 'The provider is unavailable'),
  503: () => tx('llm.error.overloaded', 'The provider is overloaded'),
  529: () => tx('llm.error.overloaded', 'The provider is overloaded'),
};

export function describeLLMError(err, { connectionLabel } = {}) {
  const who = connectionLabel ? `${connectionLabel}: ` : '';
  const failed = () => `${who}${tx('llm.error.failed', 'Could not generate a response.')}`;
  if (!err) return failed();
  if (err.status) {
    const base = byStatus[err.status]?.() || tx('llm.error.status', 'The provider returned an error ({{status}})', { status: err.status });
    return `${who}${base}.`;
  }
  if (err.code === 'timeout') return `${who}${tx('llm.error.timeout', 'No answer in time. Check your connection.')}`;
  if (err.code === 'network') return `${who}${tx('llm.error.network', "Couldn't reach the server. Check your connection or the base URL.")}`;
  if (err.message === 'local_model_unavailable') {
    return tx('llm.error.noLocalModel', 'No model is loaded on this device. Download one in Settings → Models on this device, or add a provider.');
  }
  return failed();
}

/** Compact form stored in snapshot.attempts and shown in Message info. */
export function errorSummary(err) {
  if (!err) return null;
  const parts = [err.status ? `HTTP ${err.status}` : null, err.detail || err.message].filter(Boolean);
  return parts.join(' — ').slice(0, 300);
}
