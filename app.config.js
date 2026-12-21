/**
 * The app's config = app.json, plus FIREBASE for Android push (round 44 N1).
 *
 * Without Firebase an Android build has no push address, so a host cannot
 * reach the phone while the app is closed. Put the file from your Firebase
 * project (Project settings → Your apps → Android, package com.vexyline.app)
 * next to this one as `google-services.json`, or give EAS its path with a
 * file secret: `eas env:create --name GOOGLE_SERVICES_JSON --type file …`.
 * Also upload the FCM V1 service-account key to the Expo project
 * (`eas credentials` → Android → Push Notifications) so Expo can send to it.
 */
const fs = require('fs');
const path = require('path');
const { withAndroidManifest, withDangerousMod, withGradleProperties } = require('expo/config-plugins');

/**
 * Round 53: a large Java heap for the app. Pictures (generated ones, references, the viewer)
 * are decoded on the Java side; the default heap (often 128–256 MB) ran out after a run of
 * image generations and the app was closed. Costs nothing when unused.
 */
const withLargeHeap = (config) => withAndroidManifest(config, (c) => {
  const app = c.modResults?.manifest?.application?.[0];
  if (app) app.$['android:largeHeap'] = 'true';
  return c;
});

/**
 * Round 70: an organization's own server on an isolated network usually has a certificate from the
 * organization's own authority, installed on its phones by their device management. Android apps
 * ignore such certificates unless they say otherwise — this says so (system + user authorities),
 * keeping plain http allowed as before (usesCleartextTraffic is ignored once this file exists).
 * iPhones trust an installed profile's authority once it is turned on in Certificate Trust Settings.
 */
const NSC = `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <base-config cleartextTrafficPermitted="true">
    <trust-anchors>
      <certificates src="system" />
      <certificates src="user" />
    </trust-anchors>
  </base-config>
</network-security-config>
`;
const withOrgCertificates = (config) => withAndroidManifest(withDangerousMod(config, ['android', async (c) => {
  const dir = path.join(c.modRequest.platformProjectRoot, 'app/src/main/res/xml');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'network_security_config.xml'), NSC);
  return c;
}]), (c) => {
  const app = c.modResults?.manifest?.application?.[0];
  if (app) app.$['android:networkSecurityConfig'] = '@xml/network_security_config';
  return c;
});

/**
 * Round 173: Gradle's memory for packaging. `npm run rust:android` then an EAS local build failed in
 * :app:packageRelease (PackageAndroidArtifact$IncrementalSplitterRunnable) — the step that writes every
 * native library (llama.cpp's are large) into the app, where the template's 2 GB is the usual limit hit.
 */
const GRADLE_JVM = '-Xmx4096m -XX:MaxMetaspaceSize=1024m -Dfile.encoding=UTF-8';
const withGradleMemory = (config) => withGradleProperties(config, (c) => {
  const items = c.modResults.filter((x) => !(x.type === 'property' && x.key === 'org.gradle.jvmargs'));
  items.push({ type: 'property', key: 'org.gradle.jvmargs', value: GRADLE_JVM });
  c.modResults = items;
  return c;
});

module.exports = ({ config }) => {
  const file = process.env.GOOGLE_SERVICES_JSON || path.join(__dirname, 'google-services.json');
  const has = (() => { try { return fs.statSync(file).isFile(); } catch { return false; } })();
  const out = has ? { ...config, android: { ...config.android, googleServicesFile: file } } : config;
  return withGradleMemory(withOrgCertificates(withLargeHeap(out)));
};
