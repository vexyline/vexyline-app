# Building Vexyline — Android, iOS, desktop, web

Every build starts the same way, from the repository's root:

```bash
npm ci                    # Node.js 22 + npm; also fetches the native libraries the app needs
cp .env.example .env      # optional — see below
```

**`.env` is optional.** Without it you build the normal Vexyline app (signing in to Vexyline Cloud).
`.env.example` lists every setting the app reads — the Cloud address, a store build, your own app
name — each one commented out. Expo reads `.env` whenever it bundles the app, so the same file applies
to Android, iOS, the web and the desktop app. Everything `EXPO_PUBLIC_…` is built **into** the app:
never put a key or password there.

Two things are not in `.env`:

- **`google-services.json`** (Android push notifications while the app is closed). Your Firebase
  project → Project settings → Your apps → Android, package `com.vexyline.app` → download the file and
  put it next to `app.config.js`. It is never committed. Without it the app works, but a host can
  reach the phone only while the app is open. (EAS in the cloud: an EAS file variable
  `GOOGLE_SERVICES_JSON` instead; see `app.config.js`.)
- **Signing keys** — Android keystores, Apple certificates, the desktop update key. They stay with
  EAS, in your keychain, or in CI secrets; never in the repository.

## Android

You need Android's tools once: [Android Studio](https://developer.android.com/studio) (or the
command-line tools) with **SDK platform 36, build-tools 36.0.0 and NDK 27.1.12297006**, **JDK 17**,
and `ANDROID_HOME` pointing at the SDK (`~/Android/Sdk` on Linux, `~/Library/Android/sdk` on macOS).

### On your phone, while working on the app

```bash
npx expo run:android      # a development build on a connected phone (USB debugging) or an emulator
```

### An installable APK on your own computer (EAS `--local`)

The **preview** profile makes a release APK for phones (arm64) that you install directly — no Play
Store. `--local` builds it on this computer, not on Expo's servers:

```bash
npm i -g eas-cli          # once
eas login                 # once — a free Expo account (it keeps the app's signing key)
npx eas build --local --platform android --profile preview
```

- It runs on **Linux or macOS** (on Windows: inside WSL2) and takes 10–20 minutes the first time.
- At the end the APK is in the repository's root: `build-<number>.apk`. Install it with
  `adb install build-<number>.apk`, or copy it to the phone and open it.
- The first build asks to **generate a keystore** — say yes. EAS keeps it in your Expo account, so
  every later build is signed with the same key and installs over the previous one. (To keep the
  keystore yourself instead: `eas credentials`, or `"credentialsSource": "local"` with a
  `credentials.json` — see Expo's docs.)
- `app.json` names its Expo project (`owner`, `extra.eas.projectId`, `updates.url`). If that project
  isn't yours, remove those three and run `eas init` — it makes your own project and writes `owner`
  and `projectId` back (`eas update:configure` adds `updates.url`, only if you use EAS Update).
- `.env` is used: EAS packs it with the project (`.easignore` leaves it in). `.env.local` is not packed.

The profiles in `eas.json`:

| Profile | What you get |
|---|---|
| `development` | a debug APK with the development client (for `npx expo start`) |
| `preview` | a release APK for arm64 phones, installed directly — the usual one for testing |
| `production` | an `.aab` for Google Play; sets `EXPO_PUBLIC_STORE_BUILD=1` (no checkout outside the store) |

An x86_64 emulator needs another architecture: `npx expo run:android`, or the development profile.

### Without an Expo account

```bash
npx expo prebuild --platform android --clean
cd android && ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a
# → android/app/build/outputs/apk/release/app-release.apk
```

That APK is signed with Android's debug key: fine for your own phones, not for Google Play, and a
later build signed with another key cannot update it (uninstall first).

## iOS

On a Mac with Xcode:

```bash
npx expo run:ios                                            # simulator or a connected iPhone
npx eas build --local --platform ios --profile preview      # an .ipa for registered devices
```

Installing on an iPhone needs an Apple Developer account (EAS asks for it and makes the certificates).

## Desktop — Windows, macOS, Linux

The desktop app is the web app inside [Tauri](https://tauri.app), with llama.cpp for models on the
computer. It needs **Rust** (stable, from [rustup.rs](https://rustup.rs)) as well, and on Linux:
`libwebkit2gtk-4.1-dev libgtk-3-dev libayatana-appindicator3-dev librsvg2-dev patchelf`
(Arch: `webkit2gtk-4.1 gtk3 libayatana-appindicator librsvg`).

```bash
npm ci                    # at the root (if not done)
cd desktop && npm ci
npm run llama             # downloads llama.cpp for this computer (GPU build: Vulkan / Metal)
npm run build             # builds the web app (with your .env), then the installers
# → desktop/src-tauri/target/release/bundle/  (.deb .rpm .AppImage | .msi .exe | .dmg)
```

Builds are for the system you build on. Without an update key the app simply doesn't update itself;
with one (`TAURI_SIGNING_PRIVATE_KEY` in the build's environment) it does — `desktop/README.md` has
the release workflow (all three systems in GitHub Actions, the AUR package, signing). When the app
runs: `VEXYLINE_LLAMA_SERVER` uses a llama-server of your own, `VEXYLINE_MODELS_DIR` keeps models on
another disk.

## Web

```bash
npm run web               # development, in your browser
npm run web:build         # the static build → dist-web/
```

Serve `dist-web/` with any static web server that sends `index.html` for unknown paths. The host the
web app talks to must allow its address: `VEXYLINE_WEB_ORIGINS=https://your.site` on that host.

## Check before you commit

```bash
npm run check             # build info, translations, docs, lint and the specification tests
```

The Rust parts (the core and the Monero / Wownero wallets) come built; to build them yourself see the
README ("The Rust parts").
