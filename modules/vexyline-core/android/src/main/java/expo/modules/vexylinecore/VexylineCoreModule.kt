package expo.modules.vexylinecore

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Code indexing off the JS thread. Without the Rust libraries every
 * function answers null, and the app uses the JS port of the indexer.
 */
class VexylineCoreModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("VexylineCore")

    Function("version") { if (VexylineCoreNative.loaded) VexylineCoreNative.version() else null }
    Function("loadError") { VexylineCoreNative.loadError }

    Function("contract") { if (VexylineCoreNative.loaded) VexylineCoreNative.contract() else null }

    // AsyncFunction runs on the module's background queue, not the JS thread.
    AsyncFunction("graphLayout") { input: String ->
      if (!VexylineCoreNative.loaded) null else VexylineCoreNative.graphLayout(input.toByteArray(Charsets.UTF_8))
    }

    AsyncFunction("proseTerms") { input: String ->
      if (!VexylineCoreNative.loaded) null else VexylineCoreNative.proseTerms(input.toByteArray(Charsets.UTF_8))
    }

    // A PDF FILE path (file:// stripped by the caller): its text, read and parsed natively.
    AsyncFunction("pdfTextFile") { path: String ->
      if (!VexylineCoreNative.loaded) null else VexylineCoreNative.pdfTextFile(path)
    }

    AsyncFunction("lineDiff") { input: String ->
      if (!VexylineCoreNative.loaded) null else VexylineCoreNative.lineDiff(input)
    }
    AsyncFunction("chunkText") { input: String ->
      if (!VexylineCoreNative.loaded) null else VexylineCoreNative.chunkText(input)
    }

    AsyncFunction("maskRegions") { input: String ->
      if (!VexylineCoreNative.loaded) null else VexylineCoreNative.maskRegions(input)
    }

    AsyncFunction("hashFiles") { input: String ->
      if (!VexylineCoreNative.loaded) null else VexylineCoreNative.hashFiles(input)
    }

    AsyncFunction("indexSource") { path: String, source: String ->
      if (!VexylineCoreNative.loaded) null
      else VexylineCoreNative.indexSource(path, source.toByteArray(Charsets.UTF_8))
    }
  }
}
