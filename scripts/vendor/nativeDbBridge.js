// Vexyline round 187 (scripts/patch-deps.js copies this into expo-sqlite/web/): the desktop app keeps the
// database on this computer's disk (desktop/src-tauri/src/vxdb.rs). SQLite runs in a worker, and a
// worker cannot call the app: the page gives it one end of a MessageChannel and passes its requests on —
// list, read, write (one commit, sent as raw bytes), del. Anywhere else (a browser, the phone) nothing
// happens and the worker keeps the database where it always did.

const tauriCore = () => {
  try { return typeof window !== 'undefined' && window.__TAURI__?.core?.invoke ? window.__TAURI__.core : null; } catch { return null; }
};

/** Answers one request from the worker with `invoke` (the app's commands). Exported for the test. */
export async function answer(invoke, m) {
  if (m.op === 'list') return { value: await invoke('vxdb_list') };
  if (m.op === 'read') {
    const b = await invoke('vxdb_read', { name: m.name });
    const buf = b instanceof ArrayBuffer ? b : ArrayBuffer.isView(b) ? b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) : new Uint8Array(b).buffer;
    return { value: buf, transfer: [buf] };
  }
  if (m.op === 'write') { await invoke('vxdb_write', new Uint8Array(m.body), { headers: { 'vxdb-name': m.name } }); return { value: true }; }
  if (m.op === 'del') { await invoke('vxdb_del', { name: m.name }); return { value: true }; }
  throw new Error(`not a request: ${m.op}`);
}

/** Gives the worker its port when this page is the desktop app. → whether it did. */
export function connectNativeDb(worker, core = tauriCore()) {
  if (!core || typeof MessageChannel !== 'function') return false;
  const { port1, port2 } = new MessageChannel();
  port1.onmessage = async ({ data: m }) => {
    try {
      const { value, transfer = [] } = await answer(core.invoke.bind(core), m);
      port1.postMessage({ id: m.id, value }, transfer);
    } catch (e) {
      port1.postMessage({ id: m.id, error: String(e?.message || e) });
    }
  };
  worker.postMessage({ vexyNative: port2 }, [port2]);
  return true;
}
