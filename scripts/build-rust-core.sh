#!/usr/bin/env bash
# Build rust/vexyline-core for the app's native module (modules/vexyline-core).
#
#   scripts/build-rust-core.sh android   → android/src/main/rustLibs/<abi>/libvexyline_core.a
#   scripts/build-rust-core.sh ios       → ios/VexylineCore.xcframework
#
# Android needs the NDK and `cargo install cargo-ndk`; iOS needs Xcode.
# Targets are added with rustup when missing. Rebuild the dev client
# afterwards (npx expo run:android / run:ios): until the libraries exist the
# module compiles as a stub and the app uses the JS indexer.
set -euo pipefail
cd "$(dirname "$0")/.."
CRATE=rust/vexyline-core
MODULE=modules/vexyline-core
PROFILE=release

# EAS packs the project with .easignore — or, if it is missing, .gitignore,
# which keeps these libraries out of git. Then the app silently builds the stub.
check_eas_ignore() {
  if [ ! -f .easignore ] && grep -q "$1" .gitignore 2>/dev/null; then
    echo "WARNING: .gitignore excludes $MODULE/$1 and there is no .easignore —"
    echo "         EAS builds will NOT include the Rust core. Keep the .easignore from the repo."
  elif [ -f .easignore ] && grep -q "$1" .easignore; then
    echo "WARNING: .easignore excludes $MODULE/$1 — EAS builds will NOT include the Rust core."
  fi
}

case "${1:-}" in
  android)
    # Round 173: the app is built for arm64-v8a only (app.json → expo-build-properties buildArchs). Other
    # ABIs here added lib/<abi>/ folders holding only this library — a 32-bit phone would pick that folder
    # and miss every other library — and more for packaging to carry. VEXY_ABIS="arm64-v8a x86_64" for more.
    read -r -a ABIS <<< "${VEXY_ABIS:-arm64-v8a}"
    TARGETS=()
    for a in "${ABIS[@]}"; do
      case "$a" in
        arm64-v8a) TARGETS+=(aarch64-linux-android) ;;
        armeabi-v7a) TARGETS+=(armv7-linux-androideabi) ;;
        x86_64) TARGETS+=(x86_64-linux-android) ;;
        x86) TARGETS+=(i686-linux-android) ;;
        *) echo "unknown ABI: $a" >&2; exit 1 ;;
      esac
    done
    # Libraries of ABIs not built now would still be packed: gone.
    if [ -d "$MODULE/android/src/main/rustLibs" ]; then
      for d in "$MODULE/android/src/main/rustLibs"/*/; do
        [ -d "$d" ] || continue
        keep=0; for a in "${ABIS[@]}"; do [ "$(basename "$d")" = "$a" ] && keep=1; done
        [ "$keep" = 1 ] || { echo "removing $(basename "$d") (not built now)"; rm -rf -- "$d"; }
      done
    fi
    rustup target add "${TARGETS[@]}"
    for i in "${!ABIS[@]}"; do
      # Run inside the crate: cargo-ndk does not pass --manifest-path through to cargo.
      (cd "$CRATE" && cargo ndk -t "${ABIS[$i]}" -P 24 build --release)
      mkdir -p "$MODULE/android/src/main/rustLibs/${ABIS[$i]}"
      cp "$CRATE/target/${TARGETS[$i]}/$PROFILE/libvexyline_core.a" "$MODULE/android/src/main/rustLibs/${ABIS[$i]}/"
    done
    echo "Android libraries in $MODULE/android/src/main/rustLibs"
    check_eas_ignore "android/src/main/rustLibs"
    ;;
  ios)
    TARGETS=(aarch64-apple-ios aarch64-apple-ios-sim x86_64-apple-ios)
    rustup target add "${TARGETS[@]}"
    for t in "${TARGETS[@]}"; do cargo build --manifest-path "$CRATE/Cargo.toml" --release --target "$t"; done
    SIM="$CRATE/target/ios-sim-universal/$PROFILE"
    mkdir -p "$SIM"
    lipo -create "$CRATE/target/aarch64-apple-ios-sim/$PROFILE/libvexyline_core.a" "$CRATE/target/x86_64-apple-ios/$PROFILE/libvexyline_core.a" -output "$SIM/libvexyline_core.a"
    rm -rf "$MODULE/ios/VexylineCore.xcframework"
    xcodebuild -create-xcframework \
      -library "$CRATE/target/aarch64-apple-ios/$PROFILE/libvexyline_core.a" -headers "$MODULE/ios/include" \
      -library "$SIM/libvexyline_core.a" -headers "$MODULE/ios/include" \
      -output "$MODULE/ios/VexylineCore.xcframework"
    echo "iOS framework at $MODULE/ios/VexylineCore.xcframework (run pod install / expo prebuild)"
    check_eas_ignore "ios/VexylineCore.xcframework"
    ;;
  *)
    echo "usage: $0 android|ios" >&2; exit 1 ;;
esac
