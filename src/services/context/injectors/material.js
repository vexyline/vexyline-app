import { t as tx } from '../../../i18n';
/**
 * The room's material — what earlier replies (any assistant, any provider)
 * read and found here: a LIST in the prompt (a line each), full text only
 * through open_material. So a stopped research run isn't lost, and another
 * model can pick up where it ended without re-reading anything.
 */
import { openMaterial } from '../../../db/material';

const ago = (iso) => {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  return m < 60 ? `${Math.max(1, m)}m` : m < 1440 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`;
};
const host = (u) => String(u || '').replace(/^https?:\/\//, '').split('/')[0];

export default {
  id: 'material',
  applies: (ctx) => (ctx.material || []).length > 0,
  system: (ctx) => {
    const lines = ctx.material.map(m => `[${m.id}] ${m.kind}: ${m.kind === 'finding' ? m.gist : `${m.title}${m.gist ? ` — ${String(m.gist).slice(0, 120)}` : ''}`}${m.url && m.kind !== 'finding' ? ` (${host(m.url)})` : ''} · ${ago(m.lastUsedAt)} ago`);
    return `Material already gathered in this conversation (findings first). Use it before searching again; open_material gives an item's full text:\n${lines.join('\n')}`;
  },
  tools: (ctx) => ((ctx.material || []).length ? [{
    name: 'open_material',
    brief: 'Full text of an item gathered earlier in this conversation.',
    description: 'Open an item from the "Material already gathered" list by its id: the page, article or search results as read earlier (no network), plus the links found on a page.',
    parameters: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'The item id, e.g. m1k3x' },
        offset: { type: 'integer', description: 'Character offset for a long item (default 0)' },
      },
      required: ['id'],
    },
    activity: () => tx('steps.openingGatheredMaterial', 'Opening gathered material'),
    async run(args, turn) {
      const m = await openMaterial(String(args.id || ''));
      if (!m) return 'No such item (it may have expired). Search or read again if needed.';
      const from = Math.max(0, parseInt(args.offset, 10) || 0);
      const body = String(m.body || m.gist || '');
      // Pages sized to the turn's result budget (the agent caps at the same
      // number — the old 8000 vs 6000 mismatch skipped 2000 chars per page).
      const PAGE = Math.max(4000, (ctx.readChars || 8000) - 600);
      const part = body.slice(from, from + PAGE);
      const more = body.length > from + PAGE ? `\n[… continues: open_material with offset=${from + PAGE}]` : '';
      const n = m.url ? turn.cite(m.url, m.title) : null;
      const links = !from && m.meta?.links?.length ? `\n\nLinks on this page:\n${m.meta.links.slice(0, 10).map(l => `- ${l.text} → ${l.url}`).join('\n')}` : '';
      return `${n ? `[${n}] ` : ''}${m.title || ''}${m.url ? `\n${m.url}` : ''}\n(${m.kind}, gathered ${ago(m.createdAt)} ago)\n\n${part}${more}${links}`;
    },
  }] : []),
};
