/**
 * An address with all but two letters of each part hidden (round 92: "never expose the email in the
 * app"): 'alex@example.com' → 'al•••@ex•••.com'. The same shape as the host's (email.rs `masked`).
 */
export function maskEmail(email) {
  const s = String(email || '');
  const at = s.indexOf('@');
  if (at < 0) return s ? '•••' : '';
  const local = s.slice(0, at), domain = s.slice(at + 1);
  const dot = domain.lastIndexOf('.');
  const host = dot > 0 ? domain.slice(0, dot) : domain;
  const tld = dot > 0 ? domain.slice(dot) : '';
  return `${[...local].slice(0, 2).join('')}•••@${[...host].slice(0, 2).join('')}•••${tld}`;
}
