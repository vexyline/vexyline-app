/**
 * Claudish — the compact DSL for L2 (machine storage and merging).
 *
 *   habits.smoking.frequency=never|conf:1.0|ts:2026-09-23|src:asst3|scope:global|dur:durable
 *   calendar.year_count=13|unit:baktun|type:enum|conf:0.9|tags:mayan,calendar
 *   research.maya.correlation=GMT_584283|conf:0.95|src:verified
 *
 * RULES (framework v2, Part III)
 *   - dot-named keys; values unquoted, types inferred (number, bool, enum,
 *     array by comma, JSON for anything structured)
 *   - attributes after the value as |key:value
 *   - ONLY for L2. Conversation with the user is always prose; invalid
 *     Claudish falls back to prose carrying parse_error.
 *
 * Attribute short names: conf, ts, src (instance), sess (session), scope,
 * dur (durable|session|transient), exp (expires_after, days), type, unit,
 * tags, state (draft|confirmed|stale|disputed), n (confirmations).
 */
const KEY = /^[a-zA-Z_][\w]*(\.[a-zA-Z_][\w]*)*$/;
const ATTR_KEYS = new Set(['conf', 'ts', 'src', 'sess', 'scope', 'dur', 'exp', 'type', 'unit', 'tags', 'state', 'n']);

const inferType = (v) => {
  if (Array.isArray(v)) return 'array';
  if (v === null) return 'null';
  if (typeof v === 'object') return 'json';
  if (typeof v === 'number') return 'number';
  if (typeof v === 'boolean') return 'bool';
  if (/^-?\d+(\.\d+)?$/.test(v)) return 'number';
  if (/^(true|false)$/i.test(v)) return 'bool';
  return 'enum';
};

export const inferFactType = inferType;

export const encodeValue = (v) => {
  if (Array.isArray(v)) return v.map(x => String(x).replace(/[|,]/g, ' ')).join(',');
  if (v !== null && typeof v === 'object') return JSON.stringify(v);
  return String(v ?? '').replace(/[|\n]/g, ' ');
};

const decodeValue = (raw, type) => {
  const s = String(raw);
  if (type === 'json' || (s.startsWith('{') && s.endsWith('}')) || (s.startsWith('[') && s.endsWith(']'))) {
    try { return JSON.parse(s); } catch { return s; }
  }
  if (type === 'array') return s.split(',').map(x => x.trim());
  // No type given (hand-written Claudish): a comma-separated list is a list.
  if (!type && s.includes(',')) return s.split(',').map(x => x.trim());
  if (type === 'number' || /^-?\d+(\.\d+)?$/.test(s)) { const n = Number(s); if (!Number.isNaN(n)) return n; }
  if (type === 'bool' || /^(true|false)$/i.test(s)) return /^true$/i.test(s);
  return s;
};

/** One fact → one Claudish line. */
export function serializeFact(f) {
  const attrs = [];
  const put = (k, v) => { if (v !== undefined && v !== null && v !== '') attrs.push(`${k}:${String(v).replace(/[|\n]/g, ' ')}`); };
  put('conf', f.confidence != null ? Number(f.confidence).toFixed(2).replace(/0$/, '').replace(/\.$/, '') : null);
  // Always the ACTUAL type of what is written: without type:array,
  // "en,es,pl" parses back as one string on the next read.
  put('type', inferType(f.value) === 'enum' ? (f.type || 'enum') : inferType(f.value));
  put('unit', f.unit);
  put('ts', f.timestamp ? String(f.timestamp).slice(0, 10) : null);
  put('src', f.source?.instance_id || f.source?.instanceId);
  put('sess', f.source?.session_id || f.source?.sessionId);
  put('scope', f.scope);
  put('dur', f.durability);
  put('exp', f.expires_after ?? f.expiresAfter);
  put('tags', (f.tags || []).join(','));
  put('state', f.state);
  put('n', f.confirmations);
  return `${f.key}=${encodeValue(f.value)}${attrs.length ? `|${attrs.join('|')}` : ''}`;
}

/** One line → a fact, or { parse_error, prose } when it isn't valid Claudish. */
export function parseFact(line) {
  const src = String(line || '').trim();
  const eq = src.indexOf('=');
  if (eq <= 0) return { parse_error: 'no key=value', prose: src };
  const key = src.slice(0, eq).trim();
  if (!KEY.test(key)) return { parse_error: `bad key "${key}"`, prose: src };

  const [rawValue, ...rawAttrs] = src.slice(eq + 1).split('|');
  const a = {};
  for (const part of rawAttrs) {
    const i = part.indexOf(':');
    if (i <= 0) return { parse_error: `bad attribute "${part}"`, prose: src };
    const k = part.slice(0, i).trim();
    if (!ATTR_KEYS.has(k)) return { parse_error: `unknown attribute "${k}"`, prose: src };
    a[k] = part.slice(i + 1).trim();
  }
  const type = a.type || null;
  const conf = a.conf != null ? Number(a.conf) : null;
  if (a.conf != null && (Number.isNaN(conf) || conf < 0 || conf > 1)) {
    return { parse_error: `confidence "${a.conf}" out of range`, prose: src };
  }
  const value = decodeValue(rawValue, type);
  return {
    key,
    value,
    type: type || inferType(value),
    unit: a.unit || null,
    confidence: conf ?? 0.5,
    timestamp: a.ts || new Date().toISOString(),
    source: { instance_id: a.src || null, session_id: a.sess || null },
    scope: a.scope || 'global',
    durability: a.dur || 'durable',
    expires_after: a.exp != null ? Number(a.exp) : null,
    tags: a.tags ? a.tags.split(',').map(x => x.trim()).filter(Boolean) : [],
    state: a.state || null,
    confirmations: a.n != null ? Number(a.n) : null,
  };
}

/** A block of lines → { facts, errors }. Blank lines and # comments skipped. */
export function parseClaudish(text) {
  const facts = [];
  const errors = [];
  for (const line of String(text || '').split('\n')) {
    const l = line.trim();
    if (!l || l.startsWith('#')) continue;
    const f = parseFact(l);
    if (f.parse_error) errors.push(f); else facts.push(f);
  }
  return { facts, errors };
}

export const serializeClaudish = (facts) => facts.map(serializeFact).join('\n');
