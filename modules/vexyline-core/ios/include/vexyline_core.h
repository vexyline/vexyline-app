// C ABI of rust/vexyline-core (src/lib.rs). Strings returned by the core are
// owned by the caller and released with vexyline_core_free_string.
#pragma once
#include <stddef.h>
#include <stdint.h>

char *vexyline_core_version(void);
uint32_t vexyline_core_contract(void);
char *vexyline_core_index_source(const char *path, const uint8_t *source, size_t source_len);
char *vexyline_core_graph_layout(const uint8_t *input, size_t len);
char *vexyline_core_prose_terms(const uint8_t *input, size_t len);
char *vexyline_core_pdf_text_file(const char *path);
char *vexyline_core_chunk_text(const uint8_t *input, size_t len);
char *vexyline_core_line_diff(const uint8_t *input, size_t len);
char *vexyline_core_mask_regions(const uint8_t *input, size_t len);
char *vexyline_core_hash_files(const uint8_t *input, size_t len);
void vexyline_core_free_string(char *ptr);
