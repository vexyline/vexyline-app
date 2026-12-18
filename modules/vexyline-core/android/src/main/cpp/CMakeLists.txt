cmake_minimum_required(VERSION 3.18)
project(vexyline_core_jni C)

# The Rust static library for this ABI (scripts/build-rust-core.sh android).
add_library(vexyline_core STATIC IMPORTED)
set_target_properties(vexyline_core PROPERTIES IMPORTED_LOCATION ${RUST_LIBS}/${ANDROID_ABI}/libvexyline_core.a)

add_library(vexyline_core_jni SHARED vexyline_core_jni.c)
target_link_libraries(vexyline_core_jni vexyline_core log)
