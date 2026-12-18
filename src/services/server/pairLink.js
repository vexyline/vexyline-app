/**
 * The pairing link a server prints (server/.../pairing.rs):
 *   vexyline://pair?url=<server url>&fp=<fingerprint>&code=<one-time code>&name=<name>
 * Also accepted: the same query on an https link, or just a server address
 * (then there is no code: sign in with a password instead).
 */
/**
 * The link inside what was pasted or scanned (round 49): a message around it
 * ("Join us: vexyline://invite?…"), quotes, a line break, a share's title —
 * the first vexyline:// link wins; otherwise the text as it is, trimmed.
 */
export function extractLink(text) {
  const raw = String(text || '').replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
  const m = raw.match(/vexyline:\/\/[^\s"'<>]+/i);
  return (m ? m[0] : raw).replace(/[).,;]+$/, (x) => (m ? '' : x));
}

export function parsePairLink(text) {
  const raw = extractLink(text);
  if (!raw || isInviteLink(raw)) return null;
  const q = raw.indexOf('?');
  if (/^vexyline:\/\/pair/i.test(raw) || (q > 0 && /[?&]code=/.test(raw))) {
    const params = {};
    for (const part of raw.slice(q + 1).split('&')) {
      const [k, v = ''] = part.split('=');
      try { params[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\+/g, ' ')); } catch { return null; }
    }
    const url = normalizeUrl(params.url);
    if (!url || !params.code) return null;
    return { url, fingerprint: params.fp || null, code: params.code, name: params.name || null };
  }
  const url = normalizeUrl(raw);
  return url ? { url, fingerprint: null, code: null, name: null } : null;
}

function query(raw) {
  const params = {};
  for (const part of raw.slice(raw.indexOf('?') + 1).split('&')) {
    const [k, v = ''] = part.split('=');
    try { params[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\+/g, ' ')); } catch { return null; }
  }
  return params;
}

export const isInviteLink = (text) => /^vexyline:\/\/invite\?/i.test(extractLink(text));

/**
 * An INVITE to a server (servers.rs invite_link):
 *   vexyline://invite?url=<server url>&fp=<fingerprint>&code=<code>&server=<server name>&name=<instance name>
 */
export function parseInviteLink(text) {
  const raw = extractLink(text);
  if (!isInviteLink(raw)) return null;
  const p = query(raw);
  const url = normalizeUrl(p?.url);
  if (!url || !p.code) return null;
  return { url, fingerprint: p.fp || null, code: p.code, server: p.server || null, name: p.name || null };
}

/** http(s)://host[:port] without a trailing slash; a bare host gets http:// and :7480. */
export function normalizeUrl(u) {
  let s = String(u || '').trim().replace(/\/+$/, '');
  if (!s) return null;
  if (!/^https?:\/\//i.test(s)) s = `http://${s}${/:\d+$/.test(s) ? '' : ':7480'}`;
  return /^https?:\/\/[^\s/]+(\/[^\s]*)?$/i.test(s) ? s : null;
}

/**
 * A SIMPLE JOIN link (round 36 S13) — an open server by its #handle:
 *   vexyline://join?url=<host url>&s=<handle>
 * or just "#handle" (on a host this phone is linked to).
 */
export const isJoinLink = (text) => /^vexyline:\/\/join\?/i.test(String(text || '').trim()) || /^#[a-z0-9_-]{3,32}$/i.test(String(text || '').trim());
export function parseJoinLink(text, { bare = false } = {}) {
  const raw = extractLink(text);
  if (/^#[a-z0-9_-]{3,32}$/i.test(raw)) return { url: null, handle: raw.slice(1).toLowerCase() };
  // Join a server (round 49): its handle typed as it is, no "#".
  if (bare && /^[a-z0-9_-]{3,32}$/i.test(raw)) return { url: null, handle: raw.toLowerCase() };
  if (!/^vexyline:\/\/join\?/i.test(raw)) return null;
  const p = query(raw);
  const url = normalizeUrl(p?.url);
  const handle = String(p?.s || '').replace(/^#/, '').toLowerCase();
  if (!handle) return null;
  return { url, handle };
}

/**
 * A vexyline:// link the phone was opened with (round 37 N4) → where it goes:
 *   { kind: 'pair' | 'invite' | 'join', text }   (the sheet that takes it)  or null.
 * Only links this app makes; anything else is ignored.
 */
export function deepLinkTarget(url) {
  const raw = String(url || '').trim();
  if (isInviteLink(raw) && parseInviteLink(raw)) return { kind: 'invite', text: raw };
  if (/^vexyline:\/\/join\?/i.test(raw) && parseJoinLink(raw)) return { kind: 'join', text: raw };
  if (/^vexyline:\/\/pair\?/i.test(raw) && parsePairLink(raw)?.code) return { kind: 'pair', text: raw };
  return null;
}
