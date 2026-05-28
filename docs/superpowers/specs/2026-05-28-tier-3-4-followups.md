# Tier 3 + 4 follow-ups

Small / strategic items from the v0.39.0 SOTA audit that didn't make this cut. Each is one PR's worth of work. Grouped by domain so they can be batched.

## Editor & UI

- **Split-pane editor.** Two-column editor with independent active tabs; drag handle between them. App.tsx is the natural seam; reuse `activeTabId` per pane.
- **Inline build diagnostics in Monaco gutter.** Parse `BuildPanel.problems` → `monaco.editor.setModelMarkers`. The errors panel jumps to the source; the gutter is just the inverse hop.
- **Minimap toggle in Settings → Editor.** Already supported by Monaco; just expose the toggle.
- **Git gutter.** `simple-git` or shelling to `git diff --unified=0` for the active file; render `+/-/~` indicators in a Monaco glyph margin.
- **Tab preview on hover.** Show first ~30 lines of the file in a tooltip-style popover.
- **Drag to reorder tabs.** Standard HTML5 DnD on TabBar.

## Frontend code quality

- **Virtualize the file tree.** Use `@tanstack/react-virtual`. Trigger when openTabs length > 200 or tree depth > 4.
- **Virtualize the message list.** Same library; trigger when messages.length > 100.
- **Web Worker for RAG indexing.** Move tokenization + TF-IDF out of the main thread.
- **Split `FileExplorer.tsx` (>1000 LOC).** Extract `TreeRenderer`, `ContextMenuHandler`, `DragHandler` subcomponents.
- **Debounce filesystem search.** 300 ms before `grep_search` fires.
- **`noUncheckedIndexedAccess: true`** in `tsconfig.json` once the surface is clean enough to make this affordable.

## Rust backend

- **Replace `parking_lot::Mutex` with `tokio::sync::Mutex`** inside the `pty.rs` async paths so the lock doesn't span an `.await`.
- **`tokio::sync::CancellationToken`** for `grep_search` and `start_watch`; pair with a `cancel_grep` command.
- **Eliminate `.unwrap()`/`.expect()` in `ai.rs:764,769,805`** and `platformio.rs:273-274`.
- **Real regex** in `grep_search` — current substring match is misnamed.
- **Validate baud rate** against the known set (`{300, 1200, …, 921600}`); validate port name against `^COM\d+$` or `^/dev/(cu|tty).*$`.

## AI / agent

- **Diff preview before file writes.** Show old/new in a Monaco diff editor; require accept before committing the change.
- **AI commit-message generator.** `git diff` → conversation → suggested message; bind to a new command palette entry.
- **`web_search` regex hardening** in `ai.rs:764–805` (currently fragile).
- **Sliding-window context truncation** when conversation tokens exceed 80% of the model's max-context.
- **Provider error messages** — surface 429 retry-after, 500 with body, 401 with "check API key in Settings".
- **Add OpenRouter, Mistral, xAI Grok, Groq Cloud providers.** All speak OpenAI-compatible APIs; mostly a config + URL change.

## Embedded-specific

- **Memory analyzer.** Parse `.elf` (`xtensa-esp-elf-size --format=berkeley`) → bar chart of flash vs RAM use.
- **Multiple terminal tabs + find.** `TerminalPanel` becomes a tab strip; xterm has built-in search via `xterm-addon-search`.
- **`pio clean` / `pio test` / custom-env selector** in BuildPanel toolbar.
- **Board pin reference panel.** Static JSON per board under `src/lib/board-pinouts/` rendered when a board is detected.
- **SPIFFS / LittleFS explorer.** Wrap `esptool.py read_flash` + `mkspiffs`/`mklittlefs`.
- **OTA upload UI.** `pio run -t upload --upload-port <IP>` with discovery via mDNS.
- **Project templates browser.** Local templates first (Blink, HTTP server, MQTT publish, deep-sleep); later, fetch from a registry.
- **Library install/update UI.** Wraps `pio lib search/install/update/remove`.
- **Setup wizard: Python + USB drivers + first-project template** steps.

## Architecture

- **`tauri-plugin-updater`** + minisigned release manifests. See `2026-05-28-updater-and-signing.md`.
- **EV code signing.** Same spec.
- **Platform abstraction layer.** Trait-based `SerialPort` + `Pty` so macOS/Linux ports are additive, not invasive.
- **React 19 upgrade.** Low-risk; do once the ecosystem catches up around Q3 2026.
- **Opt-in telemetry + crash reporting.** Sentry, gated behind a Settings toggle that defaults off.
- **Pre-commit hook** wiring `npm run check:versions`, `tsc --noEmit`, and `cargo clippy --no-deps` (faster than full clippy) — local fast path that mirrors CI.

## Ambitious / strategic

- **Cross-platform port (macOS + Linux).** Requires the platform abstraction layer first.
- **clangd LSP bridge.** Own spec: `2026-05-28-lsp-clangd-bridge.md`.
- **GDB / OpenOCD debugger.** Own spec: `2026-05-28-gdb-debugger.md`.
- **Embedding-based RAG.** Own spec: `2026-05-28-embedding-rag.md`.
- **AI inline completions.** Own spec: `2026-05-28-inline-completions.md`.
- **Wokwi-style live circuit simulation.** Almost certainly its own product. Defer.
