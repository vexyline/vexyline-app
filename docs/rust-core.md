# Rust core — report and working context

*October 2026. The numbers below were measured on a desktop CPU (Node/V8 vs a
release build). Phone numbers are expectations, not measurements.*

## What it is

`rust/vexyline-core` is a small Rust library with no dependencies. It does the CPU-heavy parsing and graph work behind project
maps and the Notebook graph. It holds no state and does not open SQLite: each call takes
text and returns text. The app turns that text into graph rows.

There are **two implementations with identical behaviour**: the Rust crate,
and a line-for-line JavaScript port that runs whenever the native module is not
linked. Shared fixtures prove they agree (positions are bit-identical; terms and
indexes are byte-identical).

## Structure

```
rust/vexyline-core/
  src/lib.rs        C ABI: version, contract, index_source, graph_layout,
                    prose_terms, free_string (panics caught at the boundary)
  src/model.rs      index contract v2: symbols, imports, exports, calls; JSON writer
  src/js.rs         JS / TS / JSX lexer + analyzer (templates, regex, JSX text)
  src/py.rs         Python (indentation ranges, decorators, imports)
  src/rs.rs         Rust (impl/trait methods, use trees, macros, raw strings)
  src/graph.rs      Notebook graph force layout (grid-bucketed, warm start)
  src/terms.rs      Notebook term extraction (topics, identifiers, keywords)
  src/inflate.rs    DEFLATE / zlib decoder (PDF FlateDecode), lenient on truncated streams
  src/pdf.rs        PDF → text (port of extract/pdf.js): object scan, object streams,
                    pages, content streams, ToUnicode CMaps, encodings, OT1
  src/chunk.rs      passages for search (port of rag/chunk.js; UTF-16 lengths)
  src/mask.rs       mask coverage + regions for many photos (port of maskInfo.js)
  src/hash.rs       SHA-256 + base64 streaming: sync fingerprints, read natively
  examples/         index · graph · terms · pdf · chunk · mask · hash — CLI wrappers for fixtures
  tests/conformance.rs   checks the fixtures in tests/fixtures/
modules/vexyline-core/      Expo module: Swift (iOS) · Kotlin + JNI shim (Android)
  — compiles as a stub when the Rust libraries are not built
scripts/build-rust-core.sh  android → rustLibs/<abi>/*.a · ios → xcframework
src/services/core/native.js        JS side of the bridge; returns null when not linked
src/services/core/codeIndex/       JS port of model/js/py/rs .rs
src/features/notebook/graphLayout.js   JS port of graph.rs
src/services/map/terms.js          the original that terms.rs ports
```

## How the app uses it

| Work | When | Bridge call | JS fallback |
|---|---|---|---|
| Code index (symbols, imports, calls) | Importing a workspace; after every `edit_file` | `indexSource(path, text)` → JSON | `codeIndex/` |
| Graph layout | Opening the Notebook graph | `graphLayout(text)` → `id\tx\ty` lines | `graphLayout.js` |
| Notebook terms | Remapping entries (once per change; the maps upgrade job) | `proseTerms(batch)` → separated records | `terms.js` |
| PDF text | Importing a PDF | `pdfTextFile(path)` — the core reads the FILE; no bytes through JS | `extract/pdf.js` |
| Passages | Indexing a text over 40 000 characters | `chunkText("max\toverlap\n" + text)` | `rag/chunk.js` |
| Mask regions | `list_images` / `show_images` (a page of photos, one call) | `maskRegions(batch)` | `maskInfo.js` |
| Sync fingerprints | `sync_workspace` (changed files only, one call) | `hashFiles(root + paths)` — read natively | `sha256(base64)` in `sync.js` |

The text formats are in `src/services/core/protocols.js` (both directions,
used by the bridge and the tests). Shared fixtures: `tests/fixtures/pdf/*.out`
(the six real PDFs in `tests/node/fixtures`), `chunk*.txt/.out`,
`mask.txt/.out`, `hash.txt/.out`; `tests/node/core.test.mjs` checks the JS side,
`tests/conformance.rs` the Rust side.

Every call is `AsyncFunction` on the module's queue, which keeps it off the JS
thread. Data crosses the bridge once per call as one string, never as many small calls.

## Measured (desktop, Rust timings include process start ≈ 5 ms)

| Work | Input | JS (V8) | Rust | Speed-up |
|---|---|---|---|---|
| Code index | 471 files, 2.5 MB | 2331 ms | 308 ms | **7.6×** |
| Graph layout, cold | 300 nodes / 600 links | 151 ms | 48 ms | **3.1×** |
| Graph layout, cold | 800 nodes / 1600 links | 421 ms | 165 ms | **2.6×** |
| Notebook terms | 140 texts, 0.5 M chars | 83 ms | 38 ms | **2.2×** |
| PDF text | 300 pages, 0.6 MB (reportlab) | 642 ms | 91 ms | **7.1×** |

