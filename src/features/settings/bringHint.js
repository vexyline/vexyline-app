import { isSearchKind } from '../../services/llm/types';
/**
 * What tells one of your connections from another in "From this phone"
 * (round 43 U10): its model (an AI provider), its service and address
 * (a search engine), or its address (a machine). Pure — tested.
 */
export function bringHint(x, kindLabel = null) {
  const host = (() => { try { return x.baseUrl ? new URL(x.baseUrl).host : (x.url ? new URL(x.url).host : ''); } catch { return x.baseUrl || x.url || ''; } })();
  const parts = [];
  if (x.kind === 'runner') parts.push(host || x.address || '');
  else if (isSearchKind(x.kind)) parts.push(kindLabel && kindLabel !== x.label ? kindLabel : '', host);
  else parts.push(x.model || (Array.isArray(x.models) ? x.models[0] : ''), kindLabel && kindLabel !== x.label ? kindLabel : host);
  return parts.filter(Boolean).join(' · ') || null;
}
