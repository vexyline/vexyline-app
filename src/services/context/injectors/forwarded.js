/**
 * Entries FORWARDED into this conversation, named directly: the assistant
 * reads one with read_artifact(id) in a single step — instead of loading the
 * Notebook and searching for it (which is what it did).
 */
export default {
  id: 'forwarded',
  applies: (ctx) => (ctx.forwarded || []).length > 0,
  system: (ctx) => `Entries shared in this conversation — forwarded or attached (read with read_artifact(id); you have access):\n${ctx.forwarded.map(f => `[${f.id}] ${f.title || 'Library entry'} (${f.how || 'shared'}${f.from ? ` by ${f.from}` : ''})`).join('\n')}`,
};
