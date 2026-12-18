import Foundation

/// The Rust core was not built into this app: everything reports
/// unavailable and the JS port (src/services/core/codeIndex) is used.
enum CoreBridge {
  static func version() -> String? { nil }
  static func contract() -> Int? { nil }
  static func graphLayout(_ input: String) -> String? { nil }
  static func proseTerms(_ input: String) -> String? { nil }
  static func indexSource(path: String, source: String) -> String? { nil }
  static func pdfTextFile(_ path: String) -> String? { nil }
  static func chunkText(_ input: String) -> String? { nil }
  static func lineDiff(_ input: String) -> String? { nil }
  static func maskRegions(_ input: String) -> String? { nil }
  static func hashFiles(_ input: String) -> String? { nil }
}
