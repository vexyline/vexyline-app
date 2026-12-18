/**
 * Round 30 B1: a crash during a PDF import left the app EMPTY on the next
 * start (rooms, Notebook) while the database still had everything — the
 * saved state could not be read, so the app started from nothing and saved
 * that over the real data. And the on-device embedder got inputs long enough
 * to abort natively.
 */
import assert from 'node:assert/strict';
import { makeSafeStorage, storageHealth, utf8Bytes, MAX_BYTES } from '../../src/store/safeStorage.js';
import { embedSafeText, EMBED_MAX_CHARS, EMBED_MAX_WORDS } from '../../src/services/rag/embedText.js';

const ok = (m) => console.log('  ✓', m);

function fakeBase({ failRead = new Set() } = {}) {
  const mem = new Map();
  return {
    mem,
    getItem: async (k) => { if (failRead.has(k)) throw new Error('Row too big to fit into CursorWindow'); return mem.has(k) ? mem.get(k) : null; },
    setItem: async (k, v) => { mem.set(k, v); },
    removeItem: async (k) => { mem.delete(k); },
  };
}

// Normal: saved, read back, a backup kept.
{
  const base = fakeBase();
  let t = 0;
  const st = makeSafeStorage(base, { now: () => t });
  t = 20 * 60 * 1000;
  await st.setItem('persist:root', JSON.stringify({ rooms: 1 }));
  assert.equal(await st.getItem('persist:root'), JSON.stringify({ rooms: 1 }));
  assert.equal(base.mem.get('persist:root.bak'), JSON.stringify({ rooms: 1 }), 'a good copy kept');
  ok('saved, read back, and a good copy kept');
}

// Unreadable row → the backup is used.
{
  const base = fakeBase({ failRead: new Set(['persist:root']) });
  base.mem.set('persist:root.bak', JSON.stringify({ rooms: 'from backup' }));
  const st = makeSafeStorage(base);
  assert.equal(await st.getItem('persist:root'), JSON.stringify({ rooms: 'from backup' }));
  assert(storageHealth().usedBackup.includes('persist:root'));
  ok('an unreadable saved state → the last good copy is loaded');
}

// Unreadable and no backup → start, but NEVER overwrite the stored row.
{
  const base = fakeBase({ failRead: new Set(['k2']) });
  base.mem.set('k2', 'THE REAL DATA');
  const st = makeSafeStorage(base);
  assert.equal(await st.getItem('k2'), null);
  await st.setItem('k2', JSON.stringify({ rooms: [] }));
  assert.equal(base.mem.get('k2'), 'THE REAL DATA', 'the empty start did not replace it');
  assert(storageHealth().paused.includes('k2'));
  ok('nothing readable → saving that key pauses: the stored data is not replaced by an empty start');
}

// A cut-short row (crash mid-write) counts as unreadable too.
{
  const base = fakeBase();
  base.mem.set('k3', '{"rooms":[1,2');
  base.mem.set('k3.bak', '{"rooms":[1]}');
  const st = makeSafeStorage(base);
  assert.equal(await st.getItem('k3'), '{"rooms":[1]}');
  ok('a row cut short by a crash → the backup');
}

// Too large to read back on Android → refused, the previous save stays.
{
  const base = fakeBase();
  const st = makeSafeStorage(base);
  await st.setItem('k4', '{"a":1}');
  await st.setItem('k4', JSON.stringify({ big: 'é'.repeat(MAX_BYTES / 2 + 10) }));
  assert.equal(base.mem.get('k4'), '{"a":1}');
  assert(storageHealth().refused.some(r => r.key === 'k4'));
  assert.equal(utf8Bytes('aé€😀'), 1 + 2 + 3 + 4);
  ok('a save too large for Android to read back is refused (the previous one stays)');
}

// The on-device embedder's input.
{
  const long = Array.from({ length: 900 }, (_, i) => `palabra${i}`).join(' ');
  const s = embedSafeText(long);
  assert(s.length <= EMBED_MAX_CHARS && s.split(' ').length <= EMBED_MAX_WORDS);
  assert.equal(embedSafeText(''), '.');
  assert.equal(embedSafeText('   \u0000\u0001 '), '.');
  assert.equal(embedSafeText('Hola\u0000 señor\n\n días'), 'Hola señor días');
  ok('embedder input: words and characters capped, control characters out, never empty');
}



// Round 30 B7: copies are numbered.
{
  const { copyName } = await import('../../src/utils/copyName.js');
  assert.equal(copyName('Tutor', ['Tutor']), 'Tutor (copy)');
  assert.equal(copyName('Tutor', ['Tutor', 'Tutor (copy)']), 'Tutor (copy 2)');
  assert.equal(copyName('Tutor (copy 2)', ['Tutor', 'Tutor (copy)', 'Tutor (copy 2)']), 'Tutor (copy 3)');
  assert.equal(copyName('Tutor', ['tutor (COPY)']), 'Tutor (copy 2)');
  assert(copyName('x'.repeat(60), [], 'copy', 40).length <= 40);
  console.log('  ✓ copies numbered: (copy), (copy 2), (copy 3) — a copy of a copy counts on');
}
// Round 30 A1: audio files are told apart from documents.
{
  const { isAudioFile } = await import('../../src/services/documents/importDocument.js');
  assert(isAudioFile({ mimeType: 'audio/mpeg', name: 'x' }));
  assert(isAudioFile({ name: 'voice note.M4A' }));
  assert(!isAudioFile({ mimeType: 'application/pdf', name: 'a.pdf' }));
  console.log('  ✓ audio files recognised by type or name (they attach to the message, not the document import)');
}

console.log('\nALL STORAGE TESTS PASSED');
