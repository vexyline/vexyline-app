/**
 * Files assistants make for the user (services/files): a real Word file from
 * Markdown (read back by the app's own .docx reader), zips, MIME types, and
 * the files tools being offered when a message asks for a file.
 */
import assert from 'node:assert/strict';
import { unzipSync, strFromU8, strToU8 } from 'fflate';
import { docxFromMarkdown, markdownBody, inlineRuns, zipEntries, mimeOfName, fileIcon, extOf } from '../../src/services/files/makeFiles.js';
import { extractDocx } from '../../src/services/documents/extract/docx.js';
import { selectGroups, resolveGroupNames } from '../../src/services/context/intent.js';
import filesInjector from '../../src/services/context/injectors/files.js';

const ok = (m) => console.log('  ✓', m);

{
  const md = '# Trip plan\n\nSome **bold** and *italic* and `code`.\n\n## Days\n\n- Day one\n- Day two\n  - nested\n1. First\n2. Second\n\n> a quote\n\n```\nconst x = 1 < 2;\n```\n\n---\nLast line & done.';
  const bytes = docxFromMarkdown(md, { title: 'Plan' });
  const parts = unzipSync(bytes);
  for (const p of ['[Content_Types].xml', '_rels/.rels', 'word/document.xml', 'word/styles.xml', 'word/_rels/document.xml.rels', 'docProps/core.xml']) assert(parts[p], `has ${p}`);
  const xml = strFromU8(parts['word/document.xml']);
  assert(/w:pStyle w:val="Heading1"/.test(xml) && /w:pStyle w:val="Heading2"/.test(xml), 'headings styled');
  assert(/<w:b\/>/.test(xml) && /<w:i\/>/.test(xml), 'bold and italic runs');
  assert(xml.includes('1 &lt; 2') && xml.includes('&amp; done'), 'text is escaped');
  assert(!/<w:t[^>]*>[^<]*\*\*/.test(xml), 'no Markdown markers left in the text');
  const back = extractDocx(bytes).text;
  assert(/Trip plan/.test(back) && /Day two/.test(back) && /Last line & done/.test(back), `the app reads it back: ${back.slice(0, 120)}`);
  ok('a Word file from Markdown: valid parts, headings, bold/italic, escaped text — read back by the .docx reader');
}

