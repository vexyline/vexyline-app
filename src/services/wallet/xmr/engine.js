/**
 * THE MONERO ENGINE (round 101) — rust/vexyline-wallet (monero-oxide, MIT) as WebAssembly, bundled
 * with the app (assets/rust/vexyline_wallet.wasm, ~350 KB): key-handling code is never fetched from a
 * server. Round 102: Wownero too — rust/vexyline-wallet-wow, the same engine with Wownero's rules
 * (vexyline_wallet_wow.wasm); one WebView holds both.
 *   web     the browser runs the file directly
 *   phones  Hermes has no WebAssembly, so a hidden WebView runs it (components/wallet/WalletEngineHost)
 *           — one file for every phone and processor, no native library per CPU in the app
 * Everything is JSON in, JSON out (see the crate's lib.rs): address, scan, send. It never touches the
 * network; chain.js fetches, this computes.
 */
import { Platform } from 'react-native';

/** The binding over the wasm exports. Pure — the same code runs inside the phone's WebView (BIND_SRC). */
export function bindEngine(ex) {
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  const mem = () => new Uint8Array(ex.memory.buffer);
  const put = (bytes) => { const p = ex.vxw_alloc(bytes.length); mem().set(bytes, p); return p; };
  return {
    call(obj) {
      const b = enc.encode(JSON.stringify(obj));
      const p = put(b);
      const r = ex.vxw_call(p, b.length);
      ex.vxw_free(p, b.length);
      const m = mem();
      const len = (m[r] | (m[r + 1] << 8) | (m[r + 2] << 16) | (m[r + 3] << 24)) >>> 0;
      const out = dec.decode(m.slice(r + 4, r + 4 + len));
      ex.vxw_free(r, len + 4);
      return JSON.parse(out);
    },
    /** The compact distribution (LEB128 per-block counts from `start`) → blocks read. */
    setCounts(bytes, start) {
      const p = put(bytes);
      const n = ex.vxw_set_distribution_counts(p, bytes.length, BigInt(start));
      ex.vxw_free(p, bytes.length);
      return n;
    },
  };
}

// The phone's WebView page: the same binding (kept in step with bindEngine — tested), and a tiny
// message protocol { id, kind: load|call|counts } → { id, ok, out | error }.
export const BIND_SRC = `
function bindEngine(ex){var enc=new TextEncoder(),dec=new TextDecoder();var mem=function(){return new Uint8Array(ex.memory.buffer)};
var put=function(b){var p=ex.vxw_alloc(b.length);mem().set(b,p);return p};
return{call:function(o){var b=enc.encode(JSON.stringify(o));var p=put(b);var r=ex.vxw_call(p,b.length);ex.vxw_free(p,b.length);var m=mem();
var len=(m[r]|(m[r+1]<<8)|(m[r+2]<<16)|(m[r+3]<<24))>>>0;var out=dec.decode(m.slice(r+4,r+4+len));ex.vxw_free(r,len+4);return JSON.parse(out)},
setCounts:function(b,s){var p=put(b);var n=ex.vxw_set_distribution_counts(p,b.length,BigInt(s));ex.vxw_free(p,b.length);return n}}}`;
export const ENGINE_HTML = `<!doctype html><html><head><meta charset="utf-8"></head><body><script>
${BIND_SRC}
var E={};function b64(s){var bin=atob(s),a=new Uint8Array(bin.length);for(var i=0;i<bin.length;i++)a[i]=bin.charCodeAt(i);return a}
function reply(m){window.ReactNativeWebView.postMessage(JSON.stringify(m))}
async function on(raw){var m;try{m=JSON.parse(raw)}catch(e){return}
var n=m.net||'xmr';
try{if(m.kind==='load'){if(!E[n]){var r=await WebAssembly.instantiate(b64(m.b64),{});E[n]=bindEngine(r.instance.exports)}reply({id:m.id,ok:true,out:true})}
else if(m.kind==='call'){reply({id:m.id,ok:true,out:E[n].call(m.obj)})}
else if(m.kind==='counts'){reply({id:m.id,ok:true,out:E[n].setCounts(b64(m.b64),m.start)})}}
catch(e){reply({id:m.id,ok:false,error:String(e&&e.message||e)})}}
document.addEventListener('message',function(e){on(e.data)});window.addEventListener('message',function(e){on(e.data)});
reply({kind:'ready'});
</script></body></html>`;

const b64ToBytes = (s) => {
  const bin = globalThis.atob(s);
  const a = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
  return a;
};
export const bytesToB64 = (a) => {
  let s = '';
  for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000));
  return globalThis.btoa(s);
};

