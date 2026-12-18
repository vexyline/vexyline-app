/**
 * THE RUST CORE ON THE WEB (round 101): "build our rust for web and actually use rust implementations
 * … graph nodes could use it to be faster on web". The same rust/vexyline-core phones link in, built
 * as WebAssembly (assets/rust/vexyline_core.wasm, scripts/rust-wasm.mjs) and answering the same
 * method names as the native module — so native.js uses it unchanged: graph layout, terms, chunking,
 * masks, line diff, the code index. Not here: what reads files by path (PDF text, file hashes) — a
 * browser has no paths; those keep the JS port.
 */

/** The binding over the exports — pure (tested with the real file). */
export function bindCore(ex) {
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  const mem = () => new Uint8Array(ex.memory.buffer);
  const put = (bytes) => { const p = ex.vexyline_core_alloc(bytes.length); mem().set(bytes, p); return p; };
  const take = (p) => {
    if (!p) return null;
    const m = mem();
    let end = p;
    while (m[end] !== 0) end++;
    const s = dec.decode(m.slice(p, end));
    ex.vexyline_core_free_string(p);
    return s;
  };
  const text = (name) => (input) => {
    const b = enc.encode(String(input ?? ''));
    const p = put(b);
    try { return take(ex[name](p, b.length)); } finally { ex.vexyline_core_dealloc(p, b.length); }
  };
  return {
    version: () => take(ex.vexyline_core_version()),
    contract: () => ex.vexyline_core_contract(),
    graphLayout: text('vexyline_core_graph_layout'),
    proseTerms: text('vexyline_core_prose_terms'),
    chunkText: text('vexyline_core_chunk_text'),
    maskRegions: text('vexyline_core_mask_regions'),
    lineDiff: text('vexyline_core_line_diff'),
    indexSource: (path, source) => {
      const pb = enc.encode(`${String(path ?? '')}\0`);
      const sb = enc.encode(String(source ?? ''));
      const pp = put(pb); const sp = put(sb);
      try { return take(ex.vexyline_core_index_source(pp, sp, sb.length)); } finally { ex.vexyline_core_dealloc(pp, pb.length); ex.vexyline_core_dealloc(sp, sb.length); }
    },
  };
}

// The same binding as a string, for a Web Worker: the work happens OFF the page's thread (a graph of
// 300 nodes is ~70 ms of computing — on the page it would stutter scrolling). Tested against bindCore.
export const CORE_WORKER_SRC = `
function bindCore(ex){var enc=new TextEncoder(),dec=new TextDecoder();var mem=function(){return new Uint8Array(ex.memory.buffer)};
var put=function(b){var p=ex.vexyline_core_alloc(b.length);mem().set(b,p);return p};
var take=function(p){if(!p)return null;var m=mem();var e=p;while(m[e]!==0)e++;var s=dec.decode(m.slice(p,e));ex.vexyline_core_free_string(p);return s};
var text=function(n){return function(i){var b=enc.encode(String(i==null?'':i));var p=put(b);try{return take(ex[n](p,b.length))}finally{ex.vexyline_core_dealloc(p,b.length)}}};
return{version:function(){return take(ex.vexyline_core_version())},contract:function(){return ex.vexyline_core_contract()},
graphLayout:text('vexyline_core_graph_layout'),proseTerms:text('vexyline_core_prose_terms'),chunkText:text('vexyline_core_chunk_text'),
maskRegions:text('vexyline_core_mask_regions'),lineDiff:text('vexyline_core_line_diff'),
indexSource:function(path,src){var pb=enc.encode(String(path==null?'':path)+'\\0');var sb=enc.encode(String(src==null?'':src));var pp=put(pb),sp=put(sb);
try{return take(ex.vexyline_core_index_source(pp,sp,sb.length))}finally{ex.vexyline_core_dealloc(pp,pb.length);ex.vexyline_core_dealloc(sp,sb.length)}}}}
var C=null;
onmessage=async function(e){var m=e.data;try{
if(m.init){var inst=await WebAssembly.instantiate(m.init,{});C=bindCore(inst.exports);postMessage({id:m.id,ok:true,out:{version:C.version(),contract:C.contract()}});return}
postMessage({id:m.id,ok:true,out:C[m.name].apply(null,m.args)})}catch(err){postMessage({id:m.id,ok:false,error:String(err&&err.message||err)})}};`;

/** The core in a worker: the same methods, async. `Worker` and the compiled module are given. */
export async function workerCore(module, WorkerImpl = globalThis.Worker) {
  const url = URL.createObjectURL(new Blob([CORE_WORKER_SRC], { type: 'text/javascript' }));
  const w = new WorkerImpl(url);
  const pending = new Map(); let seq = 0;
  w.onmessage = (e) => { const p = pending.get(e.data.id); if (!p) return; pending.delete(e.data.id); if (e.data.ok) p.resolve(e.data.out); else p.reject(new Error(e.data.error)); };
  const ask = (msg) => new Promise((resolve, reject) => { const id = ++seq; pending.set(id, { resolve, reject }); w.postMessage({ ...msg, id }); });
  const meta = await ask({ init: module });
  const m = (name) => (...args) => ask({ name, args });
  return {
    version: () => meta.version, contract: () => meta.contract,
    graphLayout: m('graphLayout'), proseTerms: m('proseTerms'), chunkText: m('chunkText'), maskRegions: m('maskRegions'), lineDiff: m('lineDiff'), indexSource: m('indexSource'),
  };
}

/**
 * A stand-in for the native module, on the web: the methods load the file on first use (async), so
 * nothing is downloaded until a graph is laid out or a text chunked — then it runs in a worker
 * (or, without workers, on the page). version()/contract() answer once it is loaded (null before).
 */
export function webCore({ load } = {}) {
  let core = null; let failed = null; let p = null;
  const get = () => {
    if (core) return Promise.resolve(core);
    if (!p) {
      p = (load || defaultLoad)().then(c => { core = c; return core; })
        .catch(e => { failed = String(e?.message || e); p = null; throw e; });
    }
    return p;
  };
  const m = (name) => async (...a) => (await get())[name](...a);
  return {
    version: () => (core ? core.version() : null),
    contract: () => (core ? core.contract() : null),
    loadError: () => failed,
    warm: () => get().then(() => true, () => false),
    graphLayout: m('graphLayout'), proseTerms: m('proseTerms'), chunkText: m('chunkText'),
    maskRegions: m('maskRegions'), lineDiff: m('lineDiff'), indexSource: m('indexSource'),
  };
}

async function defaultLoad() {
  const mod = require('./coreAsset').default;   // .web.js: the file; phones: null (not bundled)
  if (!mod) throw new Error('core_wasm_web_only');
  const { Asset } = require('expo-asset');
  const a = Asset.fromModule(mod);
  const module = await WebAssembly.compile(await (await fetch(a.uri)).arrayBuffer());
  if (typeof globalThis.Worker === 'function' && typeof URL?.createObjectURL === 'function') {
    try { return await workerCore(module); } catch { /* on the page, below */ }
  }
  const instance = await WebAssembly.instantiate(module, {});
  return bindCore(instance.exports);
}