The first version of terms.rs was **slower** than JS (157 ms vs 62 ms). It re-split
its word lists on every lookup. Sets built once fixed it. Measure every port;
"it's Rust" is not a speed-up by itself.

**On a phone (expected, not measured):** Hermes has no JIT. It usually runs loops like
these several times slower than V8, while the Rust code runs as native code either way.
So the gap should be **larger** on devices than in the table above. The bigger
benefit is that this work moves **off the JS thread**: scrolling and taps stay
responsive while a workspace indexes or the graph lays out. Verify with a
profiler on a mid-range Android device once the libraries are built.

## Concerns

1. **It isn't in your build yet.** Diagnostics shows "JavaScript port" until you
   run `npm run rust:android` / `rust:ios` and rebuild. Nothing breaks without it.
   You just don't get the speed-ups.
2. **Two implementations to keep in step.** Any change to an algorithm must be
   made in both. Then regenerate the fixtures and pass `cargo test` and the Node tests.
   This is the main ongoing cost.
3. **Exactness constraints.**
   - The layout avoids `sin`/`cos`, whose last bits can differ between platforms.
   - Term extraction works on UTF-16 code units and copies JS `\w`/`\s` semantics.
   - Any floating-point or Unicode shortcut breaks agreement.
4. **Bridge cost.** Each call copies its input and output as strings. That's cheap at the
   sizes above, but a fine-grained API (many tiny calls) would lose the gain. Batch
   instead.
5. **Build complexity.** Android needs the NDK and `cargo-ndk`; iOS needs Xcode and an xcframework.
   CI should build both, or a release could silently ship the stub.
6. **Packaging pitfalls (both happened):**
   - **EAS ignore rules.** EAS packs the project with `.easignore`, or `.gitignore` if there isn't one. `.gitignore` keeps the built libraries out of git, so the APK quietly got the stub, and Diagnostics said "Rust library not built". The repo's `.easignore` includes them. The build script warns if they would be dropped, and Gradle logs which ABIs it linked or that it built the stub.
   - **Modified UTF-8.** JNI `NewStringUTF` expects *Modified* UTF-8. An emoji in a doc comment or title would abort under CheckJNI. The shim returns UTF-8 **bytes**, and Kotlin decodes them. (Verified from the JVM under `-Xcheck:jni`.)
7. **Limits.**
   - Input is capped at 4 MiB per call.
   - Indexing is lexical: no type checking, no macro expansion, and dynamic imports aren't followed.
   - A panic returns an error result instead of crashing the app.

## What users get

- **Large projects:** importing and re-indexing after edits is much faster. `code_context` and edit-impact reports stay current without stalls.
- **Notebook graph:** it opens quickly, and the layout cache keeps reopening near-instant.
- **Upgrades:** after an update, the Notebook remap runs in the background without freezing scrolling.

## Context for a Rust assistant working on this crate

- **No dependencies.** Keep it that way (hand-written lexers, JSON writer, text formats).
- **JNI rules.** Strings cross JNI as UTF-8 `byte[]` in both directions, never as `jstring`/`NewStringUTF`. Kotlin wraps them as `xxxBytes` (private external) plus a public `xxx()`.
- **ABI rules.** Every `extern "C"` function takes bytes plus a length and returns an owned
  `*mut c_char` freed by `vexyline_core_free_string`. Wrap the body in `catch_unwind`.
  Never keep state between calls.
- **Contracts.** The index JSON has `contract: 2` (`model::CONTRACT`); the JS side checks it.
  Bump it on any change to the output shape, and update `codeIndex/model.js`.
- **Text formats.**
  - Layout: `W\tw\th`, `N\tid[\tx\ty]`, `L\ta\tb`; output `id\tx\ty`.
  - Terms: records split by U+001E; inside a record, `keywords U+001F text`. Output terms are split by U+001D, each `name U+001F confidence`.
- **Conformance.**
  - `npm run rust:fixtures` regenerates the code-index fixtures.
  - The graph and terms fixtures are regenerated with `examples/graph` and `examples/terms` (see `tests/fixtures/`).
  - `cargo test` checks Rust; `VEXY_TEST=maps.test.mjs npm run test:node` and `codeIndex.test.mjs` check JS.
- **Where to add the next native task.** A new `pub mod`, one `extern "C"` function, then a matching function in:
  - `vexyline_core.h`
  - `CoreBridgeLinked.swift` and `CoreBridgeStub.swift`
  - `vexyline_core_jni.c`
  - `VexylineCoreNative.kt` and `VexylineCoreModule.kt`
  - `native.js`, which returns `null` when not linked

  Plus a JS fallback and a fixture.
- **Good next candidates.**
  - Graph `shape()` (O(E), cheap today).
  - Diffing large files for workspace history.
  - Full-text chunking/tokenising before embedding.
  - Hashing many files during sync.
