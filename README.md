# Vexyline — the app

Vexyline is a messenger where language stops being a barrier and assistants sit beside every
conversation. People talk to people, people talk to assistants, and assistants work for them — in
rooms that hold any mix of them, grouped into servers when a community needs a shared home. Each
person reads every message in their own language.

The phone is the primary computer: models can run on the device, knowledge is indexed on the device,
and a server is something you choose to connect — Vexyline Cloud, or a host you run yourself.

Website, downloads and help: **[vexyline.com](https://vexyline.com)** · try it in your browser, no account needed: **[app.vexyline.com](https://app.vexyline.com)**.

This repository is the **app** — Android, iOS and the web — and everything it runs on the device:

- rooms, servers, calls (voice, video, your camera and your screen at the same time, live captions, push to talk), translation, assistants and their tools, notebooks, projects and apps
- end-to-end encrypted rooms (X25519 + ML-KEM-768 keys made from your 12 words)
- a non-custodial wallet: Bitcoin-family, Ethereum and EVM networks, Solana, Monero and Wownero
  (scanned and signed on the device — keys never leave it)
- the Rust cores it uses: `rust/vexyline-core` (code index, graph layout, text tools — linked on
  phones, WebAssembly on the web) and `rust/vexyline-wallet` / `rust/vexyline-wallet-wow` (Monero and
  Wownero, WebAssembly everywhere)

The server (the host), Vexyline Cloud and the website are not part of this repository.

## Build it

**[BUILDING.md](BUILDING.md)** has every build step by step — an installable Android APK on your own
computer (`npx eas build --local --platform android --profile preview`), iOS, the desktop app and the
web — and **`.env.example`** lists the settings the app reads (all optional: `cp .env.example .env`).

In short: you need **Node.js 22** and **npm**. For phones: the Android SDK (and a device or emulator) or Xcode
on a Mac.

```bash
npm ci                 # installs, and fetches the native libraries the app needs
npm run web            # the web app in your browser
npx expo run:android   # a development build on an Android device or emulator
npx expo run:ios       # the same on iOS (macOS with Xcode)
```

Release builds use [EAS](https://docs.expo.dev/build/introduction/): `eas build -p android`. For
your own builds, change `owner`, `extra.eas.projectId` and `updates.url` in `app.json` to your own
Expo project (and the bundle identifiers if you publish it). Push notifications on Android need your
own Firebase file as `google-services.json` next to `app.config.js` (it is never committed).

### The Rust parts (optional)

The app ships with the Rust cores already built:
`assets/rust/*.wasm` for the web and the wallets, and a JavaScript port of the core wherever the native
library is not linked. To build them yourself you need [Rust](https://rustup.rs):

```bash
npm run rust:test                                   # the core's tests
rustup target add wasm32-unknown-unknown
npm run rust:wasm                                   # the three .wasm files (needs binaryen's wasm-opt: npx binaryen)
cargo install cargo-ndk && npm run rust:android     # the core for Android (needs the NDK)
npm run rust:ios                                    # the core for iOS (macOS)
(cd rust/vexyline-wallet && cargo test)             # Monero engine tests
(cd rust/vexyline-wallet-wow && cargo test)         # Wownero engine tests
```

`rust/vexyline-wallet-wow/vendor/` holds [monero-oxide](https://github.com/monero-oxide/monero-oxide)
(MIT) adapted to Wownero's rules — every change is marked `VEXYLINE-WOW`.

## Check it

```bash
npm run check          # build info, translations, docs, lint, and the tests below
npm run lint
npm run test:node      # the app's specification tests (tests/node)
```

## Where things are

| Path | What |
|---|---|
| `App.js`, `src/navigation` | start-up and screens' routes |
| `src/screens`, `src/components` | the interface (theme tokens in `src/theme`) |
| `src/services` | everything that is not drawing: rooms, servers, e2e, wallet, models, tools… |
| `src/services/server` | talking to a host (WebSocket protocol in `src/generated/protocol.js`) |
| `src/services/e2e` | encrypted rooms |
| `src/services/wallet` | the wallet; `wallet/xmr` the Monero/Wownero engine's side |
| `src/i18n` | the interface's texts (`npm run i18n`) |
| `docs/vexy` | the in-app guide (`npm run docs` builds it into the app) |
| `modules/` | the app's own native modules (Expo) |
| `packages/` | code shared with the host (`vexy-agent`, `vexy-canvas`) |
| `rust/` | the Rust cores |
| `tests/node` | specification tests, run with Node |

## Contributing, security, licence

See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md) — please report security
problems privately, not as issues.

Vexyline is free software: you can redistribute it and/or modify it under the terms of the **GNU
Affero General Public License, version 3** (AGPL-3.0, [LICENSE](LICENSE)). It comes with no warranty. Third-party
components keep their own licences ([THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)). The Vexyline
name and logo are not licensed for use in your own builds — see [NOTICE.md](NOTICE.md).

## Support Vexyline

Vexyline is made by a small team and has no ads. If it is useful to you, you can help it go on:
**[vexyline.com/donate](https://vexyline.com/donate)**. Thank you.