{
  assert.deepEqual(inlineRuns('a **b** c').map(r => [r.t, !!r.b]), [['a ', false], ['b', true], [' c', false]]);
  assert.equal(markdownBody('').length, 0);
  const z = zipEntries({ 'a.txt': strToU8('hi'), 'dir/b.json': strToU8('{}') });
  const un = unzipSync(z);
  assert.equal(strFromU8(un['a.txt']), 'hi');
  assert(un['dir/b.json']);
  assert.equal(mimeOfName('x.docx'), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  assert.equal(mimeOfName('bundle.ZIP'), 'application/zip');
  assert.equal(mimeOfName('noext'), 'application/octet-stream');
  assert.equal(extOf('dir.v2/file'), '');
  assert.equal(fileIcon('a.zip'), 'archive');
  ok('zips, MIME types and icons by extension');
}

{
  for (const t of ['Can you send me a zip of these scripts?', 'Make it a docx file please', 'export the table as csv', 'сделай архив zip', 'save this video from the link https://x.org/a.mp4', 'build me a tip calculator app']) {
    assert(selectGroups(t).has('files'), `files tools for: ${t}`);
  }
  assert(!selectGroups('hi, how are you').has('files'), 'not for small talk');
  assert.deepEqual(resolveGroupNames(['make_file']), ['files']);
  const names = filesInjector.tools({ assistant: { id: 'a1', name: 'Ada' }, toolsOffered: true }).map(x => x.name);
  assert.deepEqual(names, ['make_file', 'send_file', 'copy_to_workspace', 'create_app', 'put_online', 'create_app_project', 'append_to_entry', 'create_3d_model', 'update_3d_model', 'look_at_3d_model', 'inspect_3d_model', 'save_from_link', 'list_my_files']);
  assert(/make_file/.test(filesInjector.system({ assistant: { id: 'a1' }, toolsOffered: true })));
  ok('asking for a file loads make_file / send_file / list_my_files');
}

{
  const { bytesToBase64 } = await import('../../src/utils/wav.js');
  for (const n of [0, 1, 2, 3, 24575, 24576, 24577, 100003]) {
    const b = new Uint8Array(n).map((_, i) => (i * 37 + 11) & 255);
    assert.equal(bytesToBase64(b), Buffer.from(b).toString('base64'), `base64 of ${n} bytes`);
  }
  ok('base64 in pieces (fast on Hermes) = the standard encoding');
}

{
  // Modular apps: modules → one page with an import map (no build step).
  const { buildAppHtml, scaffoldFiles, splitProject } = await import('../../src/services/apps/buildApp.js');
  const r = buildAppHtml(scaffoldFiles('Tip calc'));
  assert.equal(r.entry, 'src/main.js');
  assert.equal(r.problems.length, 0);
  assert.match(r.html, /<script type="importmap">/);
  assert.match(r.html, /"@app\/src\/App\.js":"data:text\/javascript;base64,/);
  assert.match(r.html, /"react":"https:\/\/esm\.sh\/react@18\.3\.1"/);
  assert.match(r.html, /import "@app\/src\/main\.js"/);
  assert.match(r.html, /<style data-file="src\/styles.css">/);
  const bad = buildAppHtml({ 'app.json': '{nope', 'src/x.css': 'a{}' });
  assert(bad.problems.some(p => /app\.json/.test(p)) && bad.problems.some(p => /entry module/.test(p)), 'problems are named, not a white screen');
  const enc = buildAppHtml({ 'src/main.js': 'document.body.textContent = "ñ ✓"' }).html;
  const b64 = /"@app\/src\/main\.js":"data:text\/javascript;base64,([^"]+)"/.exec(enc)[1];
  assert.equal(Buffer.from(b64, 'base64').toString('utf8'), 'document.body.textContent = "ñ ✓"', 'UTF-8 survives');
  assert.equal(Object.keys(splitProject({ './src/a.js': '', 'b.mjs': '' }).js).length, 2);
  ok('modular apps: modules become one page (import map of data: modules, libraries by version, CSS inlined); problems named');
}

console.log('\nALL FILE TESTS PASSED');

