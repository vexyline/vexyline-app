#!/usr/bin/env python3
"""
THE DESKTOP APP, END TO END (round 117 — "make sure that everything will work as expected").

The BUILT app (the installed /usr/bin/vexyline, or the path given) on Linux, driven like a person
through WebKitWebDriver (tauri-driver), in a fresh profile:

  1. it starts, its database opens (WebKitGTK: the in-memory database written back to the browser
     file system), and the welcome screen shows;
  2. "Try without account" — the app is usable; after a restart it remembers (the database and the
     settings were kept);
  3. the native bridge: the app knows it is the desktop app; llama.cpp is found;
  4. a GGUF model in the models folder is listed; the engine loads it (llama-server on 127.0.0.1, a
     key); the app's own page talks to it with streaming (XMLHttpRequest, as the app does); without
     the key it is refused;
  5. Settings → GGUF models shows it; "Use" makes it the device's model; Vexy answers a message
     with it (llama.cpp's answer in the room);
  6. a download lands in Downloads; a web address opens outside the app (no window inside);
  7. quitting the app stops llama-server.
  Round 118:
  8. the GPU by default: llama.cpp lists the GPU, the model loads on it, Settings → GGUF models says
     so (here a software Vulkan GPU, lavapipe — GGML_VK_VISIBLE_DEVICES=0 makes llama.cpp use it);
  9. a GPU that fails → the CPU answers, and the app says why; "the CPU only" never touches the GPU;
 10. vexyline:// links: one opened while the app runs reaches the open window (a second start hands
     it over) and opens its page; one the app is started with opens its page too.

  dbus-run-session -- xvfb-run -a python3 desktop/tests/e2e.py [app] [model.gguf]   (one instance per
  session needs D-Bus)

  xvfb-run -a python3 desktop/tests/e2e.py [path/to/vexyline] [path/to/model.gguf]

Needs: tauri-driver (cargo install tauri-driver), WebKitWebDriver (webkit2gtk-driver), selenium.
The model can be any GGUF. Without network, make a tiny random one (it answers nonsense — enough to
prove the whole path): python3 desktop/tests/make_tiny_gguf.py tiny.gguf, with llama.cpp's gguf-py
on the path (make_tiny_gguf.py adds /home/claude/llama.cpp/gguf-py; set PYTHONPATH elsewhere).
"""
import json, os, shutil, subprocess, sys, tempfile, time
from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.common.options import ArgOptions

APP = sys.argv[1] if len(sys.argv) > 1 else '/usr/bin/vexyline'
MODEL = sys.argv[2] if len(sys.argv) > 2 else os.environ.get('VEXY_TEST_GGUF', '')
OUT = os.environ.get('VEXY_E2E_OUT', '/tmp/vx-e2e')
os.makedirs(OUT, exist_ok=True)
home = tempfile.mkdtemp(prefix='vx-home-')
for d in ['Downloads', '.local/share', '.cache', '.config']: os.makedirs(os.path.join(home, d), exist_ok=True)
models = os.path.join(home, 'models')
env = dict(os.environ, HOME=home, XDG_DATA_HOME=f'{home}/.local/share', XDG_CACHE_HOME=f'{home}/.cache',
           XDG_CONFIG_HOME=f'{home}/.config', XDG_DOWNLOAD_DIR=f'{home}/Downloads', VEXYLINE_MODELS_DIR=models)
# A software GPU (Mesa's lavapipe) stands in for a real one: llama.cpp skips CPU-type Vulkan devices
# unless told to use it.
GPU = os.environ.get('VEXY_E2E_GPU', '1') != '0'
if GPU: env['GGML_VK_VISIBLE_DEVICES'] = '0'
with open(f'{home}/.config/user-dirs.dirs', 'w') as f: f.write(f'XDG_DOWNLOAD_DIR="{home}/Downloads"\n')

# The model, registered as "Add a .gguf file" does (used where it is).
assert MODEL and os.path.isfile(MODEL), 'a GGUF model is needed (argument 2 or VEXY_TEST_GGUF)'
mid = 'file/' + MODEL
mdir = os.path.join(models, ''.join(c if c.isalnum() or c in '._-' else '_' for c in mid).lstrip('.')[:120])
os.makedirs(mdir, exist_ok=True)
NAME = os.path.basename(MODEL)
with open(os.path.join(mdir, 'meta.json'), 'w') as f:
    json.dump({'id': mid, 'name': NAME, 'repo': None, 'quant': 'Q8_0', 'size': os.path.getsize(MODEL), 'path': MODEL,
               'external': True, 'license': None, 'addedAt': str(int(time.time())), 'complete': True}, f)

passed = []
def ok(m): passed.append(m); print('  ✓', m, flush=True)

