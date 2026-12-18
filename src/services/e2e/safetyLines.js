/**
 * The safety codes of an encrypted room's members, as lines to read (round 116). Pure — tested.
 * `codes`: [{ account, code }]; `people`: anything with id / accountId and a name.
 */
export function safetyLines(codes, { me = null, people = [], t = (k, d, o) => String(d).replace(/\{\{(\w+)\}\}/g, (_, x) => o?.[x] ?? '') } = {}) {
  const nameOf = (acct) => {
    const p = (people || []).find(x => x && (x.accountId === acct || x.id === acct));
    return p?.name || p?.displayName || (p?.handle ? `@${p.handle}` : `@${String(acct).slice(0, 8)}`);
  };
  const mine = (codes || []).filter(c => c.account === me);
  const others = (codes || []).filter(c => c.account !== me).sort((a, b) => nameOf(a.account).localeCompare(nameOf(b.account)));
  return [
    ...mine.map(c => t('e2e.safetyYou', 'You: {{code}}', { code: c.code })),
    ...others.map(c => `${nameOf(c.account)}: ${c.code}`),
  ];
}
