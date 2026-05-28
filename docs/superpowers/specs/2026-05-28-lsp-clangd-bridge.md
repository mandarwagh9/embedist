# Spec: clangd LSP Bridge

**Status:** proposed
**Owners:** TBD
**Tier:** 2

## Why

Embedist's editor is Monaco with extension-based language modes but no semantic understanding. Competing IDEs (VS Code + PlatformIO, CLion) ship real-time diagnostics, go-to-definition, hover docs, and refactor-rename via `clangd` over the Language Server Protocol. Without it, AI-assisted writes can land syntactically-broken C++ that nobody flags until `pio run` fails.

## Goal

Stream `clangd` diagnostics (errors, warnings, includes-not-found) inline in Monaco for every `.cpp`/`.c`/`.h`/`.ino` tab in the active project. Stretch: hover docs and go-to-definition.

## Design

- **Process:** spawn `clangd` as a Tauri sidecar managed by `src-tauri/src/commands/lsp.rs` (new). Lifetime tied to `useFileStore.rootPath`.
- **Compilation database:** generate `compile_commands.json` from `pio run -t compiledb` on project open or rebuild. Cache invalidated on `platformio.ini` change.
- **Transport:** newline-delimited JSON over stdin/stdout, framed per LSP spec (Content-Length headers).
- **Frontend:** new `src/hooks/useLsp.ts` owns the JSON-RPC dispatcher. `monaco.languages.registerHoverProvider` + `monaco.editor.setModelMarkers` for diagnostics. Reuse Monaco's markers gutter — no new UI surface.
- **Boundary contract:** sidecar emits one event `lsp-diagnostic` per file per change; frontend debounces 300 ms before pushing to Monaco.

## Out of scope (v1)

- Refactor-rename
- Code actions / quick fixes
- Multi-root workspaces

## Risks

- `clangd` is heavy (≈200 MB RSS on warm projects). Toggle in Settings → Editor → "Enable semantic analysis (experimental)".
- `compile_commands.json` generation requires a successful `pio run` first; for empty projects, fall back to a minimal compdb derived from `platformio.ini`.
- Windows path quoting; clangd is sensitive to `\\` vs `/`.

## Verification

Open `examples/blink/src/main.cpp`, save it with a deliberate typo (`Serial.beginx(115200)`). Within 1 s, Monaco shows a red squiggle and the Problems panel lists the diagnostic with the same file:line as the build output. Hover the typo → tooltip with the clangd message.