def start(args=None, extra=None):
    drv = subprocess.Popen(['tauri-driver', '--port', '4444'], env=dict(env, **(extra or {})), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1.5)
    o = ArgOptions(); o.set_capability('browserName', 'wry'); o.set_capability('tauri:options', {'application': APP, 'args': args or []})
    return drv, webdriver.Remote(command_executor='http://127.0.0.1:4444', options=o)

def apps():
    return subprocess.run(['pgrep', '-f', f'^{APP}'], capture_output=True, text=True).stdout.split()

def stop(drv, d):
    try: d.quit()
    finally:
        drv.terminate(); drv.wait(10)
    # The app ends with its session (round 118: a run hung when one did not — the next start then
    # handed its link to it and never opened a window).
    t0 = time.time()
    while time.time() - t0 < 20 and apps(): time.sleep(0.5)
    left = apps()
    if left:
        info = subprocess.run(['bash', '-c', f'for t in /proc/{left[0]}/task/*; do echo "$(cat $t/comm) $(cat $t/wchan)"; done | sort | uniq -c'], capture_output=True, text=True).stdout
        subprocess.run(['kill', '-9', *left])
        raise AssertionError(f'the app did not end with its session: {info}')

def text(d): return d.execute_script("return document.body ? document.body.innerText : ''") or ''

def wait_text(d, needle, secs=40):
    t = time.time()
    while time.time() - t < secs:
        if needle in text(d): return True
        time.sleep(0.4)
    d.save_screenshot(f'{OUT}/fail.png')
    raise AssertionError(f'"{needle}" did not appear: {text(d)[:400]!r}')

def click_text(d, label, secs=20):
    t = time.time()
    while time.time() - t < secs:
        els = [e for e in d.find_elements(By.XPATH, f"//*[normalize-space(text())={json.dumps(label)}]") if e.is_displayed()]
        if els:
            d.execute_script("arguments[0].click()", els[-1]); return
        time.sleep(0.4)
    d.save_screenshot(f'{OUT}/fail.png')
    raise AssertionError(f'no "{label}" to tap')

def invoke(d, cmd, args=None):
    r = d.execute_async_script("""
      const [cmd, args, done] = arguments;
      window.__TAURI__.core.invoke(cmd, args || {}).then(v => done({ ok: v }), e => done({ err: String(e) }));
    """, cmd, args or {})
    if 'err' in r: raise AssertionError(f'{cmd}: {r["err"]}')
    return r['ok']

def go(d, path):
    d.execute_script("history.pushState({}, '', arguments[0]); dispatchEvent(new PopStateEvent('popstate', { state: {} }));", path)
    time.sleep(1.2)

def servers():
    return subprocess.run(['pgrep', '-f', 'llama-server.*--api-key'], capture_output=True, text=True).stdout.split()

# ── 1–3 ────────────────────────────────────────────────────────────────────
assert not servers(), 'a llama-server from something else is running — stop it first'
drv, d = start()
try:
    wait_text(d, 'Try without account', 60)
    assert "Couldn't open the local database" not in text(d)
    ok('it starts; its database opens; the welcome screen shows')
    info = d.execute_script('return window.__VEXY_DESKTOP__')
    assert info and info['os'] == 'linux', info
    mi = invoke(d, 'models_info')
    assert mi['engine']['found'], mi
    assert mi['ram'] and mi['ram'] > 0
    ok(f"the bridge: desktop {info['version']}, llama.cpp at {mi['engine']['where']}, {mi['ram'] // 2**20} MB of memory")
    if GPU:
        assert mi.get('gpus') and mi['gpus'][0]['name'], mi
        ok(f"llama.cpp sees the GPU: {mi['gpus'][0]['name']} ({mi['gpus'][0]['mib']} MiB)")
    click_text(d, 'Try without account')
    time.sleep(4)
    d.save_screenshot(f'{OUT}/after-welcome.png')
    assert 'Try without account' not in text(d), text(d)[:300]
    ok('"Try without account": the app opens')
    time.sleep(2)
finally:
    stop(drv, d)

