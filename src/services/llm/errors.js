/**
 * One sentence a user can act on, from whatever a provider threw.
 *
 * Used for the text of a failed reply bubble. The full error (status and the
 * provider's own message) stays in the snapshot, where Message info shows it.
 */
const byStatus = {
  400: 'The provider rejected the request',
  401: 'The API key was rejected',
  403: 'The API key has no access to this model',
  404: 'The model id was not found',
  408: 'The provider timed out',
  413: 'The conversation is too long for this model',
  429: 'Rate limited or out of credit',
  500: 'The provider had an error',
  502: 'The provider is unavailable',
  503: 'The provider is overloaded',
  529: 'The provider is overloaded',
};

export function describeLLMError(err, { connectionLabel } = {}) {
  const who = connectionLabel ? `${connectionLabel}: ` : '';
  if (!err) return `${who}Could not generate a response.`;
  if (err.status) {
    const base = byStatus[err.status] || `The provider returned an error (${err.status})`;
    return `${who}${base}.`;
  }
  if (err.code === 'timeout') return `${who}No answer in time. Check your connection.`;
  if (err.code === 'network') return `${who}Couldn't reach the server. Check your connection or the base URL.`;
  if (err.message === 'local_model_unavailable') {
    return 'No model is loaded on this device. Download one in Settings → Models on this device, or add a provider.';
  }
  return `${who}Could not generate a response.`;
}

/** Compact form stored in snapshot.attempts and shown in Message info. */
export function errorSummary(err) {
  if (!err) return null;
  const parts = [err.status ? `HTTP ${err.status}` : null, err.detail || err.message].filter(Boolean);
  return parts.join(' — ').slice(0, 300);
}
