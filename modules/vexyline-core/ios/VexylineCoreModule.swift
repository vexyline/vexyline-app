import ExpoModulesCore

/// Code indexing off the JS thread. `CoreBridge` is the linked Rust core when
/// VexylineCore.xcframework was built (npm run rust:ios), otherwise a stub
/// that reports itself unavailable — the app then uses its JS port.
public class VexylineCoreModule: Module {
  public func definition() -> ModuleDefinition {
    Name("VexylineCore")

    Function("version") { () -> String? in CoreBridge.version() }
    Function("contract") { () -> Int? in CoreBridge.contract() }

    // AsyncFunction runs on the module's queue, never on the JS thread.
    AsyncFunction("graphLayout") { (input: String) -> String? in CoreBridge.graphLayout(input) }

    AsyncFunction("proseTerms") { (input: String) -> String? in CoreBridge.proseTerms(input) }

    AsyncFunction("pdfTextFile") { (path: String) -> String? in CoreBridge.pdfTextFile(path) }
    AsyncFunction("chunkText") { (input: String) -> String? in CoreBridge.chunkText(input) }
    AsyncFunction("lineDiff") { (input: String) -> String? in CoreBridge.lineDiff(input) }
    AsyncFunction("maskRegions") { (input: String) -> String? in CoreBridge.maskRegions(input) }
    AsyncFunction("hashFiles") { (input: String) -> String? in CoreBridge.hashFiles(input) }

    AsyncFunction("indexSource") { (path: String, source: String) -> String? in
      CoreBridge.indexSource(path: path, source: source)
    }
  }
}
