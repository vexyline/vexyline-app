/**
 * A stand-in Monero/Wownero node for tests (round 107): monerod's JSON-RPC (get_last_block_header,
 * get_block_headers_range, get_block), /get_transactions and get_blocks.bin (epee), serving
 * monero-oxide's published block and transaction at every height. Knobs on `ctl`:
 *   bin: 'ok' | 'fail' (HTTP 500) | 'hang' (never answers) · binDelay / jsonDelay (ms) ·
 *   lagging: a server that many blocks behind gets every other request (a load balancer).
 *   fat: copies of the transaction in each get_blocks.bin block (real-sized answers — round 107b).
 */
import http from 'node:http';
import fs from 'node:fs';

export async function standinNode({ top = 1100, root = process.cwd() } = {}) {
  const vec = fs.readFileSync(`${root}/rust/vexyline-wallet/tests/engine.rs`, 'utf8');
  const BLOCK = Buffer.from(vec.match(/pub const BLOCK: &str = "([0-9a-f]+)"/)[1], 'hex');
  const TX = Buffer.from(vec.match(/pub const TX: &str = "([0-9a-f]+)"/)[1], 'hex');
  const vint = (n) => {
    if (n < 64) return Buffer.from([n << 2]);
    if (n < 16384) { const b = Buffer.alloc(2); b.writeUInt16LE((n << 2) | 1); return b; }
    const b = Buffer.alloc(4); b.writeUInt32LE(((n << 2) | 2) >>> 0); return b;
  };
  const name = (k) => Buffer.concat([Buffer.from([k.length]), Buffer.from(k)]);
  const str = (k, v) => Buffer.concat([name(k), Buffer.from([10]), vint(v.length), v]);
  const u64 = (k, v) => { const b = Buffer.alloc(8); b.writeBigUInt64LE(BigInt(v)); return Buffer.concat([name(k), Buffer.from([5]), b]); };
  const sect = (fields) => Buffer.concat([vint(fields.length), ...fields]);
  const objs = (k, list) => Buffer.concat([name(k), Buffer.from([12 | 0x80]), vint(list.length), ...list.map(sect)]);
  const u64s = (k, list) => Buffer.concat([name(k), Buffer.from([5 | 0x80]), vint(list.length), ...list.map(v => { const b = Buffer.alloc(8); b.writeBigUInt64LE(BigInt(v)); return b; })]);
  const HEADER = Buffer.from([0x01, 0x11, 0x01, 0x01, 0x01, 0x01, 0x02, 0x01, 0x01]);
  const prevHex = BLOCK.subarray(7, 39).toString('hex');
  const header = (h) => ({ height: h, hash: h.toString(16).padStart(64, '0'), prev_hash: prevHex, timestamp: 1_700_000_000 + h });
  const ctl = { fat: 1, bin: 'ok', binDelay: 0, jsonDelay: 0, lagging: 0, flip: 0, count: { bin: 0, getBlock: 0, txs: 0, info: 0 } };
  const wait = (ms) => ms ? new Promise(r => setTimeout(r, ms)) : null;
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', c => chunks.push(c));
    req.on('end', async () => {
      const body = Buffer.concat(chunks);
      const json = (v) => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(v)); };
      const have = top - (ctl.lagging && (ctl.flip++ % 2 === 1) ? ctl.lagging : 0);
      if (req.url === '/get_blocks.bin') {
        ctl.count.bin++;
        if (ctl.bin === 'hang') return;   // never answers
        if (ctl.bin === 'fail') { res.statusCode = 500; return res.end('no'); }
        await wait(ctl.binDelay);
        const start = Number(body.readBigUInt64LE(body.indexOf('start_height') + 13));
        const max = Number(body.readBigUInt64LE(body.indexOf('max_block_count') + 16));
        if (start >= have) return res.end(Buffer.concat([HEADER, sect([str('status', Buffer.from('Failed'))])]));
        const n = Math.min(max, have - start);
        const blocks = Array.from({ length: n }, () => [str('block', BLOCK), objs('txs', Array.from({ length: ctl.fat }, () => [str('blob', TX), str('prunable_hash', Buffer.alloc(32, 7))]))]);
        const indices = Array.from({ length: n }, () => [objs('indices', [[u64s('indices', [100])], [u64s('indices', [101, 102])]])]);
        res.setHeader('content-type', 'application/octet-stream');
        return res.end(Buffer.concat([HEADER, sect([str('status', Buffer.from('OK')), u64('start_height', start), objs('blocks', blocks), objs('output_indices', indices)])]));
      }
      if (req.url === '/get_transactions') {
        ctl.count.txs++;
        await wait(ctl.jsonDelay);
        const { txs_hashes: hs } = JSON.parse(body.toString());
        return json({ status: 'OK', txs: hs.map(h => h.startsWith('m') ? { tx_hash: h, pruned_as_hex: '', as_hex: '00', output_indices: [100] } : { tx_hash: h, pruned_as_hex: TX.toString('hex'), output_indices: [101, 102] }) });
      }
      if (req.url === '/json_rpc') {
        const r = JSON.parse(body.toString());
        if (r.method === 'get_last_block_header') { ctl.count.info++; return json({ result: { block_header: header(have - 1) } }); }
        if (r.method === 'get_block_headers_range') {
          const { start_height: a, end_height: b } = r.params;
          if (b >= have) return json({ error: { code: -2, message: 'Invalid start/end heights.' } });
          return json({ result: { headers: Array.from({ length: b - a + 1 }, (_, i) => header(a + i)) } });
        }
        if (r.method === 'get_block') {
          ctl.count.getBlock++;
          await wait(ctl.jsonDelay);
          const h = r.params.height;
          if (h >= have) return json({ error: { code: -2, message: 'height out of range' } });
          return json({ result: { blob: BLOCK.toString('hex'), block_header: header(h), miner_tx_hash: `m${h}`, tx_hashes: [`t${h}`] } });
        }
        if (r.method === 'get_block_count') return json({ result: { count: have } });
        return json({ error: { code: -1, message: 'not here' } });
      }
      return json({ status: 'OK', txs: [] });
    });
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${server.address().port}`, ctl, top, close: () => { server.closeAllConnections?.(); server.close(); } };
}
