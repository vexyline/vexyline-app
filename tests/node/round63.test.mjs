/** Round 63: assistants in other apps — the phone's side (keys, the widget snippet, origins). */
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ok = (m) => console.log('  ✓', m);
const src = (p) => fs.readFileSync(`${process.cwd()}/${p}`, 'utf8');

{
  const { originsFrom, widgetSnippet, apiExample, GROUP_LABELS } = await import('../../src/services/server/appAccess.js');
  assert.deepEqual(originsFrom('velora.example, https://www.Velora.example/shop  http://localhost:3000/'), ['https://velora.example', 'https://www.velora.example', 'http://localhost:3000']);
  assert.equal(widgetSnippet('https://cloud.example/', 'vxw_abc', 'Ve"ra'), '<script src="https://cloud.example/v1/widget.js" data-key="vxw_abc" data-title="Vera" async></script>');
  assert.match(apiExample('https://cloud.example', 'vxa_k'), /Authorization: Bearer vxa_k[\s\S]*"wait":60/);
  for (const g of ['web', 'runner', 'images', 'app_tools']) assert.ok(GROUP_LABELS[g], g);
  const editor = src('src/screens/assistant/AssistantEditorScreen.js');
  assert.match(editor, /<AppAccess assistant=\{existing\}/);
  const sheet = src('src/components/assistants/AppAccess.js');
  assert.match(sheet, /shown only once/);
  assert.ok(!/console\.log\(.*key/.test(sheet), 'keys are never logged');
  const proto = src('src/generated/protocol.js');
  for (const r of ['apikey.create', 'apptool.save', 'project.deploy', 'project.domain.add']) assert.ok(proto.includes(`"${r}"`), r);
  ok('keys for apps and websites, the snippet to paste, the app\'s own tools; the host requests are in the protocol');
}
