import React from 'react';
import RouteBoard from './RouteBoard';
import { serverOptions, maxSteps } from '../../features/routing/jobs';

/**
 * A server's jobs as RouteBoard rows (round 133): steps { provider, model } ↔ ids "<provider>\u0000<model>".
 * `inherit`: the server's rules (an assistant following them), or null (this IS the server's).
 */
export default function ServerRouteBoard({ jobs, rules, providers, onChange, editable, inherit = null, t }) {
  const name = (id) => providers.find(p => p.id === id)?.name || id;
  const idOf = (x) => `${x.provider}\u0000${x.model || ''}`;
  const named = (id) => { const [p, m] = String(id).split('\u0000'); return { label: name(p), meta: m || '' }; };
  return (
    <RouteBoard jobs={jobs} t={t} editable={editable}
      order={(job) => (rules?.[job] || []).map(idOf)}
      inherit={inherit ? (job) => ({ names: (inherit[job] || []).map(x => `${name(x.provider)}${x.model ? ` · ${x.model}` : ''}`) }) : null}
      nameOf={(job, id) => named(id)}
      options={(job) => serverOptions(job, providers)}
      emptyText={(job) => (job === 'search' ? t('settings.providers.wikipedia', 'Wikipedia (built in)') : null)}
      // Round 138 ("we cannot even choose various models as fallback"): chat is an order too — #1
      // answers, the next ones when it fails (the host has always tried them in turn).
      max={(job) => maxSteps(job, 'server')}
      onChange={(job, ids) => onChange(job, ids.map((id) => { const [provider, model] = String(id).split('\u0000'); return job === 'search' ? { provider } : { provider, model: model || '' }; }))} />
  );
}

