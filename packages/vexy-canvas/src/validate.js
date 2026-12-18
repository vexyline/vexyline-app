/**
 * The TYPED BOUNDARY of a drawn app's scene (round 30 C6,
 * docs/plans/app-building.md §4–5): every node is checked against the schema
 * BEFORE layout and drawing, and each problem comes back as a structured
 * diagnostic — the engine still draws what it can (one bad node never blanks
 * the frame), but nothing is silently papered over: `text: undefined` used
 * to become "" (or, below, "value is undefined, expected string" from the
 * native side) with no hint of which node.
 *
 *   validateTree(root) → [{ component, path, property, received, expected, fix }]
 *   formatDiagnostic(d, { engine, contract }) → the text shown in the app's console
 */

export const TYPES = ['view', 'text', 'input', 'circle', 'image', 'sprite', 'scroll', 'line', 'path'];

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isStr = (v) => typeof v === 'string';
const isColor = (v) => isStr(v) && /^(#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})|rgba?\(|hsla?\(|[a-z]+$)/i.test(v.trim());
const isSize = (v) => isNum(v) || v === 'fill' || (isStr(v) && /^\d+(\.\d+)?%$/.test(v));
const isPadding = (v) => isNum(v) || (Array.isArray(v) && v.length <= 4 && v.every(isNum)) || (v && typeof v === 'object' && !Array.isArray(v) && Object.values(v).every(isNum));
const isHandler = (v) => isStr(v) || typeof v === 'function';

// property → [check, expected (for people), required?]
const COMMON = {
  id: [(v) => isStr(v) || isNum(v), 'a string or a number'],
  width: [isSize, "a number, 'fill' or a percentage like '50%'"],
  height: [isSize, "a number, 'fill' or a percentage like '50%'"],
  flex: [isNum, 'a number'],
  gap: [isNum, 'a number'],
  padding: [isPadding, 'a number, [vertical, horizontal] or { top, right, bottom, left }'],
  direction: [(v) => v === 'row' || v === 'column', "'row' or 'column'"],
  fill: [isColor, "a colour such as '#1e88e5'"],
  color: [isColor, "a colour such as '#1e88e5'"],
  stroke: [isColor, "a colour such as '#1e88e5'"],
  pressedFill: [isColor, 'a colour'],
  strokeWidth: [isNum, 'a number'],
  radius: [isNum, 'a number'],
  opacity: [(v) => isNum(v) && v >= 0 && v <= 1, 'a number from 0 to 1'],
  scale: [isNum, 'a number'],
  rotate: [isNum, 'a number (radians)'],
  x: [isNum, 'a number'],
  y: [isNum, 'a number'],
  visible: [(v) => typeof v === 'boolean', 'true or false'],
  onTap: [isHandler, 'a function'],
  onDrag: [isHandler, 'a function'],
  children: [Array.isArray, 'an array of nodes'],
};
const BY_TYPE = {
  // Round 123: a vector shape from SVG path data, scaled from its view box to the node's box.
  path: {
    d: [(v) => isStr(v) && v.length <= 20000 && /^[\sMmLlHhVvCcSsQqTtAaZz0-9.,eE+-]*$/.test(v), 'SVG path data such as "M10 10L90 90" (≤ 20,000 characters)', true],
    view: [(v) => Array.isArray(v) && v.length === 2 && v.every(x => isNum(x) && x > 0), 'the path\'s own size [width, height], e.g. [100, 100]'],
    join: [(v) => ['round', 'miter', 'bevel'].includes(v), "'round', 'miter' or 'bevel'"],
  },
  text: {
    text: [(v) => isStr(v) || isNum(v), 'a string (or a number)', true],
    size: [(v) => isNum(v) && v > 0 && v <= 400, 'a number from 1 to 400'],
    weight: [(v) => isStr(v) || isNum(v), "'normal', 'bold' or a number like 600"],
    family: [isStr, 'a font family name'],
    align: [(v) => ['left', 'center', 'right'].includes(v), "'left', 'center' or 'right'"],
    lineHeight: [isNum, 'a number'],
    lines: [isNum, 'a number'],
  },
  input: {
    value: [(v) => isStr(v) || isNum(v), 'a string'],
    placeholder: [isStr, 'a string'],
    placeholderColor: [isColor, 'a colour'],
    secure: [(v) => typeof v === 'boolean', 'true or false'],
    onChange: [isHandler, 'a function'],
    size: [isNum, 'a number'],
  },
  circle: { r: [(v) => isNum(v) && v >= 0, 'a number ≥ 0'] },
  line: {
    x1: [isNum, 'a number'], y1: [isNum, 'a number'], x2: [isNum, 'a number'], y2: [isNum, 'a number'],
    color: [isColor, 'a colour'], width: [(v) => isNum(v) && v >= 0, 'a number ≥ 0'],
    arrow: [(v) => typeof v === 'boolean', 'true or false'], dash: [(v) => isNum(v) && v > 0, 'a number > 0'],
  },
  image: {
    src: [isStr, 'a file:// or data: URL'], uri: [isStr, 'a file:// or data: URL'],
    w: [isNum, 'a number'], h: [isNum, 'a number'], fit: [(v) => v === 'cover' || v === 'contain', "'cover' or 'contain'"],
  },
  sprite: {
    src: [isStr, 'a file:// or data: URL'], uri: [isStr, 'a file:// or data: URL'],
    w: [isNum, 'a number'], h: [isNum, 'a number'],
  },
  scroll: {},
  view: {},
};

const show = (v) => {
  if (v === undefined) return 'undefined';
  if (v === null) return 'null';
  if (typeof v === 'number' && !Number.isFinite(v)) return String(v);
  if (typeof v === 'string') return JSON.stringify(v.length > 40 ? `${v.slice(0, 40)}…` : v);
  if (Array.isArray(v)) return `an array (${v.length})`;
  if (typeof v === 'object') return 'an object';
  return `${typeof v} ${String(v).slice(0, 20)}`;
};

const MAX = 40;

/** Every problem in the scene, with the node's path ("view#root > text[2]"). */
export function validateTree(root) {
  const out = [];
  const walk = (n, path) => {
    if (out.length >= MAX) return;
    if (n == null || typeof n !== 'object' || Array.isArray(n)) {
      out.push({ component: '(child)', path, property: '(node)', received: show(n), expected: "a node made with h('type', props)", fix: 'Remove it, or create it with h().' });
      return;
    }
    const type = n.type;
    const name = `${type || '?'}${n.id != null && !String(n.id).startsWith('_') ? `#${n.id}` : ''}`;
    const here = path ? `${path} > ${name}` : name;
    if (!TYPES.includes(type)) {
      out.push({ component: name, path: here, property: 'type', received: show(type), expected: TYPES.join(' | '), fix: `Use one of: ${TYPES.join(', ')}.` });
    }
    const schema = { ...COMMON, ...(BY_TYPE[type] || {}) };
    for (const [prop, [check, expected, required]] of Object.entries(schema)) {
      const has = Object.prototype.hasOwnProperty.call(n, prop);
      const v = n[prop];
      if (!has || v === undefined) {
        if (required) out.push({ component: name, path: here, property: prop, received: 'undefined', expected, fix: `Give the ${type} its ${prop} (the value you passed is undefined — check where it comes from).` });
        continue;
      }
      if (v === null && !required) continue;
      if (!check(v)) out.push({ component: name, path: here, property: prop, received: show(v), expected, fix: `Pass ${expected} as ${prop}.` });
    }
    if ((type === 'image' || type === 'sprite') && !n.src && !n.uri && !n.fill && !n.color) {
      out.push({ component: name, path: here, property: 'src', received: 'undefined', expected: 'a file:// or data: URL (or a fill colour for a plain box)', fix: 'Give it src, or a fill.' });
    }
    (Array.isArray(n.children) ? n.children : []).forEach((c, i) => walk(c, `${here}${c && typeof c === 'object' ? '' : `[${i}]`}`));
  };
  walk(root, '');
  return out;
}

/** One diagnostic, as the app's console shows it. */
export function formatDiagnostic(d, { engine = 'canvas', contract = null } = {}) {
  return [
    `Engine: ${engine}${contract ? ` (contract ${contract})` : ''}`,
    `Component: ${d.component}`,
    `Path: ${d.path}`,
    `Property: ${d.property}`,
    `Received: ${d.received}`,
    `Expected: ${d.expected}`,
    `Suggested fix: ${d.fix}`,
  ].join('\n');
}
