/**
 * What the user drew on photos, for assistants: mask regions and drawings in
 * words (features/notebook/maskInfo), and the photo tools' selection and
 * paging (list_images / show_images: "send 10 more" continues by itself).
 */
import assert from 'node:assert/strict';
import { describeMarks, marksLine, placeOf, rasterize, regionsOf } from '../../src/features/notebook/maskInfo.js';
import { configureAppState } from '../../src/services/appState.js';
import imagesInjector from '../../src/services/context/injectors/images.js';
import { selectGroups } from '../../src/services/context/intent.js';

const ok = (m) => console.log('  ✓', m);

// ── Marks in words ──────────────────────────────────────────────────────────
{
  assert.equal(placeOf(0.1, 0.1), 'top-left');
  assert.equal(placeOf(0.5, 0.5), 'centre');
  assert.equal(placeOf(0.9, 0.5), 'right');
  // Two separate mask blobs: top-left and bottom-right.
  const strokes = [
    { mask: true, width: 0.05, points: [0.1, 0.1, 0.2, 0.15] },
    { mask: true, width: 0.05, points: [0.8, 0.8, 0.85, 0.9] },
    { color: '#ff3b30', width: 0.01, points: [0.4, 0.4, 0.6, 0.6] },
  ];
  const d = describeMarks(strokes, 1);
  assert.equal(d.masked, true);
  assert.equal(d.regions.length, 2);
  assert(d.coverage > 0.003 && d.coverage < 0.05, `coverage ${d.coverage}`);
  assert.deepEqual(d.regions.map(r => placeOf(r.cx, r.cy)).sort(), ['bottom-right', 'top-left']);
  assert.equal(d.drawings[0].name, 'red');
  assert.match(d.text, /Mask: covers \d+% of the photo in 2 regions/);
  assert.match(marksLine(strokes, 1), /mask \d+% \(2 regions/);
  assert.equal(marksLine([], 1), 'no marks');
  // Overlapping strokes are one region (a union), not two.
  const one = regionsOf(rasterize([{ mask: true, width: 0.05, points: [0.3, 0.3, 0.5, 0.3] }, { mask: true, width: 0.05, points: [0.4, 0.25, 0.4, 0.5] }], 1));
  assert.equal(one.length, 1);
  // A wide photo: the grid follows its shape.
  const wide = rasterize([{ mask: true, width: 0.1, points: [0.5, 0.5] }], 2);
  assert.equal(wide.gw, 64); assert.equal(wide.gh, 32);
  ok('mask regions, coverage, position and drawing colours, from the strokes alone');
}

// ── list_images / show_images ───────────────────────────────────────────────
{
  const arts = [];
  for (let i = 0; i < 25; i++) {
    arts.push({
      id: `img${i}`, access: { mode: 'all' }, type: 'image', uri: `file:///p${i}.jpg`, title: `Photo ${String(i).padStart(2, '0')}`,
      createdAt: new Date(Date.UTC(2026, 9, 1, 0, i)).toISOString(), folderId: i < 20 ? 'f_trip' : null, width: 400, height: 300,
      ...(i % 4 === 0 ? { annotations: { strokes: [{ mask: true, width: 0.05, points: [0.5, 0.5, 0.6, 0.6] }] } } : {}),
    });
  }
  arts.push({ id: 'doc1', type: 'report', title: 'Not a photo', content: 'x', createdAt: '2026-10-02T00:00:00Z' });
  configureAppState({ getState: () => ({ notebook: { artifacts: arts, folders: [{ id: 'f_trip', name: 'Trip' }] } }), dispatch: () => {} });
  const ctx = { assistant: { id: 'a1' }, roomId: 'R9', toolsOffered: true };
  const tools = Object.fromEntries(imagesInjector.tools(ctx).map(t => [t.name, t]));

  const listed = await tools.list_images.run({ folder: 'trip', masked: 'only' });
  assert.match(listed, /^5 photo\(s\) in "Trip", 5 with a mask/);
  assert.match(listed, /img0 · Photo 00 · 400×300 · mask/);
  assert.match(await tools.list_images.run({ folder: 'nowhere' }), /No folder called "nowhere"\. Folders: Trip/);

  const shown = [];
  const turn = { attach: (ids) => shown.push(ids) };
  const a = await tools.show_images.run({ folder: 'Trip', count: 10 }, turn);
  assert.match(a, /Shown 1–10 of 20 from "Trip"/);
  const b = await tools.show_images.run({ folder: 'Trip', count: 10 }, turn);   // "send 10 more"
  assert.match(b, /Shown 11–20 of 20/); assert.match(b, /last of them/);
  assert.deepEqual(shown[1], arts.slice(10, 20).map(x => x.id));
  assert.match(await tools.show_images.run({ folder: 'Trip' }, turn), /already shown/);
  assert.match(await tools.show_images.run({ folder: 'Trip', restart: true, count: 3 }, turn), /Shown 1–3 of 20/);
  assert.equal((await tools.show_images.run({ count: 50 }, turn)).match(/Shown 1–10 of 25/)?.length, 1);   // capped at 10

  assert.match(await tools.describe_marks.run({ id: 'img4' }), /Photo 04:\nMask: covers/);
  assert.match(await tools.describe_marks.run({ id: 'img5' }), /nothing drawn/);
  assert.match(await tools.apply_mask_effect.run({ effect: 'blur', ids: ['img5'] }, turn), /None of those photos has a mask/);
  assert.match(await tools.apply_mask_effect.run({ effect: 'melt', ids: ['img4'] }, turn), /Effect must be one of/);
  ok('photos by folder and mask; show_images pages by itself ("send 10 more"); masks required for effects');
}

// ── The group is chosen for photo work ──────────────────────────────────────
{
  assert(selectGroups('send me 10 photos from Trip').has('images'));
  assert(selectGroups('blur the masked area on all of them').has('images'));
  assert(selectGroups('Solo desenfoca las fotos').has('images'));
  assert(!selectGroups('what time is it').has('images'));
  ok('photo, mask and blur requests load the photo tools');
}

{
  const { imageSize, imageSizeB64 } = await import('../../src/utils/imageSize.js');
  const png = new Uint8Array(32); png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 0x04, 0x00, 0, 0, 0x02, 0xd0]);
  assert.deepEqual(imageSize(png), { width: 1024, height: 720 });
  const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 17, 8, 0x01, 0xe0, 0x02, 0x80, 3, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(imageSize(jpg), { width: 640, height: 480 });
  assert.deepEqual(imageSizeB64(Buffer.from(png).toString('base64')), { width: 1024, height: 720 });
  assert.equal(imageSize(new Uint8Array(30)), null);
  console.log('  ✓ image size from the bytes (PNG, JPEG): web / machine / generated images show their resolution');
}

