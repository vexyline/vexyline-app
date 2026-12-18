// JNI shim: Kotlin (VexylineCoreNative) → the Rust core's C ABI.
// Source text crosses as UTF-8 bytes; the JSON result comes back as a
// Java string. Every Rust-owned string is freed here.
#include <jni.h>
#include <stdint.h>
#include <stddef.h>

char *vexyline_core_version(void);
uint32_t vexyline_core_contract(void);
char *vexyline_core_index_source(const char *path, const uint8_t *source, size_t source_len);
char *vexyline_core_graph_layout(const uint8_t *input, size_t len);
char *vexyline_core_prose_terms(const uint8_t *input, size_t len);
char *vexyline_core_pdf_text_file(const char *path);
char *vexyline_core_chunk_text(const uint8_t *input, size_t len);
char *vexyline_core_mask_regions(const uint8_t *input, size_t len);
char *vexyline_core_hash_files(const uint8_t *input, size_t len);
char *vexyline_core_line_diff(const uint8_t *input, size_t len);
void vexyline_core_free_string(char *ptr);

#include <string.h>

/* Results go back as raw UTF-8 BYTES, decoded in Kotlin. NewStringUTF
   expects *Modified* UTF-8: an emoji (4-byte UTF-8) in a title or a doc
   comment would make ART's CheckJNI abort the app, or come out garbled. */
static jbyteArray take(JNIEnv *env, char *s) {
  if (!s) return NULL;
  jsize len = (jsize) strlen(s);
  jbyteArray out = (*env)->NewByteArray(env, len);
  if (out) (*env)->SetByteArrayRegion(env, out, 0, len, (const jbyte *) s);
  vexyline_core_free_string(s);
  return out;
}

JNIEXPORT jbyteArray JNICALL
Java_expo_modules_vexylinecore_VexylineCoreNative_versionBytes(JNIEnv *env, jobject self) {
  return take(env, vexyline_core_version());
}

JNIEXPORT jint JNICALL
Java_expo_modules_vexylinecore_VexylineCoreNative_contract(JNIEnv *env, jobject self) {
  return (jint) vexyline_core_contract();
}

JNIEXPORT jbyteArray JNICALL
Java_expo_modules_vexylinecore_VexylineCoreNative_graphLayoutBytes(JNIEnv *env, jobject self, jbyteArray input) {
  jsize len = (*env)->GetArrayLength(env, input);
  jbyte *bytes = (*env)->GetByteArrayElements(env, input, NULL);
  char *out = vexyline_core_graph_layout((const uint8_t *) bytes, (size_t) len);
  (*env)->ReleaseByteArrayElements(env, input, bytes, JNI_ABORT);
  return take(env, out);
}

JNIEXPORT jbyteArray JNICALL
Java_expo_modules_vexylinecore_VexylineCoreNative_proseTermsBytes(JNIEnv *env, jobject self, jbyteArray input) {
  jsize len = (*env)->GetArrayLength(env, input);
  jbyte *bytes = (*env)->GetByteArrayElements(env, input, NULL);
  char *out = vexyline_core_prose_terms((const uint8_t *) bytes, (size_t) len);
  (*env)->ReleaseByteArrayElements(env, input, bytes, JNI_ABORT);
  return take(env, out);
}

JNIEXPORT jbyteArray JNICALL
Java_expo_modules_vexylinecore_VexylineCoreNative_indexSourceBytes(JNIEnv *env, jobject self, jbyteArray path, jbyteArray source) {
  /* The path arrives as UTF-8 bytes too (GetStringUTFChars is Modified UTF-8). */
  jsize plen = (*env)->GetArrayLength(env, path);
  char p[4096];
  if (plen > (jsize) sizeof(p) - 1) plen = (jsize) sizeof(p) - 1;
  (*env)->GetByteArrayRegion(env, path, 0, plen, (jbyte *) p);
  p[plen] = 0;
  jsize len = (*env)->GetArrayLength(env, source);
  jbyte *bytes = (*env)->GetByteArrayElements(env, source, NULL);
  char *out = vexyline_core_index_source(p, (const uint8_t *) bytes, (size_t) len);
  (*env)->ReleaseByteArrayElements(env, source, bytes, JNI_ABORT);
  return take(env, out);
}

/* Text in (UTF-8 bytes) → text out: the batched helpers share one shape. */
typedef char *(*text_fn)(const uint8_t *, size_t);
static jbyteArray text_call(JNIEnv *env, jbyteArray input, text_fn fn) {
  jsize len = (*env)->GetArrayLength(env, input);
  jbyte *bytes = (*env)->GetByteArrayElements(env, input, NULL);
  char *out = fn((const uint8_t *) bytes, (size_t) len);
  (*env)->ReleaseByteArrayElements(env, input, bytes, JNI_ABORT);
  return take(env, out);
}

JNIEXPORT jbyteArray JNICALL
Java_expo_modules_vexylinecore_VexylineCoreNative_chunkTextBytes(JNIEnv *env, jobject self, jbyteArray input) {
  return text_call(env, input, vexyline_core_chunk_text);
}

JNIEXPORT jbyteArray JNICALL
Java_expo_modules_vexylinecore_VexylineCoreNative_maskRegionsBytes(JNIEnv *env, jobject self, jbyteArray input) {
  return text_call(env, input, vexyline_core_mask_regions);
}

JNIEXPORT jbyteArray JNICALL
Java_expo_modules_vexylinecore_VexylineCoreNative_hashFilesBytes(JNIEnv *env, jobject self, jbyteArray input) {
  return text_call(env, input, vexyline_core_hash_files);
}

/* A file path (UTF-8, NUL-terminated here): the core reads the PDF itself. */
JNIEXPORT jbyteArray JNICALL
Java_expo_modules_vexylinecore_VexylineCoreNative_pdfTextFileBytes(JNIEnv *env, jobject self, jbyteArray path) {
  jsize plen = (*env)->GetArrayLength(env, path);
  char p[4096];
  if (plen > (jsize) sizeof(p) - 1) plen = (jsize) sizeof(p) - 1;
  (*env)->GetByteArrayRegion(env, path, 0, plen, (jbyte *) p);
  p[plen] = 0;
  return take(env, vexyline_core_pdf_text_file(p));
}

JNIEXPORT jbyteArray JNICALL
Java_expo_modules_vexylinecore_VexylineCoreNative_lineDiffBytes(JNIEnv *env, jobject self, jbyteArray input) {
  return text_call(env, input, vexyline_core_line_diff);
}