# ── after a restart: still there ───────────────────────────────────────────
drv, d = start()
try:
    time.sleep(8)
    t = text(d)
    assert 'Try without account' not in t and "Couldn't open the local database" not in t, t[:300]
    opfs = d.execute_async_script("""
      const done = arguments[0];
      (async () => { const out = [];
        try { const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('.vexy-db');
          for await (const [n, h] of dir.entries()) out.push([decodeURIComponent(n), (await h.getFile()).size]); } catch (e) { out.push(String(e)); }
        done(out); })();
    """)
    assert any(isinstance(x, list) and x[1] > 0 for x in opfs), opfs
    ok(f'restarted: still signed in as a guest; the database is on disk {opfs}')

    # ── 4: the model and the engine ──────────────────────────────────────────
    ms = invoke(d, 'models_list')
    assert any(m['id'] == mid for m in ms), ms
    h = invoke(d, 'engine_start', {'id': mid, 'ctx': 1024})
    assert h['port'] and len(h['key']) == 64
    assert len(servers()) == 1
    ok(f'llama-server started for the model on 127.0.0.1:{h["port"]} with a key')
    if GPU:
        assert h['on']['gpu'] and h['on']['device'] and h['on']['layers'] and not h['on']['fallback'], h['on']
        a, b = h['on']['layers'].split('/')
        assert a == b, h['on']
        ok(f"the GPU by default: {h['on']['device']}, {h['on']['layers']} layers on it")
    r = d.execute_async_script("""
      const [port, key, done] = arguments;
      const xhr = new XMLHttpRequest();
      let progress = 0;
      xhr.open('POST', `http://127.0.0.1:${port}/v1/chat/completions`);
      xhr.setRequestHeader('Content-Type', 'application/json');
      xhr.setRequestHeader('Authorization', 'Bearer ' + key);
      xhr.onprogress = () => { progress += 1; };
      xhr.onload = () => done({ status: xhr.status, progress, body: xhr.responseText.slice(0, 600) });
      xhr.onerror = () => done({ error: 'xhr failed' });
      xhr.send(JSON.stringify({ model: 'local', stream: true, max_tokens: 12, messages: [{ role: 'user', content: 'hello' }] }));
    """, h['port'], h['key'])
    assert r.get('status') == 200 and 'data:' in r['body'] and r['progress'] >= 1, r
    ok(f'the app\'s page streams from it (XMLHttpRequest, {r["progress"]} progress events)')
    r = d.execute_async_script("""
      const [port, done] = arguments;
      fetch(`http://127.0.0.1:${port}/v1/models`).then(x => done(x.status), e => done(String(e)));
    """, h['port'])
    assert r == 401, r
    ok('without the key: refused (401)')
    invoke(d, 'engine_stop')
    time.sleep(1)
    assert not servers()

    # ── 5: Settings → GGUF models → use it; Vexy answers with it ─────────────
    go(d, '/settings/gguf')
    wait_text(d, NAME, 30)
    d.save_screenshot(f'{OUT}/gguf.png')
    click_text(d, NAME)
    wait_text(d, 'In use', 20)
    t0 = time.time()
    while time.time() - t0 < 60 and 'Loaded' not in text(d): time.sleep(0.5)
    assert 'Loaded' in text(d), text(d)[:500]
    ok(f'Settings → GGUF models: "{NAME}" is in use and loaded')
    if GPU:
        wait_text(d, 'On the GPU', 10)
        d.save_screenshot(f'{OUT}/gguf-gpu.png')
        ok('Settings → GGUF models says: On the GPU')
    go(d, '/rooms')
    time.sleep(2)
    d.execute_script("document.querySelector('[aria-label=Vexy]').click()"); time.sleep(1)
    d.execute_script("document.querySelector(\"[aria-label='New room']\").click()"); time.sleep(3)
    box = [e for e in d.find_elements(By.CSS_SELECTOR, 'textarea') if e.is_displayed()][-1]
    box.click(); box.send_keys('Hello from the desktop test')
    d.save_screenshot(f'{OUT}/composing.png')
    sent = d.execute_script("const b = [...document.querySelectorAll('[aria-label]')].find(e => /^send$/i.test(e.getAttribute('aria-label')) && e.offsetParent); if (b) { b.click(); return true } return false")
    if not sent:
        from selenium.webdriver.common.keys import Keys
        box.send_keys(Keys.CONTROL, Keys.ENTER)
    t0 = time.time(); before = text(d)
    reply = None
    while time.time() - t0 < 120:
        r = invoke(d, 'engine_status')
        t = text(d)
        if r.get('running') and 'Hello from the desktop test' in t and 'Thinking' not in t and len(t) > len(before) + 3:
            reply = t; break
        time.sleep(1)
    d.save_screenshot(f'{OUT}/chat.png')
    assert reply, text(d)[:600]
    # A real answer — not a refusal or an error shown in its place.
    after = reply.split('Hello from the desktop test', 1)[1]
    for bad in ['rejected', 'exceeds the available context', 'could not', 'failed', 'not loaded', 'On this device:']:
        assert bad not in after, f'the reply is an error: {after[:300]!r}'
    t0 = time.time(); log = ''
    while time.time() - t0 < 120:
        log = invoke(d, 'engine_status').get('log') or ''
        if 'release' in log or 'print_timing' in log or 'eval time' in log: break
        time.sleep(1)
    assert 'release' in log or 'print_timing' in log or 'eval time' in log, log[-500:]
    time.sleep(1)
    ok('a room with Vexy: the message answered by the GGUF model through llama.cpp (Cloud unreachable here — the device answered)')
    # The day badge (round 116/117): one "Today" on screen, on its separator (or pinned at the top).
    time.sleep(1.5)
    days = d.execute_script("""return [...document.querySelectorAll('div')].filter(e => e.childElementCount === 0 && e.textContent === 'Today').map(e => {
      const r = e.getBoundingClientRect(); let o = 1, p = e; while (p) { o *= +getComputedStyle(p).opacity; p = p.parentElement; } return [Math.round(r.top), o]; })""")
    shown = [t for t, o in days if o > 0.5]; hidden = [t for t, o in days if o <= 0.5]
    assert len(shown) == 1, days
    assert (hidden and abs(shown[0] - hidden[0]) <= 3) or shown[0] < 140, f'the badge is not where its day starts: {days}'
    ok(f'one day badge, where its day starts ({days})')

    # ── 6: downloads and links ───────────────────────────────────────────────
    d.execute_script("""const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['from the desktop test'], { type: 'text/plain' }));
      a.download = 'vexyline-e2e.txt'; document.body.appendChild(a); a.click(); a.remove();""")
    target = os.path.join(home, 'Downloads', 'vexyline-e2e.txt')
    t0 = time.time()
    while time.time() - t0 < 15 and not os.path.exists(target): time.sleep(0.3)
    assert os.path.exists(target) and open(target).read() == 'from the desktop test', os.listdir(os.path.join(home, 'Downloads'))
    ok('a download lands in Downloads')
    handles = len(d.window_handles)
    r = d.execute_script("return window.open('https://example.com/from-the-desktop-test')")
    time.sleep(1.5)
    assert r is None and len(d.window_handles) == handles and d.current_url.startswith('tauri://'), (r, d.window_handles, d.current_url)
    ok('a web address opens in the system browser, never inside the app')

    # ── 10: a vexyline:// link while the app runs ────────────────────────────
    second = subprocess.Popen([APP, 'vexyline://settings/about'], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    wait_text(d, 'Source code', 30)
    path = d.execute_script('return location.pathname')
    assert path == '/settings/about', path
    try: second.wait(20)
    except subprocess.TimeoutExpired: raise AssertionError('the second start did not hand its link over and end')
    ok('vexyline://settings/about while the app runs: the open window shows About (the second start ended)')
finally:
    stop(drv, d)

# ── 9 and 10: the GPU failing; started with a link ─────────────────────────
# LLAMA_ARG_DEVICE: llama.cpp's own setting — a device that is not there makes the GPU start fail.
drv, d = start(args=['vexyline://settings/gguf'], extra={'LLAMA_ARG_DEVICE': 'Vulkan9'})
try:
    wait_text(d, 'Graphics card (GPU)', 40)
    assert d.execute_script('return location.pathname') == '/settings/gguf'
    ok('started with vexyline://settings/gguf: that page opens')
    h = invoke(d, 'engine_start', {'id': mid, 'ctx': 1024})
    assert h['on']['fallback'] and not h['on']['gpu'], h['on']
    r = d.execute_async_script("""
      const [port, key, done] = arguments;
      fetch(`http://127.0.0.1:${port}/v1/chat/completions`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
        body: JSON.stringify({ model: 'local', max_tokens: 8, messages: [{ role: 'user', content: 'hi' }] }) }).then(x => done(x.status), e => done(String(e)));
    """, h['port'], h['key'])
    assert r == 200, r
    ok(f"the GPU failed → the CPU answers, and why is kept: {h['on']['fallback'][:90]}…")
    invoke(d, 'engine_stop')
    h = invoke(d, 'engine_start', {'id': mid, 'ctx': 1024, 'gpu': 'cpu'})
    assert not h['on']['gpu'] and not h['on']['fallback'], h['on']
    st = invoke(d, 'engine_status')
    ok('"the CPU only": started without the GPU, nothing to fall back from')
    invoke(d, 'engine_stop')
finally:
    stop(drv, d)

if APP.endswith('.AppImage'):
    # The driver stops the AppImage's wrapper, not the app inside it: that app (and its engine) ends with
    # the display. Checked with the installed packages instead.
    print('  · closing: not checked for an AppImage run (the driver stops its wrapper only)')
else:
    t0 = time.time()
    while time.time() - t0 < 15 and servers(): time.sleep(0.5)
    assert not servers(), 'llama-server outlived the app'
    ok('closing the app stops llama-server')
print(f'\nDESKTOP E2E: {len(passed)} passed')
shutil.rmtree(home, ignore_errors=True)
