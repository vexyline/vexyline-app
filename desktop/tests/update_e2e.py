#!/usr/bin/env python3
"""
UPDATES, END TO END (round 118). Two signed AppImages of the app — OLD and NEW (a higher version),
built with the same update key — and a local HTTPS server standing in for GitHub's latest.json:

  1. the old app finds the new version (how: 'self' — an AppImage updates itself);
  2. a latest.json whose signature is not the file's: refused, the AppImage untouched;
  3. a latest.json claiming a higher version for the new file (a downgrade trick): refused — the
     signature names the version it was signed for (requireSignedVersion);
  4. the real one: downloaded, its signature checked, the AppImage replaced by the new one.

  The server's certificate comes from a throwaway CA the app is told to trust (SSL_CERT_FILE).
  dbus-run-session -- xvfb-run -a python3 desktop/tests/update_e2e.py OLD.AppImage NEW.AppImage NEW_VERSION

Each AppImage needs its .sig beside it (`tauri build` with TAURI_SIGNING_PRIVATE_KEY makes them).
"""
import hashlib, http.server, json, os, shutil, ssl, subprocess, sys, tempfile, threading, time
from selenium import webdriver
from selenium.webdriver.common.options import ArgOptions

OLD, NEW, NEW_VERSION = sys.argv[1], sys.argv[2], sys.argv[3]
work = tempfile.mkdtemp(prefix='vx-upd-')
www = os.path.join(work, 'www'); os.makedirs(www)
app = os.path.join(work, 'Vexyline.AppImage')
shutil.copy(OLD, app); os.chmod(app, 0o755)
shutil.copy(NEW, os.path.join(www, 'new.AppImage'))
sig_new = open(NEW + '.sig').read().strip()
sig_old = open(OLD + '.sig').read().strip()
sha = lambda p: hashlib.sha256(open(p, 'rb').read()).hexdigest()
OLD_SHA, NEW_SHA = sha(app), sha(NEW)
passed = []
def ok(m): passed.append(m); print('  ✓', m, flush=True)

# A throwaway CA and a certificate for 127.0.0.1 (the updater only fetches over https).
run = lambda *a: subprocess.run(a, check=True, capture_output=True, cwd=work)
run('openssl', 'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', 'ca.key', '-out', 'ca.crt', '-days', '1', '-subj', '/CN=Vexyline update e2e CA')
run('openssl', 'req', '-newkey', 'rsa:2048', '-nodes', '-keyout', 'srv.key', '-out', 'srv.csr', '-subj', '/CN=127.0.0.1')
open(os.path.join(work, 'ext.cnf'), 'w').write('subjectAltName=IP:127.0.0.1\nbasicConstraints=CA:FALSE\nkeyUsage=digitalSignature,keyEncipherment\nextendedKeyUsage=serverAuth\n')
run('openssl', 'x509', '-req', '-in', 'srv.csr', '-CA', 'ca.crt', '-CAkey', 'ca.key', '-CAcreateserial', '-out', 'srv.crt', '-days', '1', '-extfile', 'ext.cnf')

class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=www, **k)
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), H)
ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER); ctx.load_cert_chain(os.path.join(work, 'srv.crt'), os.path.join(work, 'srv.key'))
srv.socket = ctx.wrap_socket(srv.socket, server_side=True)
PORT = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f'https://127.0.0.1:{PORT}'

def latest(version, sig):
    p = {'signature': sig, 'url': f'{URL}/new.AppImage'}
    json.dump({'version': version, 'notes': 'e2e', 'pub_date': '2026-12-12T00:00:00Z',
               'platforms': {'linux-x86_64': p, 'linux-x86_64-appimage': p}}, open(os.path.join(www, 'latest.json'), 'w'))

home = tempfile.mkdtemp(prefix='vx-home-')
env = dict(os.environ, HOME=home, XDG_DATA_HOME=f'{home}/.local/share', XDG_CONFIG_HOME=f'{home}/.config', XDG_CACHE_HOME=f'{home}/.cache',
           VEXYLINE_UPDATE_URL=f'{URL}/latest.json', NO_PROXY='127.0.0.1,localhost', no_proxy='127.0.0.1,localhost',
           SSL_CERT_FILE=os.path.join(work, 'ca.crt'))
drv = subprocess.Popen(['tauri-driver', '--port', '4444'], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1.5)
o = ArgOptions(); o.set_capability('browserName', 'wry'); o.set_capability('tauri:options', {'application': app})
d = webdriver.Remote(command_executor='http://127.0.0.1:4444', options=o)

def invoke(cmd, args=None):
    return d.execute_async_script("""
      const [cmd, args, done] = arguments;
      window.__TAURI__.core.invoke(cmd, args || {}).then(v => done({ ok: v }), e => done({ err: String(e) }));
    """, cmd, args or {})

def install():
    return d.execute_async_script("""
      const done = arguments[0];
      const ch = new window.__TAURI__.core.Channel(); ch.onmessage = () => {};
      window.__TAURI__.core.invoke('update_install', { onProgress: ch }).then(v => done({ ok: v }), e => done({ err: String(e) }));
    """)

try:
    time.sleep(6)
    latest(NEW_VERSION, sig_old)
    r = invoke('update_check')
    assert r.get('ok') and r['ok']['version'] == NEW_VERSION and r['ok']['how'] == 'self', r
    ok(f"the old app finds {NEW_VERSION} (an AppImage installs it itself)")
    r = install()
    assert 'err' in r and 'signature' in r['err'].lower(), r
    assert sha(app) == OLD_SHA
    ok(f"a signature that is not the file's: refused ({r['err'][:80]}); the AppImage untouched")
    latest('9.9.9', sig_new)
    r = invoke('update_check'); assert r.get('ok') and r['ok']['version'] == '9.9.9', r
    r = install()
    assert 'err' in r, r
    assert sha(app) == OLD_SHA
    ok(f"the new file announced as 9.9.9: refused ({r['err'][:80]}) — the signature names its version")
    latest(NEW_VERSION, sig_new)
    r = invoke('update_check'); assert r.get('ok'), r
    try: r = install()
    except Exception as e: r = {'restarted': str(e)[:80]}
    t0 = time.time()
    while time.time() - t0 < 60 and sha(app) != NEW_SHA: time.sleep(1)
    assert sha(app) == NEW_SHA, 'the AppImage was not replaced'
    ok(f'the real update: downloaded, signature checked, the AppImage is now {NEW_VERSION} (then it restarts)')
finally:
    try: d.quit()
    except Exception: pass
    drv.terminate()
    subprocess.run(['pkill', '-f', app])
    srv.shutdown()
print(f'\nUPDATE E2E: {len(passed)} passed')
shutil.rmtree(work, ignore_errors=True); shutil.rmtree(home, ignore_errors=True)
