# Spec: Embedding-Based RAG

**Status:** proposed
**Owners:** TBD
**Tier:** 2

## Why

`src/lib/rag.ts` does TF-IDF keyword scoring over project files. It's fast and works for "find lines containing X" — but it misses semantic queries like "where does WiFi initialize" or "the function that publishes MQTT", which is exactly the question pattern an LLM agent should be cheap at. Cursor, Continue.dev, and Aider all use embedding-based retrieval; Embedist's TF-IDF is a noticeable regression in real use.

## Goal

Replace TF-IDF with embedding-based file-chunk retrieval, keeping the bundled cost low (no large local models) by reusing the user's already-configured AI provider for embeddings.

## Design

- **Chunk strategy:** split each project file by symbol boundary (Tree-sitter or, for v1, regex on `^\w.*\{$` for C/C++). Cap each chunk at 1024 tokens. Skip generated dirs (`.pio`, `target`, `node_modules`).
- **Provider routing:**
  - OpenAI users: `POST /v1/embeddings` with `text-embedding-3-small` (1536-dim, $0.02/Mtok).
  - Ollama users: `POST /api/embeddings` with `nomic-embed-text`.
  - Anthropic users: no native embeddings API — fall back to Voyage via `voyage-3` or default to keyword TF-IDF.
- **Storage:** `~/.embedist/index/{project-id}.bin` — flat float32 array + companion JSON manifest (file path, chunk start/end line, content hash). Invalidate per-file on `useFileWatcher` change events.
- **Retrieval:** dot-product similarity against the query embedding, top-k=8. Add a hybrid score `0.7 * cosine + 0.3 * tfidf(query, chunk)` to keep the keyword signal where embeddings drift.
- **API:** keep `rag.ts::queryContext()` signature stable; the implementation swaps under the hood.

## Phasing

1. **v1:** Re-index on project open + on file save. Synchronous in a Web Worker so UI stays responsive.
2. **v2:** Incremental index — only re-embed changed chunks.
3. **v3:** Cross-project search (mono-repo / multi-project users).

## Risks

- Embedding API calls cost money. Default OFF; settings toggle "Use semantic search (uses embedding API)".
- Index size: ~200 KB per 1k LOC file at 1536-dim. A 100k-LOC project is ~20 MB on disk — fine.
- Cold start: first index on a large project takes minutes. Show progress in StatusBar.

## Verification

Open the ESP-IDF Wi-Fi example. Ask the agent: "where is the connect callback registered?" Without semantic search it returns files containing the substring "connect" — many irrelevant. With semantic search it returns `wifi_connect_handler.c:42` as the top hit.
