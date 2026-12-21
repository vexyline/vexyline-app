# Vexyline for Windows, macOS and Linux

The desktop app is the same web build as app.vexyline.com (`../dist-web`), shown by the system's own
webview through [Tauri 2](https://tauri.app) — WebView2 on Windows, WKWebView on macOS, WebKitGTK on
Linux — plus what a browser tab cannot do:

- **GGUF models on this computer** with llama.cpp: search Hugging Face in Settings → Models on this
  device, download (resumed if interrupted, each file checked against Hugging Face's SHA-256), or add a
  `.gguf` you have. The chosen model answers as "On this device". `llama-server` runs on `127.0.0.1`
  only, with a new key at each start, and stops with the app.
- **The GPU by default** (round 118): the bundled llama.cpp is its Vulkan build on Windows and Linux
  (NVIDIA, AMD, Intel) and its Metal build on Macs. It puts as many layers on the GPU as fit
  (`-ngl auto`, `--fit on`) and loads its backends itself: without a Vulkan driver it runs on the CPU,
  with the best of its CPU variants. If the GPU fails to start the model, the app starts it on the CPU
  and says why. Settings → GGUF models shows where it runs, and can turn the GPU off.
- **vexyline:// links** open in the app (invites, pairing, rooms, shared entries, any page); a second
  start hands its link to the open window.
- **Updates** (with an update key, below): Windows, macOS and the AppImage install signed updates
  themselves; the .deb / .rpm / AUR are told a version is out.
- Links open in your browser, downloads go to Downloads, notifications are the system's, one window
  (a second launch shows it), the microphone and camera for calls and voice messages. On Linux, calls
  run on the app's own engine (WebKitGTK has no WebRTC): voice with echo cancelling and noise
  suppression, the camera (V4L2) and screen sharing (the desktop's ScreenCast portal + PipeWire, or X11),
  video as VP8 in pure Rust.

Every host answers the app (its origins `tauri://localhost` / `http://tauri.localhost` are allowed by
the server; no `VEXYLINE_WEB_ORIGINS` needed).

## Build

Needs Node 22 and Rust (stable). On Linux also:
`libwebkit2gtk-4.1-dev libgtk-3-dev libayatana-appindicator3-dev librsvg2-dev patchelf libasound2-dev cmake`
(Debian/Ubuntu names; on Arch: `webkit2gtk-4.1 gtk3 libayatana-appindicator librsvg alsa-lib cmake`). The calls
engine (Linux only — the webview there has no WebRTC) builds Opus from source with cmake.

```sh
npm ci                     # the app (repository root)
cd desktop && npm ci
npm run llama              # llama.cpp's release for this computer → src-tauri/llama/
npm run build              # builds the web app, then the installers in src-tauri/target/release/bundle/
```

**Run what you built.** `./src-tauri/target/release/vexyline` starts it as it is. An installed copy (the
AUR's `vexyline-desktop-bin`, or any other package that owns `/usr/bin/vexyline`) is what the launcher and
the `vexyline` command open, not your build: Settings → About shows the commit and build date of the one
running. On Arch, `scripts/install-arch.sh` installs your build in its place (as `vexyline-desktop-local`,
from the `.deb` just made; pacman asks to remove the copy it replaces). Elsewhere, install the `.deb`,
`.rpm` or AppImage from `src-tauri/target/release/bundle/`.

`npm run dev` opens the app against `npx expo start --web` (port 8081) for working on it.
`npm run llama` takes the GPU build (Vulkan / Metal); `-- --variant cpu` the CPU-only one;
`-- --build` builds llama.cpp from source like its releases (Intel Macs: llama.cpp has no release for
them any more; needs cmake, and for Vulkan the Vulkan SDK or `libvulkan-dev glslc`);
`-- --from DIR` copies a llama.cpp you built. On Linux the libraries are stripped.

Without bundled llama.cpp the app looks for `llama-server` in `VEXYLINE_LLAMA_SERVER`, then on the PATH.
`VEXYLINE_MODELS_DIR` keeps the models elsewhere (a bigger disk).

## Release

```sh
git tag desktop-v0.9.0 && git push origin desktop-v0.9.0
```

`.github/workflows/desktop.yml` builds Windows (.msi, .exe), macOS (.dmg for Apple silicon and Intel)
and Linux (.deb, .rpm, .AppImage) into a **draft** release. Check it, publish it, then run the workflow
by hand with **aur** = `0.9.0`: it writes `PKGBUILD` and `.SRCINFO` from the published `.deb`
(`aur/update.mjs`) and pushes them to `vexyline-desktop-bin` on the AUR.

Once, for the AUR: make an account on aur.archlinux.org, add an SSH key to it, and put that private key
in the repository's secret `AUR_SSH_KEY`. The first push creates the package.

Updates, once: `npx tauri signer generate -w vexyline-updater.key` (keep the file safe — losing it
means no more updates for installed apps). Put its contents in the secret `TAURI_SIGNING_PRIVATE_KEY`
(and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` if you set one), and the `.pub` file's contents in the
repository **variable** `TAURI_UPDATER_PUBKEY`. The workflow then writes `src-tauri/tauri.updater.conf.json`
(`scripts/updater-config.mjs`), the apps carry the public key, and the release gets signed update files
and `latest.json`, which installed apps read from `releases/latest/download/latest.json`. A signature
names its version, so an old release cannot be served as a new one.

Signing: macOS builds are signed ad hoc unless the `APPLE_*` secrets are set (then signed and
notarized — the workflow lists them). Windows builds are unsigned until a code-signing certificate is
added, so SmartScreen asks once ("More info → Run anyway").

## Tests

- `npm test` — the build scripts (which llama.cpp file each platform takes, the AUR package).
- `cargo test` in `src-tauri` — downloads only from Hugging Face, safe names, the engine only on
  127.0.0.1 with a key, downloads never overwrite.
- `tests/e2e.py` — the built app on Linux under Xvfb through WebKitWebDriver (`tauri-driver`): it
  starts, the bridge answers, a GGUF model is loaded by llama.cpp — on the GPU (Mesa's software
  Vulkan GPU stands in) — and answers the app's own OpenAI-compatible client; a failing GPU falls back
  to the CPU; vexyline:// links open their page (also handed over by a second start); links and
  downloads behave. `dbus-run-session -- xvfb-run -a python3 tests/e2e.py /usr/bin/vexyline model.gguf`
- `tests/update_e2e.py` — two signed AppImages and a local HTTPS latest.json: the old one finds the
  new, refuses a wrong signature and a re-labelled version, then installs the real update.
