#!/usr/bin/env node
/**
 * Use-before-define that BREAKS AT RUNTIME: inside a function body (a React
 * component, a hook), a top-level `const` read EAGERLY — in another const's
 * initializer, a useMemo callback, or a hook's dependency array — before the
 * line that defines it. Compiled for the phone it is `undefined` there
 * ("cannot read property filter of undefined" in RoomsScreen, round 34).
 * References inside callbacks that run later (useCallback bodies, handlers)
 * are fine and not reported.  Exit 1 on findings.
 */
const fs = require('fs');
const path = require('path');
const { parse } = require('@babel/parser');

const root = path.join(__dirname, '..', 'src');
const files = [];
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) { if (e.name !== 'generated') walk(p); } else if (/\.js$/.test(e.name)) files.push(p);
  }
}(root));

const EAGER_HOOKS = new Set(['useMemo', 'useState', 'useRef', 'useReducer']);
const DEP_HOOKS = new Set(['useMemo', 'useCallback', 'useEffect', 'useLayoutEffect', 'useAnimatedStyle', 'useDerivedValue', 'useImperativeHandle']);
const isFn = (n) => n && (n.type === 'ArrowFunctionExpression' || n.type === 'FunctionExpression' || n.type === 'FunctionDeclaration');
const calleeName = (n) => (n.callee?.type === 'Identifier' ? n.callee.name : n.callee?.type === 'MemberExpression' ? n.callee.property?.name : null);

/** Identifiers read eagerly in node (not inside functions that run later). */
function eagerIds(node, out, opts = {}) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) { node.forEach(n => eagerIds(n, out, opts)); return; }
  if (isFn(node)) {
    if (!opts.enterFn) return;
    // Names the callback declares itself shadow the outer ones.
    const own = new Set(opts.shadow || []);
    const pat = (p) => { if (!p) return; if (p.type === 'Identifier') own.add(p.name); else if (p.type === 'ObjectPattern') p.properties.forEach(x => pat(x.value || x.argument)); else if (p.type === 'ArrayPattern') p.elements.forEach(pat); else if (p.type === 'AssignmentPattern') pat(p.left); else if (p.type === 'RestElement') pat(p.argument); };
    node.params.forEach(pat);
    if (node.body.type === 'BlockStatement') node.body.body.forEach(st => { if (st.type === 'VariableDeclaration') st.declarations.forEach(d => pat(d.id)); if (st.type === 'FunctionDeclaration' && st.id) own.add(st.id.name); });
    const inner = [];
    eagerIds(node.body, inner, { ...opts, enterFn: false, shadow: [...own] });
    inner.forEach(id => { if (!own.has(id.name)) out.push(id); });
    return;
  }
  if (node.type === 'CallExpression') {
    const name = calleeName(node);
    eagerIds(node.callee, out, opts);
    node.arguments.forEach((a, i) => {
      if (isFn(a) && EAGER_HOOKS.has(name) && i === 0) eagerIds(a, out, { ...opts, enterFn: true });
      else if (a.type === 'ArrayExpression' && DEP_HOOKS.has(name) && i === 1) eagerIds(a, out, opts);
      else eagerIds(a, out, opts);
    });
    return;
  }
  if (node.type === 'Identifier') { out.push(node); return; }
  if (node.type === 'MemberExpression' || node.type === 'OptionalMemberExpression') { eagerIds(node.object, out, opts); if (node.computed) eagerIds(node.property, out, opts); return; }
  if (node.type === 'OptionalCallExpression') { eagerIds(node.callee, out, opts); eagerIds(node.arguments, out, opts); return; }
  if (node.type === 'ObjectProperty') { if (node.computed) eagerIds(node.key, out, opts); eagerIds(node.value, out, opts); return; }
  if (node.type === 'JSXElement' || node.type === 'JSXFragment') return;   // rendered later, after all consts
  for (const k of Object.keys(node)) {
    if (k === 'loc' || k === 'start' || k === 'end' || k === 'type' || k === 'leadingComments' || k === 'trailingComments') continue;
    eagerIds(node[k], out, opts);
  }
}

const findings = [];
function checkBody(stmts, file) {
  const declaredAt = new Map();   // name → statement index
  stmts.forEach((st, i) => {
    if (st.type === 'VariableDeclaration' && st.kind !== 'var') {
      for (const d of st.declarations) {
        const names = [];
        (function pat(p) {
          if (!p) return;
          if (p.type === 'Identifier') names.push(p.name);
          else if (p.type === 'ObjectPattern') p.properties.forEach(x => pat(x.value || x.argument));
          else if (p.type === 'ArrayPattern') p.elements.forEach(pat);
          else if (p.type === 'AssignmentPattern') pat(p.left);
          else if (p.type === 'RestElement') pat(p.argument);
        }(d.id));
        names.forEach(n => { if (!declaredAt.has(n)) declaredAt.set(n, i); });
      }
    }
  });
  stmts.forEach((st, i) => {
    const ids = [];
    if (st.type === 'VariableDeclaration') st.declarations.forEach(d => eagerIds(d.init, ids));
    else if (st.type === 'ExpressionStatement') eagerIds(st.expression, ids);
    for (const id of ids) {
      const at = declaredAt.get(id.name);
      if (at != null && at > i) findings.push(`${path.relative(process.cwd(), file)}:${id.loc.start.line}  '${id.name}' is read before its definition (line ${stmts[at].loc.start.line})`);
    }
  });
}
function visit(node, file) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) { node.forEach(n => visit(n, file)); return; }
  if (isFn(node) && node.body?.type === 'BlockStatement') checkBody(node.body.body, file);
  for (const k of Object.keys(node)) { if (k !== 'loc') visit(node[k], file); }
}

for (const f of files) {
  let ast;
  try { ast = parse(fs.readFileSync(f, 'utf8'), { sourceType: 'module', plugins: ['jsx'] }); } catch { continue; }
  visit(ast.program, f);
}
if (findings.length) { console.error(findings.join('\n')); console.error(`[tdz] ${findings.length} read(s) before definition`); process.exit(1); }
console.log(`[tdz] ${files.length} files, no read before definition`);