// ── Apps: page projects, the bridge, entry capabilities, entity order ──────
{
  const { buildAppHtml } = await import('../../src/services/apps/buildApp.js');
  const page = buildAppHtml({ 'index.html': '<html><head><link rel="stylesheet" href="style.css"></head><body><script src="./app.js"></script><script src="https://cdn.example/x.js"></script></body></html>', 'style.css': 'b{c:1}', 'app.js': 'go("</script>")' });
  assert(page.html.includes('<style data-file="style.css">b{c:1}</style>'), 'a local stylesheet is inlined');
  assert(page.html.includes('data-file="./app.js">go("<\\/script>")</script>'), 'a local script is inlined, its </script> escaped');
  assert(page.html.includes('src="https://cdn.example/x.js"'), 'remote scripts stay as they are');
  assert.deepEqual(page.problems, []);
  assert.deepEqual(buildAppHtml({ 'index.html': '<script src="gone.js"></script>' }).problems, ['gone.js is not in the project.']);
  assert(!/importmap/.test(page.html), 'a page project is not a module project');

  const b = await import('../../src/services/apps/bridge.js');
  const js = b.bridgeScript({ dark: true, colors: { bg: '#000' } });
  assert(/window\.vexy = \{/.test(js) && /version: 1/.test(js) && /"bg":"#000"/.test(js));
  assert.equal(b.replyScript('c1', true, { a: '</script>' }), 'window.__vexyReply("c1", true, {"a":"\\u003c/script>"});true;', 'a reply is data, never spliced as code');
  const seen = [];
  const ctx = {
    app: { id: 'app_test', title: 'T', appPermissions: {} },
    granted: m => ctx.app.appPermissions[m] === true,
    grant: (m) => { ctx.app.appPermissions[m] = true; },
    confirm: async (m) => { seen.push(`confirm:${m}`); return seen.includes('deny') ? false : 'always'; },
    notify: (t, d) => seen.push(`notify:${t}:${d}`),
    ask: async p => ({ roomId: 'R', sent: false, p }),
    runWorkflow: async (n, i) => ({ status: 'ok', summary: `${n}:${JSON.stringify(i)}` }),
    pickFile: async () => ({ name: 'a.mp3', size: 30 * 1024 * 1024 }),
    saveFile: async () => ({ saved: true }),
  };
  const call = (method, args) => b.handleAppMessage(JSON.stringify({ vexy: 1, id: 'x1', method, args }), ctx);
  assert.equal(await b.handleAppMessage('not json', ctx), null);
  assert.equal(await b.handleAppMessage({ vexy: 2, id: 'a', method: 'notify' }, ctx), null, 'only bridge v1 messages');
  assert.deepEqual(await call('storage.set', ['score', { best: 12 }]), { id: 'x1', ok: true, value: true });
  assert.deepEqual((await call('storage.get', ['score'])).value, { best: 12 });
  assert.deepEqual((await call('storage.keys', [])).value, ['score']);
  // Usage the app can read about itself (kept by Vexyline).
  b.recordAppUse('app_test', 'start'); b.recordAppUse('app_test', 'stop', 61.4); b.recordAppUse('app_test', 'start');
  const stats = (await call('app.stats', [])).value;
  assert.equal(stats.launches, 2); assert.equal(stats.totalSeconds, 61); assert(stats.firstOpened && stats.lastOpened);
  assert.deepEqual((await call('app.info', [])).value, { id: 'app_test', title: 'T', engine: 'web' });
  assert(/window\.__vexyScreen/.test(b.bridgeScript({}, { full: true, edgeToEdge: true, insets: { top: 24, bottom: 0, left: 0, right: 0 } })) && /"top":24/.test(b.bridgeScript({}, { full: true, edgeToEdge: true, insets: { top: 24, bottom: 0, left: 0, right: 0 } })));
  await call('storage.remove', ['score']);
  assert.equal((await call('storage.get', ['score'])).value, null);
  await call('notify', ['Saved', { detail: 'x' }]);
  assert(seen.includes('notify:Saved:x'));
  const asked = await call('ask', ['Explain my scores']);
  assert.equal(asked.ok, true);
  assert.deepEqual(seen.filter(x => x.startsWith('confirm')), ['confirm:ask'], 'ask needs the person\'s grant');
  await call('ask', ['again']);
  assert.equal(seen.filter(x => x.startsWith('confirm')).length, 1, '"Always allow" is remembered for this app');
  seen.push('deny');
  const wf = await call('runWorkflow', ['Backup', { day: 1 }]);
  assert.equal(wf.ok, false, 'a workflow without a grant is refused when the person says no');
  assert.match((await call('pickFile', [{}])).value, /30 MB; apps can take up to 15 MB/);
  assert.match((await call('format.disk', [])).value, /Unknown call/);
  b.clearAppStorage('app_test');
  assert.deepEqual((await call('storage.keys', [])).value, []);

  const { entryCaps } = await import('../../src/features/notebook/entryCaps.js');
  assert.deepEqual(entryCaps({ type: 'app', content: '<p>' }), { text: false, file: null, shareMd: false, shareHtml: false, export3d: false, zip: false, exportFile: false }, 'round 80: no .html for apps');
  assert.equal(entryCaps({ type: 'app', workspaceId: 'ws' }).zip, true, 'an app project leaves as a .zip too');
  assert.equal(entryCaps({ type: 'video', uri: 'file:///v.mp4' }).file, 'file:///v.mp4');
  assert.equal(entryCaps({ type: 'report', content: '# R' }).shareMd, true);
  assert.equal(entryCaps({ type: 'workflow', content: 'x' }).shareMd, false, 'a workflow exports its own file');

  const { buildRowActions } = await import('../../src/features/notebook/rowActions.js');
  const noop = () => {};
  const tr = (k, f) => f;
  const rows = buildRowActions({ id: 'r1', type: 'report', content: '# R' }, { tr, close: noop, open: noop, openInfo: noop, copy: noop, share: noop, select: noop, remove: noop, shareAs: noop, download: noop });
  const share = rows.find(r => r.id === 'share');
  assert.deepEqual(share.children.map(c => c.resolvedLabel), ['Share as text', 'Share as .md file'], 'ONE Share; its ways open inside the sheet');
  assert.equal(rows.filter(r => /share/i.test(r.id)).length, 1);
  const vid = buildRowActions({ id: 'v1', type: 'video', uri: 'file:///v.mp4' }, { tr, close: noop, open: noop, openInfo: noop, copy: noop, share: noop, select: noop, remove: noop, shareAs: noop, download: noop });
  assert.equal(vid.find(r => r.id === 'share').children, null, 'a video shares its file directly');
  assert(!vid.some(r => r.id === 'copy'), 'no "Copy content" for a video');

  const { default: contacts, reorderContacts } = await import('../../src/store/slices/contactsSlice.js');
  const st0 = { contacts: [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }], servers: [] };
  assert.deepEqual(contacts(st0, reorderContacts(['c', 'a', 'b', 'd'])).contacts.map(x => x.id), ['c', 'a', 'b', 'd']);
  assert.deepEqual(contacts(st0, reorderContacts(['d', 'b'])).contacts.map(x => x.id), ['a', 'd', 'c', 'b'], 'a filtered bar reorders only its own slots');
  ok('apps: page projects inlined; the bridge (storage, notices, grants remembered, refusals, size limit, unknown calls); entry capabilities; one Share with ways; entity order');
}

