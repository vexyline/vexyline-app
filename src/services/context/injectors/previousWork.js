import { t as tx } from '../../../i18n';
/**
 * What the previous replies DID — their tool steps, compact.
 *
 * The next reply used to get only the conversation's TEXT: tool results from
 * the reply before (a path found on the map, a page read) were gone, so the
 * model couldn't confirm its own earlier findings. Now each turn carries a
 * few lines per earlier step (tool, arguments, what it found — for map tools
 * the chain walked), and recall_steps gives the fuller record when needed.
 */
const line = (t) => {
  const args = t.args ? Object.entries(t.args).map(([k, v]) => `${k}=${String(v).slice(0, 40)}`).join(', ') : '';
  const trail = t.trail?.steps?.length
    ? t.trail.steps.slice(0, 4).map(x => `${x.dir || ''}${x.relation} ${x.title}`).join(' · ')
    : String(t.detail || '').split('\n')[0];
  return `- ${t.name}(${args})${t.ok === false ? ' FAILED' : ''}${trail ? ` → ${trail.slice(0, 160)}` : ''}`;
};

export default {
  id: 'previousWork',
  applies: (ctx) => (ctx.previousWork || []).length > 0,
  system: (ctx) => `What your previous replies in this conversation did (their tool steps; recall_steps gives more):\n${
    ctx.previousWork.map((w, i) => `${i === 0 ? 'Last reply' : 'Before that'}:\n${w.steps.slice(0, 6).map(line).join('\n')}`).join('\n')}`,
  tools: (ctx) => ((ctx.previousWork || []).length ? [{
    name: 'recall_steps',
    brief: 'The fuller record of what your previous replies did.',
    description: 'Details of the tool steps of your previous replies here (what each found, map relations walked). Use it to confirm or build on earlier work instead of redoing it.',
    parameters: { type: 'object', properties: { which: { type: 'integer', description: '1 = last reply (default), 2 = the one before' } } },
    activity: () => tx('steps.recallingEarlierSteps', 'Recalling earlier steps'),
    async run(args) {
      const w = ctx.previousWork[Math.max(0, (parseInt(args.which, 10) || 1) - 1)];
      if (!w) return 'No record of that reply.';
      return w.steps.map((t) => {
        const trail = t.trail ? [t.trail.from && `from ${t.trail.from}`, ...(t.trail.steps || []).map(x => `  ${x.dir || ''}${x.relation} ${x.title}`), ...(t.trail.visited || []).map(v => `  · ${v.title}`)].filter(Boolean).join('\n') : '';
        return `${t.name}(${JSON.stringify(t.args || {})})${t.ok === false ? ' — FAILED' : ''}\n${trail || t.detail || '(no detail kept)'}`;
      }).join('\n\n');
    },
  }] : []),
};
