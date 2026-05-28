# Embedist SOTA Roadmap

**Date:** 2026-05-28
**Baseline:** v0.38.0 (production-grade hardening shipped).
**Goal:** Beat VS Code + Cursor + Arduino IDE 2 + Wokwi for the embedded-development niche.

## Method

Six parallel domain audits — UI/UX, frontend code quality, Rust backend, AI integration, embedded-specific features, build/architecture — were dispatched against the current tree. This document consolidates ~80 findings into a single execution plan ranked by impact × effort.

## Tier 1 — Quick wins (ship in this release)

These are small-to-medium changes with outsized impact. Implementable inside one session.

| # | Domain | Item | File anchor | Why |
|---|--------|------|-------------|-----|
| 1 | Bundle | Split Monaco + tree-shake highlight.js; lazy-load 4 panels | `vite.config.ts`, `App.tsx` | Cuts initial JS from ~1.77MB to ~600KB; faster cold start |
| 2 | Security | Upgrade monaco-editor to patch 8 transitive DOMPurify XSS CVEs | `package.json` | XSS bypass in AI markdown render is real risk |
| 3 | UI | `:focus-visible` ring system + light-theme contrast + 3-tier shadow scale + hover-depth | `src/styles/global.css` + sweep | WCAG AA + keyboard-nav baseline |
| 4 | React | `key={i}` → `key={node.path}`, App.tsx useEffect deps, permission polling timeout | FileExplorer.tsx:367, App.tsx:328, agent-tools.ts:314 | Real bugs, not lints |
| 5 | State | Cap `aiStore.messages` persistence to last 50; stop persisting `fileStore.fileContents` | `aiStore.ts:partialize`, `fileStore.ts:partialize` | localStorage was unbounded |
| 6 | Release | `scripts/check-version-sync.mjs` — fail CI when 3 version sites drift | new file | Removes a known foot-gun called out in CLAUDE.md |
| 7 | Rust | `MAX_FILE_SIZE` on `read_file`/`grep_search`; tighten path-traversal in `resolve_path_for_validation` | filesystem.rs | DoS + TOCTOU windows |
| 8 | AI UX | Surface token usage + cumulative cost per conversation in MessageBubble | MessageBubble.tsx, aiStore.ts | User flying blind on $$ |
| 9 | AI | Parallel tool dispatch for read-only tools in agent loop | useAgent.ts | Cursor/Claude Code already do this |
| 10 | Embedded | Serial data plotter — auto-parse CSV/JSON shaped lines, real-time chart | SerialMonitor.tsx | Killer feature; only Wokwi has it |
| 11 | UI | Split-pane editor (two columns) | App.tsx | Table-stakes for IDEs |

## Tier 2 — Larger features (separate branches)

Each gets its own design doc + branch:

- **AI inline completions** (Copilot/Cursor-style ghost text) — Monaco `registerInlineCompletionsProvider` + provider-specific calls
- **Diff preview before file writes** — Cursor's accept/reject pattern
- **Embedding-based RAG** — Ollama embeddings or OpenAI `/v1/embeddings` instead of TF-IDF
- **AI commit-message generator** — `git diff` → conversation → suggested message
- **GDB / OpenOCD debugger** — break/step/watch/frame via Tauri sidecar
- **OTA upload** — Arduino OTA + ESP-IDF OTA support
- **SPIFFS / LittleFS filesystem explorer** — read+write ESP partition contents
- **Project templates browser** — scaffold "ESP32 HTTP server", "Arduino Blink", etc.
- **Library install/update UI** — `pio lib search/install/update`
- **clangd LSP bridge** — real-time semantic diagnostics, go-to-def, hover
- **Tauri updater plugin** — auto-update from a release manifest
- **Code-signing** — eliminate Windows SmartScreen warning

## Tier 3 — Polish and depth

- Memory analyzer: parse `.elf` to show flash/RAM breakdown after build
- Multiple terminal tabs + find/regex search in terminal output
- Custom-environment selector for projects with multiple `[env:…]` in `platformio.ini`
- Inline build diagnostics in Monaco gutter (parsed from `BuildPanel` problems list)
- Git gutter + minimap
- Command-palette fuzzy-match highlighting
- Drag-to-reorder tabs
- Tab preview on hover
- Compile-commands.json export for external clangd

## Tier 4 — Strategic

- **Cross-platform port** (macOS + Linux): abstract `SerialPort`, `Pty`, package format
- **React 19 upgrade** (low-risk, end of 2026)
- **Telemetry + crash reporting** (opt-in)
- **Wokwi-style live circuit simulation** (probably too ambitious for v1)

## Out of scope (deliberately)

- Plugin/extension API
- Marketplace
- Cloud sync of settings
- Multi-window
- Mobile companion app

## Execution order

This branch (`feat/v0.39.0-sota-push`) lands **all of Tier 1** and the first two Tier 2 items where they have natural synergy (token display already needs aiStore changes; the parallel-tool dispatch is a single-file change). Everything else gets a spec under `docs/superpowers/specs/` and a Tier-2/3/4 GitHub issue.

The verification gate stays the same: `npm run build`, `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings`, `cargo test --all-targets`. CI runs all four on every push.