// ── Apps assistants can change: outline, checks, documents that are pages ──
{
  const { appOutline, checkApp, asAppPage, importsOf } = await import('../../src/services/apps/inspect.js');
  const { scaffoldFiles } = await import('../../src/services/apps/buildApp.js');
  const base = scaffoldFiles('Tip calc');
  const o = appOutline(base);
  assert.equal(o.kind, 'module');
  assert.equal(o.entry, 'src/main.js');
  assert.deepEqual(o.modules.find(m => m.path === 'src/main.js').imports, ['react-dom/client', '@app/src/html.js', '@app/src/App.js']);
  assert.equal(checkApp(base).ok, true, 'the scaffold builds clean');
  const broken = { ...base,
    'src/App.js': "import Row from '@app/src/ui/Row.js';\nimport x from './util.js';\nimport dayjs from 'dayjs';\nexport default () => <div/>;\n",
    'app.json': JSON.stringify({ entry: 'src/main.js', imports: { react: 'https://esm.sh/react', 'react-dom/client': 'https://esm.sh/react-dom@18.3.1/client', htm: 'https://esm.sh/htm@3.1.1' } }) };
  const c = checkApp(broken);
  assert(c.problems.some(p => /imports @app\/src\/ui\/Row\.js, which is not in the project/.test(p)));
  assert(c.problems.some(p => /"\.\/util\.js" — relative imports do not work here; use "@app\/util\.js"/.test(p)));
  assert(c.problems.some(p => /imports "dayjs", which is not in app\.json/.test(p)));
  assert(c.problems.some(p => /looks like JSX/.test(p)));
  assert(c.problems.some(p => /"react" has no exact version/.test(p)));
  assert.deepEqual(checkApp({ 'index.html': '<link rel="stylesheet" href="a.css"><script src="b.js"></script>', 'a.css': '' }).problems, ['index.html refers to b.js, which is not in the project.']);
  assert.equal(appOutline({ 'index.html': '<p>' }).kind, 'page');
  assert.deepEqual(importsOf("export { a } from '@app/x.js';\nconst m = await import('./y.js');"), ['@app/x.js', './y.js']);
  assert.equal(asAppPage('<!DOCTYPE html><html><body>hi</body></html>'), '<!DOCTYPE html><html><body>hi</body></html>');
  assert.equal(asAppPage('Here:\n```html\n<html><body><script>go()</script></body></html>\n```'), '<html><body><script>go()</script></body></html>');
  assert.equal(asAppPage('# A report\n\nApps are great. ```html\n<b>x</b>\n```'), null, 'a report with a snippet stays a report');

  const { looksLikeAppRequest } = await import('../../src/services/context/injectors/document.js');
  assert.equal(looksLikeAppRequest('make me a tip calculator app', 'Tip calculator'), true);
  assert.equal(looksLikeAppRequest('write a report about the best note apps', 'Report on note apps'), false);
  assert.equal(looksLikeAppRequest('fix the game so the score resets', 'Snake game'), true);
  assert.equal(looksLikeAppRequest('write up what went wrong while making the chess app', 'App Creation & Task Performance'), false, 'a report ABOUT building an app is a document');
  assert.equal(looksLikeAppRequest('build a chess app with an AI', 'Chess'), true);

  // Cut-off files are caught before anyone says "it works".
  const { syntaxProblem } = await import('../../src/services/apps/inspect.js');
  assert.equal(syntaxProblem('const r = /a[/]b/g; const t = `x ${y + `z`}`; f(a / b);'), null);
  assert.match(syntaxProblem('function f() {\n  if (x) {\n'), /'\{' opened on line 2 never closes — the file looks cut off/);
  assert.match(syntaxProblem("const s = 'abc"), /string opened on line 1 never closes/);
  assert(checkApp({ 'app.json': '{"entry":"src/main.js","imports":{}}', 'src/main.js': 'export function go() {\n  return 1;\n' }).problems.some(p => /src\/main\.js: '\{' opened on line 1/.test(p)));
  assert(checkApp({ 'index.html': '<html><body><script>function a() {</script></body></html>' }).problems.some(p => /inline script 1/.test(p)));
  const { smokeText, smokeOk, withGuard } = await import('../../src/services/apps/smoke.js');
  assert(/window\.__smoke/.test(withGuard('<html><head></head><body></body></html>')));
  assert.equal(smokeOk({ ran: true, errors: [], elements: 12, canvases: 0 }), true);
  assert.equal(smokeOk({ ran: true, errors: ['x is not defined (line 3)'], elements: 12 }), false);
  assert.equal(smokeOk({ ran: true, errors: [], elements: 1, canvases: 0 }), false, 'an empty page is not a working app');
  assert.equal(smokeOk({ ran: true, errors: [], scenes: 2 }, 'canvas'), true);
  assert.match(smokeText({ ran: true, errors: [], elements: 1, canvases: 0, ms: 2500 }), /EMPTY page/);
  assert.match(smokeText({ ran: false, why: 'the in-app sandbox is not running' }), /untested/);

  const { selectGroups, allowedInjectors } = await import('../../src/services/context/intent.js');
  const g = selectGroups('can you change the app so the button is blue?');
  assert(g.has('apps'));
  const ids = allowedInjectors(g);
  for (const id of ['apps', 'files', 'maps', 'workflows']) assert(ids.has(id), `apps loads ${id}`);
  assert(selectGroups('сделай игру змейка').has('apps'));

  const { resolveImport } = await import('../../src/services/map/resolve.js');
  const set = new Set(['src/App.js', 'src/ui/Row.js', 'src/main.js']);
  assert.deepEqual(resolveImport('src/main.js', 'javascript', { source: '@app/src/App.js', names: [{ imported: 'default', local: 'App' }] }, set), [{ file: 'src/App.js', imported: 'default', local: 'App' }]);
  assert.deepEqual(resolveImport('src/App.js', 'javascript', { source: '@app/src/ui/Gone.js', names: [{ imported: 'default', local: 'G' }] }, set), [{ imported: 'default', local: 'G' }], 'a missing app module is unresolved, not a package');
  ok('apps: outline and checks (missing modules, relative imports, undeclared libraries, JSX, versions); a page written as a document becomes an app; app requests load the app tools; @app/ imports resolve in the code map');
}
