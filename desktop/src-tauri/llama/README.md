llama.cpp's `llama-server` and its libraries for this platform go here before a release build:
`npm run llama` (desktop/scripts/fetch-llama.mjs) downloads the pinned llama.cpp release for the
machine it runs on (CI does it for each platform). Without them the app looks for `llama-server` on
the PATH (on Arch: the `llama.cpp` package) or in VEXYLINE_LLAMA_SERVER.
