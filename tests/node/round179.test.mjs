/**
 * Round 179 — from a tour of every settings page at phone size: Routing called the default for each job
 * "Active on-device model" and "The phone's speech recognition" in a browser and in the desktop app, where
 * neither exists. It now says what "this device" is on each: a phone keeps its words; a browser has its
 * own speech recognition and voices but no on-device model ("None yet: choose a provider"); the desktop
 * app runs GGUF models and has no speech recognition of its own.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ok = (m) => console.log('  ✓', m);
const src = (p) => fs.readFileSync(`${process.cwd()}/${p}`, 'utf8');

{
  const J = await import('../../src/features/routing/jobs.js');
  const t = (_k, en) => en;
  const table = (platform) => ['chat', 'translate', 'vision', 'notes', 'stt', 'tts', 'search', 'embed', 'image'].map((j) => J.deviceChoice(j, t, platform));
  assert.deepEqual(table('android'), ['Active on-device model', 'Active on-device model', 'Active on-device model', 'Active on-device model', 'The phone\'s speech recognition', 'On-device voice', 'Wikipedia (built in)', 'On this device', null], 'phones unchanged');
  assert.ok(!table('web').some((x) => /phone|on-device model/i.test(x || '')), 'no phone and no on-device model in a browser');
  assert.ok(!table('desktop').some((x) => /phone|on-device model/i.test(x || '')), 'nor in the desktop app');
  for (const k of ['browserVoices', 'computerVoices', 'browserRecognition', 'noLocalModel', 'computerModel']) {
    for (const l of ['en', 'es', 'ru', 'zh', 'fr', 'de', 'pl', 'ar', 'fa', 'he', 'ja']) {
      const s = JSON.parse(src(`src/i18n/locales/${l}/settings.json`));
      assert.ok(s.providers?.[k], `${l}: settings.providers.${k}`);
    }
  }
  ok('Routing says what "this device" is: a phone, a browser, the desktop app — in 11 languages');
}