{
  const { photoRows } = await import('../../src/features/room/photoRows.js');
  const rows = photoRows([1.5, 0.75, 1, 1.33, 1.78], 264, { gap: 4 });
  assert(rows.length >= 2 && rows.length <= 3, `rows: ${rows.length}`);
  for (const r of rows.slice(0, -1)) assert.equal(r.items.reduce((n, x) => n + x.width, 0) + 4 * (r.items.length - 1), 264, 'full rows fill the width');
  assert.deepEqual(rows.flatMap(r => r.items.map(x => x.index)), [0, 1, 2, 3, 4], 'order kept');
  const one = photoRows([0.5], 264);
  assert.equal(one[0].height, Math.round(264 / 0.6), 'a tall single photo is capped');
  console.log('  ✓ several photos: justified rows at their own shapes');
}

{
  const { kindFacts } = await import('../../src/features/notebook/kindFacts.js');
  const photo = kindFacts({ type: 'image', width: 4032, height: 3024, annotations: { strokes: [{ mask: true }, {}] }, folderId: 'f2' },
    { folders: [{ id: 'f1', name: 'Work' }, { id: 'f2', name: 'Trip', parentId: 'f1' }] });
  assert.equal(photo[0].title, '4032 × 3024');
  assert.match(photo[0].subtitle, /12\.2 MP · 4:3/);
  assert(photo.some(f => f.title === 'Work › Trip'), 'the folder path');
  assert(photo.some(f => /2 stroke\(s\), 1 as a mask/.test(f.title)));
  const doc = kindFacts({ type: 'document', content: '# A\n\n' + 'word '.repeat(500) + '\n## B\n[x](https://a.b)' });
  assert.match(doc[0].title, /^50\d words/);
  assert(doc.some(f => f.title === 'about 2 min'));
  assert(doc.some(f => f.title === '2 section(s)') && doc.some(f => f.title === '1 link(s)'));
  const ws = kindFacts({ type: 'workspace', workspaceId: 'w' }, { listFiles: () => [{ path: 'src/a.rs', size: 2048 }, { path: 'Cargo.toml', size: 100 }, { path: 'README.md', size: 50 }] });
  assert(ws.some(f => f.title === '3 file(s) · 2 KB') && ws.some(f => /Rust 1/.test(f.title)) && ws.some(f => f.title === 'README.md'));
  console.log('  ✓ info sheets: per-kind facts (resolution, words and reading time, files and languages, folder path)');
}

console.log('\nALL IMAGE TESTS PASSED');
