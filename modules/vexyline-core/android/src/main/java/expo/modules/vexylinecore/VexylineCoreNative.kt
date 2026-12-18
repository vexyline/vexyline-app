package expo.modules.vexylinecore

/** The JNI shim over the Rust core. `loaded` is false when the libraries were not built into this app. */
object VexylineCoreNative {
  /** Why loading failed (shown in Diagnostics), or null. */
  var loadError: String? = null
    private set

  val loaded: Boolean = try {
    System.loadLibrary("vexyline_core_jni"); true
  } catch (e: Throwable) {
    loadError = e.message ?: e.javaClass.simpleName
    false
  }

  // Strings cross as UTF-8 bytes (see vexyline_core_jni.c: Modified UTF-8).
  private external fun versionBytes(): ByteArray?
  private external fun graphLayoutBytes(input: ByteArray): ByteArray?
  private external fun proseTermsBytes(input: ByteArray): ByteArray?
  private external fun indexSourceBytes(path: ByteArray, source: ByteArray): ByteArray?
  private external fun pdfTextFileBytes(path: ByteArray): ByteArray?
  private external fun chunkTextBytes(input: ByteArray): ByteArray?
  private external fun maskRegionsBytes(input: ByteArray): ByteArray?
  private external fun hashFilesBytes(input: ByteArray): ByteArray?
  private external fun lineDiffBytes(input: ByteArray): ByteArray?
  external fun contract(): Int

  private fun str(b: ByteArray?): String? = b?.toString(Charsets.UTF_8)
  fun version(): String? = str(versionBytes())
  fun graphLayout(input: ByteArray): String? = str(graphLayoutBytes(input))
  fun proseTerms(input: ByteArray): String? = str(proseTermsBytes(input))
  fun indexSource(path: String, source: ByteArray): String? = str(indexSourceBytes(path.toByteArray(Charsets.UTF_8), source))
  fun pdfTextFile(path: String): String? = str(pdfTextFileBytes(path.toByteArray(Charsets.UTF_8)))
  fun chunkText(input: String): String? = str(chunkTextBytes(input.toByteArray(Charsets.UTF_8)))
  fun maskRegions(input: String): String? = str(maskRegionsBytes(input.toByteArray(Charsets.UTF_8)))
  fun hashFiles(input: String): String? = str(hashFilesBytes(input.toByteArray(Charsets.UTF_8)))
  fun lineDiff(input: String): String? = str(lineDiffBytes(input.toByteArray(Charsets.UTF_8)))
}
