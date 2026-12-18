//! The JS port (src/services/core/codeIndex) is checked against the same
//! files by tests/node/codeIndex.test.mjs. A change here that alters output
//! must regenerate the fixtures: `npm run rust:fixtures`.
use std::path::PathBuf;

#[test]
fn fixtures_match_expected_index() {
    let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../tests/fixtures/code-index");
    let mut checked = 0;
    for entry in std::fs::read_dir(&dir).expect("fixtures dir") {
        let path = entry.unwrap().path();
        let name = path.file_name().unwrap().to_string_lossy().into_owned();
        if name.ends_with(".json") { continue; }
        let expected = std::fs::read_to_string(dir.join(format!("{name}.json"))).expect("expected json");
        let source = std::fs::read_to_string(&path).unwrap();
        let rel = format!("tests/fixtures/code-index/{name}");
        assert_eq!(vexyline_core::index_json(&rel, &source), expected.trim_end(), "{name} changed: run npm run rust:fixtures if intended");
        checked += 1;
    }
    assert!(checked >= 4, "fixtures present");
}

/// The JS port (src/features/notebook/graphLayout.js) is checked against the
/// same expected output by tests/node/maps.test.mjs: positions are bit-identical.
#[test]
fn graph_layout_matches_fixture() {
    let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../tests/fixtures");
    let input = std::fs::read_to_string(dir.join("graph-layout.txt")).unwrap();
    let expected = std::fs::read_to_string(dir.join("graph-layout.out")).unwrap();
    assert_eq!(vexyline_core::graph::layout_text(&input), expected);
}

/// Notebook term extraction (terms.rs) against the expected output; the JS
/// original (src/services/map/terms.js) is checked against the same file.
#[test]
fn prose_terms_match_fixture() {
    let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../tests/fixtures");
    let input = std::fs::read_to_string(dir.join("terms.txt")).unwrap();
    let expected = std::fs::read_to_string(dir.join("terms.out")).unwrap();
    assert_eq!(vexyline_core::terms::prose_terms_text(&input), expected);
}

/// PDF text (pdf.rs) against the JS port's output for the same real files
/// (tests/node/documents.test.mjs checks pdf.js against these too).
#[test]
fn pdf_text_matches_fixtures() {
    let root = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../..");
    let mut checked = 0;
    for entry in std::fs::read_dir(root.join("tests/fixtures/pdf")).unwrap() {
        let out = entry.unwrap().path();
        let name = out.file_stem().unwrap().to_string_lossy().into_owned();
        let pdf = root.join(format!("tests/node/fixtures/{name}.pdf"));
        let expected = std::fs::read_to_string(&out).unwrap();
        assert_eq!(vexyline_core::pdf::extract_file(pdf.to_str().unwrap()), expected, "{name}");
        checked += 1;
    }
    assert!(checked >= 6);
}

/// Passages (chunk.rs) and mask regions (mask.rs) against the JS ports' output.
#[test]
fn chunks_and_masks_match_fixtures() {
    let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../tests/fixtures");
    for name in ["chunk", "chunk-small"] {
        let input = std::fs::read_to_string(dir.join(format!("{name}.txt"))).unwrap();
        let expected = std::fs::read_to_string(dir.join(format!("{name}.out"))).unwrap();
        assert_eq!(vexyline_core::chunk::chunk_text_protocol(&input), expected, "{name}");
    }
    let input = std::fs::read_to_string(dir.join("mask.txt")).unwrap();
    let expected = std::fs::read_to_string(dir.join("mask.out")).unwrap();
    assert_eq!(vexyline_core::mask::mask_regions_protocol(&input), expected);
}

/// Sync fingerprints (hash.rs): SHA-256 of each file's base64, like sync.js.
#[test]
fn file_fingerprints_match_fixture() {
    let root = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../..");
    let input = std::fs::read_to_string(root.join("tests/fixtures/hash.txt")).unwrap();
    let input = input.replacen("tests/node/fixtures", root.join("tests/node/fixtures").to_str().unwrap(), 1);
    let expected = std::fs::read_to_string(root.join("tests/fixtures/hash.out")).unwrap();
    assert_eq!(vexyline_core::hash::hash_files_protocol(&input), expected);
}
