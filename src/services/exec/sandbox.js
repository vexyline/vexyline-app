/**
 * The in-app SANDBOX — runs js and python steps with no machine connected.
 * A hidden WebView (components/exec/SandboxHost) has a browser engine with
 * JavaScript and WebAssembly (Hermes has no WASM): js runs directly
 * (offline), python through Pyodide (Python compiled to WASM; downloaded on
 * first use, then cached). Each run has a timeout; a runaway script is
 * stopped by reloading the WebView.
 *
 *   runInSandbox({ lang: 'js'|'python', code, files: { path: text }, timeoutMs })
 *     → { ok, exit, stdout, stderr, ms, files? (python: files written) }
 */
let host = null;           // set by SandboxHost when mounted
let ready = false;         // the page said it's loaded (handshake)
let queue = [];            // scripts posted before that — sent on ready
let seq = 0;
const pending = new Map();

export const sandboxAvailable = () => !!host;
/** 'ready' · 'starting' (page not loaded yet) · 'missing' (not in this build) */
export const sandboxState = () => (!host ? 'missing' : ready ? 'ready' : 'starting');

export function attachSandboxHost(h) { host = h; ready = false; }
export function detachSandboxHost(h) { if (!h || host === h) { host = null; ready = false; } }

/** The page loaded (or reloaded after a reset): flush what was waiting. */
function onReady() {
  ready = true;
  const q = queue; queue = [];
  q.forEach(msg => host?.post(msg));
}
const send = (msg) => { if (ready && host) host.post(msg); else queue.push(msg); };
/** A reset (runaway script) reloads the page: wait for its handshake again. */
export function resetSandbox() { ready = false; host?.reset(); }

/** Messages from the WebView. */
export function onSandboxMessage(raw) {
  let m;
  try { m = JSON.parse(raw); } catch { return; }
  if (m.ready) { onReady(); return; }
  const p = pending.get(m.id);
  if (!p) return;
  pending.delete(m.id);
  clearTimeout(p.timer);
  p.resolve({ ok: m.exit === 0, exit: m.exit, stdout: m.stdout || '', stderr: m.stderr || '', ms: Date.now() - p.started, files: m.files || null,
    startupMs: m.startupMs ?? null, execMs: m.execMs ?? null });
}

export function runInSandbox({ lang, code, files = {}, timeoutMs = 60000, signal = null }) {
  if (!host) return Promise.resolve({ ok: false, exit: -1, stdout: '', stderr: 'The in-app sandbox is not in this build (install react-native-webview and rebuild).', ms: 0 });
  const language = /^py/i.test(lang) ? 'python' : 'js';
  seq += 1;
  const id = `sb${seq}`;
  return new Promise((resolve) => {
    const started = Date.now();
    const stop = (exit, why) => {
      if (!pending.has(id)) return;
      clearTimeout(pending.get(id).timer);
      pending.delete(id);
      queue = queue.filter(m => !m.includes(`"id":"${id}"`));
      resetSandbox();   // reloading the WebView kills a running script
      resolve({ ok: false, exit, stdout: '', stderr: why, ms: Date.now() - started });
    };
    const timer = setTimeout(() => stop(124, `timed out after ${Math.round(timeoutMs / 1000)} s${ready ? '' : ' (the sandbox page never loaded)'}`), timeoutMs);
    pending.set(id, { resolve, timer, started });
    // Cancelling the job stops the script NOW (it used to wait for the timeout).
    signal?.addEventListener?.('abort', () => stop(130, 'cancelled'), { once: true });
    send(JSON.stringify({ id, lang: language, code: String(code || ''), files }));
  });
}

/** The page inside the WebView: a tiny runtime for js and python. */
export const SANDBOX_HTML = `<!doctype html><html><head><meta charset="utf-8"></head><body><script>
(function () {
  const send = (m) => window.ReactNativeWebView.postMessage(JSON.stringify(m));
  let py = null;
  async function python() {
    if (py) return py;
    await new Promise((ok, fail) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/pyodide.js';
      s.onload = ok; s.onerror = () => fail(new Error('Could not download Python (Pyodide) — needs the network the first time.'));
      document.head.appendChild(s);
    });
    py = await loadPyodide();
    return py;
  }
  async function run(m) {
    const out = []; const err = [];
    const t0 = Date.now(); let boot = 0;
    const timing = () => ({ startupMs: boot, execMs: Date.now() - t0 - boot });
    try {
      if (m.lang === 'python') {
        const p = await python();
        boot = Date.now() - t0;
        p.setStdout({ batched: (s) => out.push(s) });
        p.setStderr({ batched: (s) => err.push(s) });
        try { p.FS.mkdir('/work'); } catch (e) {}
        for (const [path, text] of Object.entries(m.files || {})) {
          const parts = ('/work/' + path).split('/'); parts.pop();
          let dir = '';
          for (const seg of parts) { if (!seg) continue; dir += '/' + seg; try { p.FS.mkdir(dir); } catch (e) {} }
          p.FS.writeFile('/work/' + path, text);
        }
        p.FS.chdir('/work');
        await p.runPythonAsync("import sys; sys.path.insert(0, '/work') if '/work' not in sys.path else None; [sys.modules.pop(k) for k in [k for k in list(sys.modules) if str(getattr(sys.modules[k], '__file__', '') or '').startswith('/work/')]]");
        await p.runPythonAsync(m.code);
        send(Object.assign({ id: m.id, exit: 0, stdout: out.join('\\n'), stderr: err.join('\\n') }, timing()));
      } else {
        const log = (...a) => out.push(a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' '));
        const con = { log, info: log, warn: (...a) => err.push(a.join(' ')), error: (...a) => err.push(a.join(' ')) };
        // require('./other.js') loads another workspace file (CommonJS).
        const cache = {};
        const req = (p) => {
          const key = String(p).startsWith('./') ? String(p).slice(2) : String(p);   // no regex: backslashes don't survive this template
          const path = (m.files || {})[key] != null ? key : (m.files || {})[key + '.js'] != null ? key + '.js' : null;
          if (path == null) throw new Error('require: no file ' + p + ' in the workspace');
          if (cache[path]) return cache[path].exports;
          const mod = { exports: {} };
          cache[path] = mod;
          new Function('module', 'exports', 'require', 'console', m.files[path])(mod, mod.exports, req, con);
          return mod.exports;
        };
        const fn = new (Object.getPrototypeOf(async function () {}).constructor)('console', 'files', 'require', m.code);
        const result = await fn(con, m.files || {}, req);
        if (result !== undefined) log(result);
        send(Object.assign({ id: m.id, exit: 0, stdout: out.join('\\n'), stderr: err.join('\\n') }, timing()));
      }
    } catch (e) {
      send(Object.assign({ id: m.id, exit: 1, stdout: out.join('\\n'), stderr: (err.join('\\n') + '\\n' + (e && (e.stack || e.message) || String(e))).trim() }, timing()));
    }
  }
  const onMsg = (ev) => { try { run(JSON.parse(ev.data)); } catch (e) {} };
  window.addEventListener('message', onMsg);
  document.addEventListener('message', onMsg);
  // The host calls this directly (injectJavaScript) — the same on every
  // WebView version, unlike which object receives postMessage events.
  window.__vexyRun = (m) => run(m);
  window.__vexyPing = () => send({ ready: true });
  // Handshake: scripts are queued until the page says it is ready.
  send({ ready: true });
})();
</script></body></html>`;