let engineP = {};   // per network: xmr, wow
// ── the phone's bridge (WalletEngineHost registers its WebView here) ──
let post = null;
let ready = false;
let readyWaiters = [];
const pending = new Map();
let seq = 0;
const wanted = new Set();
export const onEngineWanted = (f) => { wanted.add(f); return () => wanted.delete(f); };
/** The host's WebView (or null when it goes away): calls wait until its page says it is ready. */
export function attachWebView(send) {
  post = send; ready = false;
  if (!send) { pending.forEach(p => p.reject(new Error('engine_gone'))); pending.clear(); engineP = {}; }
}
export function deliver(raw) {
  let m; try { m = JSON.parse(raw); } catch { return; }
  if (m.kind === 'ready') {
    // A (re)started page has no engine loaded: the next engine() loads it again.
    if (ready) engineP = {};
    ready = true; readyWaiters.forEach(f => f()); readyWaiters = [];
    return;
  }
  const p = pending.get(m.id);
  if (!p) return;
  pending.delete(m.id);
  if (m.ok) p.resolve(m.out); else p.reject(new Error(m.error || 'engine'));
}
function ask(msg) {
  return new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    post(JSON.stringify({ ...msg, id }));
  });
}

// Each network's file, bundled (Monero; Wownero — the same engine with Wownero's rules).
const WASM = {
  xmr: () => require('../../../../assets/rust/vexyline_wallet.wasm'),
  wow: () => require('../../../../assets/rust/vexyline_wallet_wow.wasm'),
};
async function wasmBase64(net) {
  const { Asset } = require('expo-asset');
  const { File } = require('expo-file-system');
  const a = Asset.fromModule(WASM[net]());
  await a.downloadAsync();
  return new File(a.localUri || a.uri).base64();
}

/** → { call(obj) → Promise<obj>, setCounts(bytes, start) → Promise<n> } for 'xmr' or 'wow'. */
export function engine(net = 'xmr') {
  if (!WASM[net]) return Promise.reject(new Error('net'));
  if (engineP[net]) return engineP[net];
  const p = (async () => {
    if (Platform.OS === 'web') {
      const { Asset } = require('expo-asset');
      const a = Asset.fromModule(WASM[net]());
      const bytes = await (await fetch(a.uri)).arrayBuffer();
      // Round 106: in a Web Worker — scanning a batch of Monero blocks took seconds ON the page: the
      // whole app froze meanwhile (and every network check timed out: "all the networks went RED").
      if (typeof globalThis.Worker === 'function' && typeof URL?.createObjectURL === 'function') {
        try { return await workerEngine(bytes); } catch { /* on the page, below */ }
      }
      const { instance } = await WebAssembly.instantiate(bytes, {});
      const e = bindEngine(instance.exports);
      return { call: async (o) => e.call(o), setCounts: async (b, s) => e.setCounts(b, s) };
    }
    wanted.forEach(f => f());
    if (!post || !ready) await new Promise((res) => readyWaiters.push(res));
    await ask({ kind: 'load', net, b64: await wasmBase64(net) });
    return { call: (o) => ask({ kind: 'call', net, obj: o }), setCounts: (b, s) => ask({ kind: 'counts', net, b64: bytesToB64(b), start: s }) };
  })();
  engineP[net] = p;
  p.catch(() => { if (engineP[net] === p) delete engineP[net]; });
  return p;
}
/** The worker's page: the same binding and protocol as the phone's WebView. */
export const ENGINE_WORKER_SRC = `${BIND_SRC}
var E=null;
onmessage=async function(ev){var m=ev.data;try{
if(m.kind==='load'){var r=await WebAssembly.instantiate(m.bytes,{});E=bindEngine(r.instance.exports);postMessage({id:m.id,ok:true,out:true})}
else if(m.kind==='call'){postMessage({id:m.id,ok:true,out:E.call(m.obj)})}
else if(m.kind==='counts'){postMessage({id:m.id,ok:true,out:E.setCounts(m.bytes,m.start)})}}
catch(e){postMessage({id:m.id,ok:false,error:String(e&&e.message||e)})}};`;

/** The engine in a Web Worker (web): the same calls, off the page's thread. */
export async function workerEngine(bytes, WorkerImpl = globalThis.Worker) {
  const url = URL.createObjectURL(new Blob([ENGINE_WORKER_SRC], { type: 'text/javascript' }));
  const w = new WorkerImpl(url);
  const waiting = new Map(); let n = 0;
  w.onmessage = (e) => { const p = waiting.get(e.data.id); if (!p) return; waiting.delete(e.data.id); if (e.data.ok) p.resolve(e.data.out); else p.reject(new Error(e.data.error)); };
  w.onerror = (e) => { waiting.forEach(p => p.reject(new Error(e?.message || 'worker'))); waiting.clear(); };
  const ask = (msg) => new Promise((resolve, reject) => { const id = ++n; waiting.set(id, { resolve, reject }); w.postMessage({ ...msg, id }); });
  await ask({ kind: 'load', bytes });
  return { call: (o) => ask({ kind: 'call', obj: o }), setCounts: (b, s) => ask({ kind: 'counts', bytes: b, start: s }) };
}

/** Tests: an engine over wasm bytes already in hand. */
export async function engineFromBytes(bytes) {
  const { instance } = await WebAssembly.instantiate(bytes, {});
  const e = bindEngine(instance.exports);
  return { call: async (o) => e.call(o), setCounts: async (b, s) => e.setCounts(b, s) };
}
export { b64ToBytes };
