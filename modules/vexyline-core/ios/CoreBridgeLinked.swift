import Foundation
import VexylineCoreFFI

/// Calls the Rust core through its C ABI. Only compiled when the
/// xcframework exists (see VexylineCore.podspec).
enum CoreBridge {
  static func version() -> String? {
    guard let ptr = vexyline_core_version() else { return nil }
    defer { vexyline_core_free_string(ptr) }
    return String(cString: ptr)
  }

  static func contract() -> Int? { Int(vexyline_core_contract()) }

  static func graphLayout(_ input: String) -> String? {
    let bytes = Array(input.utf8)
    let out = bytes.withUnsafeBufferPointer { buf in vexyline_core_graph_layout(buf.baseAddress, buf.count) }
    guard let ptr = out else { return nil }
    defer { vexyline_core_free_string(ptr) }
    return String(cString: ptr)
  }

  static func proseTerms(_ input: String) -> String? {
    let bytes = Array(input.utf8)
    let out = bytes.withUnsafeBufferPointer { buf in vexyline_core_prose_terms(buf.baseAddress, buf.count) }
    guard let ptr = out else { return nil }
    defer { vexyline_core_free_string(ptr) }
    return String(cString: ptr)
  }

  /// Text in, text out — the batched helpers share one shape.
  private static func textCall(_ input: String, _ fn: (UnsafePointer<UInt8>?, Int) -> UnsafeMutablePointer<CChar>?) -> String? {
    let bytes = Array(input.utf8)
    let out = bytes.withUnsafeBufferPointer { buf in fn(buf.baseAddress, buf.count) }
    guard let ptr = out else { return nil }
    defer { vexyline_core_free_string(ptr) }
    return String(cString: ptr)
  }

  static func chunkText(_ input: String) -> String? { textCall(input) { vexyline_core_chunk_text($0, $1) } }
  static func lineDiff(_ input: String) -> String? { textCall(input) { vexyline_core_line_diff($0, $1) } }
  static func maskRegions(_ input: String) -> String? { textCall(input) { vexyline_core_mask_regions($0, $1) } }
  static func hashFiles(_ input: String) -> String? { textCall(input) { vexyline_core_hash_files($0, $1) } }

  static func pdfTextFile(_ path: String) -> String? {
    let out: UnsafeMutablePointer<CChar>? = path.withCString { p in vexyline_core_pdf_text_file(p) }
    guard let ptr = out else { return nil }
    defer { vexyline_core_free_string(ptr) }
    return String(cString: ptr)
  }

  static func indexSource(path: String, source: String) -> String? {
    let bytes = Array(source.utf8)
    let out: UnsafeMutablePointer<CChar>? = path.withCString { p in
      bytes.withUnsafeBufferPointer { buf in vexyline_core_index_source(p, buf.baseAddress, buf.count) }
    }
    guard let ptr = out else { return nil }
    defer { vexyline_core_free_string(ptr) }
    return String(cString: ptr)
  }
}
