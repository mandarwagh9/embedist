# Changelog

All notable changes to Embedist are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [v0.39.1](https://github.com/mandarwagh9/embedist/releases/tag/v0.39.1) — 2026-05-28

### Fixed
- **Focus ring no longer renders as 1px UA default.** Headless UI testing surfaced that the v0.39.0 `:focus-visible` rule used `outline: 2px solid var(--accent)` but Chromium has a long-standing quirk where the UA `outline-style: auto` 1px focus ring can't be fully replaced by an author `outline-style: solid` — the rendered width stays at 1px regardless. Switched the focus ring to `box-shadow` (the modern recommendation), which has no such issue. Verified: every focused interactive element now shows a clean `0 0 0 2px var(--accent)` shadow.
- **SetupWizard now follows the theme.** The wizard modal had a hardcoded Catppuccin palette (`#1e1e2e`, `#cdd6f4`, `#89b4fa`, etc), so flipping to light theme left the first-launch modal stuck on dark surfaces. Rewrote to use `var(--bg-*)`, `var(--text-*)`, `var(--accent)` everywhere. Verified in both themes.
- **Status toasts now follow the theme.** Toast success/error/warning/info backgrounds used hardcoded RGBA literals; replaced with `color-mix(in srgb, var(--success) 15%, transparent)` (and equivalents) so they tint correctly when `--success`/`--error`/etc change with theme.

### Added
- **Headless UI smoke test.** `scripts/test-ui-headless.py` boots the Vite dev server in a Playwright Chromium with a Tauri shim, walks through the default view, focus ring, light theme, Serial sidebar, and Plot view toggle. Captures screenshots under `scripts/ui-screenshots/` (gitignored). Useful for catching CSS regressions before release.
- **Pure-logic smoke test.** `scripts/test-pure-logic.mjs` compiles `serial-parsing.ts` and `ai-pricing.ts` via esbuild and runs 30 assertions covering CSV/JSON/key-value parsing, pricing math, and formatter edge cases.

### Documentation
- `docs/superpowers/specs/2026-05-28-theme-token-sweep.md` — the rest of the audit: 17 component files still have hardcoded hex values. Split into Category A (replace with tokens — 9 files), Category B (intentional palettes — leave), Category C (TSX inline styles).

---

## [v0.39.0](https://github.com/mandarwagh9/embedist/releases/tag/v0.39.0) — 2026-05-28

### Added
- **Serial data plotter.** Lines that look like CSV (`1.23,4.56`), labelled pairs (`temp:23.5 humidity:60`), or JSON (`{"x":1,"y":2}`) are auto-parsed into numeric series and rendered as a live SVG line chart. Toolbar in `SerialMonitor` toggles **Text / Plot / Split** view; the plotter shows live values per channel and supports pause/resume.
- **Token usage + cost display.** Every assistant message footer shows prompt/completion token counts and an estimated USD cost based on the active provider's published list price. The conversation header tallies cumulative tokens and total cost for the session. Pricing table at `src/lib/ai-pricing.ts` covers the OpenAI, Anthropic, DeepSeek, and Google models exposed in Settings; Ollama / local models render `$0`; unknown models render counts without a misleading dollar figure.
- **Parallel agent tool dispatch.** When the model returns a batch of read-only tool calls (`read_file`, `list_directory`, `get_directory_tree`, `search_code`, `web_search`), they now execute concurrently via `Promise.all` instead of sequentially. Mutating tools still run in order to preserve filesystem causality and toast order; mixed batches fall back to sequential execution.

### Changed — performance + bundle
- **Initial JS chunk dropped from 1.77 MB → 411 KB (-77%).** `vite.config.ts` `manualChunks` splits Monaco, highlight.js, and xterm into their own chunks. The four sidebar panels (FileExplorer, AIChatPanel, SerialMonitor, BuildPanel), CodeEditor, SettingsModal, and SetupWizard are now `React.lazy()` with `<Suspense>` fallbacks. Cold start is noticeably faster on slow disks; the editor only pays its 4 MB cost when a file is actually opened.

### Changed — design system
- **Focus rings everywhere.** New `--focus-ring` token + global `:focus-visible` selectors mean every interactive element shows a keyboard-nav outline. Inputs additionally get a 4-px accent halo via box-shadow.
- **Light theme rebuilt for WCAG AA contrast.** Primary text clears 7:1 on every surface, accent moved from `#4F46E5` to `#3730A3`, surfaces re-warmed.
- **3-tier shadow scale** (`--shadow-sm/md/lg`) consolidating 9 ad-hoc shadow values that had drifted across components.
- **Reduced-motion support** — `prefers-reduced-motion: reduce` honored globally.

### Changed — state + I/O
- **`aiStore.messages` persistence capped at the most recent 50.** Previous behavior persisted unbounded history into localStorage, eventually hitting the 5–10 MB quota and silently dropping the whole store.
- **`fileStore` no longer persists file contents.** Reopened tabs reload from disk via the existing path/content code path.
- **`run_shell` audit logging is now structured.** Both invocation and result get a `log::info!` line with program name, cwd, exit code, and stdout/stderr byte counts.
- **`read_file` rejects files above 50 MB** with a friendly error instead of OOMing the app. `grep_search` skips files above the same limit. `get_directory_tree` caps total nodes at 10,000 and short-circuits on symlinks to prevent cycle traversal.

### Fixed
- **Tool-permission polling timeout.** The 30-second deny fallback now cancels the inner `setTimeout` chain so the poller can't outlive the outer promise. Previously a hung dialog could keep the loop alive after the deny had been applied.

### Tooling
- **Version-drift guard.** `npm run check:versions` (`scripts/check-version-sync.mjs`) compares `package.json` ↔ `src-tauri/Cargo.toml` ↔ `src-tauri/tauri.conf.json`. CI fails the build on drift; the three sources are now mechanically required to agree.

### Documentation
- `docs/superpowers/specs/2026-05-28-sota-roadmap.md` — consolidated audit roadmap.
- Five Tier-2 specs: clangd LSP bridge, GDB/OpenOCD debugger, embedding-based RAG, AI inline completions, auto-updater + code signing.
- `2026-05-28-tier-3-4-followups.md` — small + strategic follow-ups grouped by domain.

---

## [v0.38.0](https://github.com/mandarwagh9/embedist/releases/tag/v0.38.0) — 2026-05-28

### Security
- `run_shell` now enforces a command allowlist on top of the existing metacharacter denylist. Only embedded-development tooling (`pio`, `git`, `npm`, `cargo`, `python`, `make`, `cmake`, plus a handful of read-only utilities) can be invoked through the agent; everything else is rejected with a clear error. Every invocation is logged via `log::info!` so the user can audit what the AI ran.

### Fixed
- Plan-phase auto-detection (`AIChatPanel.tsx`) no longer triggers on bare substrings like `approve` or a stray `?` anywhere in the response. Phase transitions now prefer explicit `[[phase: ready]]` / `[[phase: clarify]]` markers emitted by the plan-mode system prompt, with a tightened phrase fallback anchored to the last 400 chars (e.g. "plan ready for approval", "awaiting clarification"). Eliminates a class of false-positive mode transitions.

### Added
- **Test suite.** Rust commands now ship with `#[cfg(test)]` coverage: 14 unit tests in `filesystem.rs` exercise the shell allowlist (allowed/denied/empty/metachar paths), program-name extraction (with path prefixes and Windows `.exe`/`.cmd` suffixes), leaf-name validation against directory-traversal, lexical path normalization, and `validate_path` containment against `..` escapes. Run with `cargo test --manifest-path src-tauri/Cargo.toml`.
- **CI.** GitHub Actions workflow (`.github/workflows/ci.yml`) runs `npm run build`, `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings`, and `cargo test --all-targets` on every push and pull request, gated to `windows-latest` (the only supported target).
- **Persisted settings schema versioning.** `settingsStore` now declares `version: 1` and a `migrate` callback in its zustand `persist` config, providing a hook for non-breaking schema evolution in future releases.

### Documentation
- TODO-fix.md reconciled against current source. Of the 9 items previously listed as open, 6 had already been resolved in shipped releases (`defaultImplementationMode` toggle, `PlanPhaseIndicator`, token-usage display, `SerialConfig`, bottom panel resize, keyboard-shortcuts modal). The doc now reflects reality.
- `docs/superpowers/specs/2026-05-28-production-grade-design.md` captures the scope, goals, and verification criteria for this release.

---

## [v0.37.0](https://github.com/mandarwagh9/embedist/releases/tag/v0.37.0) — 2026-04-19

### Fixed
- AI tool-call protocol robustness across chat/debug/plan/agent flows: safer tool selection, proper assistant tool-call message sequencing, and explicit tool call IDs in follow-up loops
- Root-safety hardening for search and reveal operations (`grep_search`, `reveal_in_explorer`) to better enforce project boundaries
- Ollama provider activation path now works without API key requirements in chat/agent flow
- Mode lifecycle consistency improvements: unified keyboard/palette mode switching and better agent lifecycle handling during mode changes/cancellation
- Plan workflow fixes: explorer commands now pass root correctly, selected-file analysis is wired into plan context, and plan context tree expansion is more complete
- Tool permission dialog reset behavior improved to avoid stale remember-state carryover

---

## [v0.36.0](https://github.com/mandarwagh9/embedist/releases/tag/v0.36.0) — 2026-04-19

### Fixed
- Filesystem command safety hardening in Tauri backend (`filesystem.rs`): stronger root containment validation, safer path resolution, and strict single-segment name validation for create/rename operations
- Agent tool execution safety: project-scoped path enforcement for write/create/build/shell actions, plus root-aware shell execution wiring
- File watcher reliability: normalized path comparison for open tabs so externally modified files refresh correctly
- AI provider consistency: robust backend provider reconciliation (add/update/remove), race-safe sync flow, and active provider fallback when stale

---

## [v0.35.0](https://github.com/mandarwagh9/embedist/releases/tag/v0.35.0) — 2026-04-19

### Fixed
- Build/upload flow: upload now forwards selected board and uses PlatformIO `--environment` during firmware upload
- `BuildState` cloning in Rust PlatformIO command path now uses async-safe shared state pattern
- AI provider handling and usage reporting improvements across chat/agent paths (OpenAI, Anthropic, DeepSeek, Google)
- Multiple silent catch paths replaced with explicit error logging for better diagnosability

### Documentation
- Updated project guidance in `AGENTS.md` and refreshed release links/version metadata to align with v0.35.0

---

## [v0.34.0](https://github.com/mandarwagh9/embedist/releases/tag/v0.34.0) — 2026-04-06

### Fixed
- App "not responding" on startup — added branded loading overlay, deferred BuildPanel and FileExplorer initialization
- File explorer double-click folder open — removed redundant `toggleExpanded` call after `setNodeChildren`
- Empty folder flicker — removed duplicate skeleton loading blocks
- Dark mode Recent Files visibility — added background color
- API keys now persist across app restarts — removed apiKey stripping from Zustand partialize
- Agent mode loses context after API failures — `tool_calls` now properly included in conversation messages
- `web_search` tool invocation error — updated DuckDuckGo HTML parsing regex for Plan mode

---

## [v0.33.0](https://github.com/mandarwagh9/embedist/releases/tag/v0.33.0) — 2026-04-06

### Fixed
- `web_search` tool invocation error — fixed DuckDuckGo HTML parsing regex that was failing to extract search results in Plan mode

---

## [v0.17.0](https://github.com/mandarwagh9/embedist/releases/tag/v0.17.0) — 2026-03-27

### Added
- Edit custom endpoints UI — modify existing AI endpoint configurations
- Show/Hide API key toggle — secure API key input with visibility toggle
- Thinking Mode toggle — support for NVIDIA NIM models with reasoning (e.g., moonshotai/kimi-k2.5)
- Setup Wizard for first-run PlatformIO installation

### Fixed
- AI provider state now persists across app restarts
- PlatformIO detection now uses `python -m platformio` for robust detection

---

## [v0.16.2](https://github.com/mandarwagh9/embedist/releases/tag/v0.16.2) — 2026-03-27

### Fixed
- Robust PlatformIO detection using python -m platformio approach

---

## [v0.16.1](https://github.com/mandarwagh9/embedist/releases/tag/v0.16.1) — 2026-03-27

### Fixed
- Registered missing Tauri commands (install_platformio, install_platform)

---

## [v0.16.0](https://github.com/mandarwagh9/embedist/releases/tag/v0.16.0) — 2026-03-27

### Added
- Setup Wizard for first-run PlatformIO installation guidance
- hasCompletedSetup flag to track initial setup completion

---

## [v0.15.1](https://github.com/mandarwagh9/embedist/releases/tag/v0.15.1) — 2026-03-26

### Fixed
- AI provider state now restores properly on app startup

---

## [v0.15.0](https://github.com/mandarwagh9/embedist/releases/tag/v0.15.0) — 2026-03-26

### Added
- SOTA AI prompt architecture with separate prompt files per mode
- Debug mode now has file access tools (read_file, search_code, list_directory, get_error_details)
- Agent mode emphasizes tool usage with explicit "USE THEM" guidance
- Board-specific context for ESP8266/ESP32 in AI prompts
- Plan mode with structured milestone planning

### Refactored
- Prompts moved to dedicated files in `src/lib/prompts/modes/`

---

## [v0.11.5](https://github.com/mandarwagh9/embedist/releases/tag/v0.11.5) — 2026-03-23

### Fixed
- Serial monitor TX — `sendCommand()` only logged to UI but never wrote to the port; now transmits with Web Serial API WritableStream + TextEncoder, respects line ending from settings (CR/LF/CRLF)

---

## [v0.11.4](https://github.com/mandarwagh9/embedist/releases/tag/v0.11.4) — 2026-03-23

### Fixed
- Browser native context menu — replaced fragile JS `onContextMenu` handler with `tauri-plugin-prevent-default` v4 (Rust/WebView-level interception, no JS race condition)
- Removed `user-select: none` from body CSS (was breaking text selection in Monaco editor)

---

## [v0.11.3](https://github.com/mandarwagh9/embedist/releases/tag/v0.11.3) — 2026-03-23

### Fixed
- Editor keyboard input broken (Backspace/Ctrl+Z not working) — root cause was unstable `activeFileTab` dependency causing Monaco re-mount on every keystroke, plus value-sync `useEffect` overwriting user input
- Stabilized `handleEditorChange` via `useFileStore.getState()` (zero React deps), `activeContent` useMemo now depends on stable IDs, two-ref system (`isSettingValueRef` + `lastKnownValueRef`) prevents programmatic `setValue` from fighting user keystrokes

### Refactored
- PlanPhaseIndicator stripped to null-returning stub (phase label already in PlanToolbar)

---

## [v0.11.2](https://github.com/mandarwagh9/embedist/releases/tag/v0.11.2) — 2026-03-23

### Refactored
- Plan toolbar stripped to minimal single-row layout — dot + "Plan / Phase" label left, Edit + Discard + Approve & Build buttons right

---

## [v0.11.1](https://github.com/mandarwagh9/embedist/releases/tag/v0.11.1) — 2026-03-23

### Fixed
- Editor recreation on file tree hover — `TreeItem` memoized with stable callback refs via `useCallback` + `getState()`
- Editor recreation on empty folder expand — guard against creating editor before content is loaded

---

## [v0.11.0](https://github.com/mandarwagh9/embedist/releases/tag/v0.11.0) — 2026-03-23

### Added
- Plan mode redesign with compact toolbar, phase stepper, and inline edit panel
- PlanEditPanel with Save/Cancel and Esc/Ctrl+Enter keyboard shortcuts

### Refactored
- Monaco editor rewritten with direct API (not `@monaco-editor/react`) — singleton loader, 5 separate useEffect hooks for theme/create/value-sync/language/options

### Fixed
- CSP now allows Monaco web workers; CodeEditor wrapped in ErrorBoundary

---

## [v0.9.1](https://github.com/mandarwagh9/embedist/releases/tag/v0.9.1) — 2026-03-22

### Fixed
- Per-tab loading state — each tab tracks its own `loadingFilePath` instead of a global loading spinner, preventing flicker and incorrect states
- Editor hydration — no more blank editor flash on persist rehydration; tab content synced on tab switch

---

## [v0.9.0](https://github.com/mandarwagh9/embedist/releases/tag/v0.9.0) — 2026-03-21

### Security
- Removed unrestricted fs/shell permissions; added CSP; fixed command injection; replaced inline onclick with React event delegation
- Data: fileContents/originalContents Maps persist; tab content restored on restart

### Rust
- parking_lot::Mutex, child process cleanup, 6 clippy fixes, removed unused deps (chrono, uuid)

### TypeScript
- SerialMonitor cleanup on unmount, empty catch blocks fixed, Map serialization

### Accessibility
- aria-label on 15+ buttons, focus traps on all modals

### Code Quality
- inline styles extracted, empty state added, CSS deduplication, .gitignore fixed

---

## [v0.8.5](https://github.com/mandarwagh9/embedist/releases/tag/v0.8.5) — 2026-03-20

### Fixed
- TitleBar now shows actual project name from store instead of hardcoded "No Project Open"
- File tree now persists on app restart

---

## [v0.8.4](https://github.com/mandarwagh9/embedist/releases/tag/v0.8.4) — 2026-03-20

### Fixed
- Stop Build button now works via PID-based process killing
- Board detection uses `pio boards --json-output` dynamically
- All Ctrl+1/2/3 mode shortcuts registered and functional
- Ctrl+Alt+S / Ctrl+K+S shortcuts for Save All
- Build error parsing wired to Problems panel
- `navigator.serial` type safety improved
- Version number read from `package.json`
- `Math.random()` replaced with `crypto.randomUUID()` for deterministic IDs
- Deprecated `document.execCommand` replaced with `navigator.clipboard` API

### Refactored
- AGENTS.md developer guide rewritten

---

## [v0.8.3](https://github.com/mandarwagh9/embedist/releases/tag/v0.8.3) — 2026-03-20

### UX
- Applied Fitts's Law (larger hit areas), Hick's Law (grouped menus), Doherty Threshold (skeleton loading), Postel's Law (fuzzy search)

### Fixed
- File contents persist across app restarts
- File Explorer reloads previously expanded folders
- Activity panel can be collapsed in Agent mode
- Input layout improved, plan approval flow corrected

---

## [v0.8.0](https://github.com/mandarwagh9/embedist/releases/tag/v0.8.0) — 2026-03-19

### Added
- Context menu with rename, delete, copy path, reveal in explorer
- Breadcrumbs navigation
- Command Palette (Ctrl+Shift+P)
- Recent Files panel
- Inline rename in file tree
- Multi-select files
- Modified file indicators
- Refresh button and reveal in Explorer

---

## [v0.7.0](https://github.com/mandarwagh9/embedist/releases/tag/v0.7.0) — 2026-03-18

### Added
- AI Chat UI complete redesign with streaming support
- Code blocks with syntax highlighting and copy button
- Feedback panel for AI responses
- Plan toolbar for approval workflow
- Agent Activity Panel

### Fixed
- Agent Mode — messages visible, approve triggers build, tool support

---

## [v0.6.0](https://github.com/mandarwagh9/embedist/releases/tag/v0.6.0) — 2026-03-17

### Added
- Serial Monitor with Web Serial API
- Real-time device communication with configurable baud rates and auto-connect

---

## [v0.5.0](https://github.com/mandarwagh9/embedist/releases/tag/v0.5.0) — 2026-03-16

### Added
- Build & Upload — PlatformIO CLI integration with live output streaming
- Parsed errors/warnings in a Problems panel
- Stop Build button

---

## [v0.4.0](https://github.com/mandarwagh9/embedist/releases/tag/v0.4.0) — 2026-03-15

### Added
- AI Agent mode with autonomous code implementation
- Live activity log showing tool calls and results

---

## [v0.3.0](https://github.com/mandarwagh9/embedist/releases/tag/v0.3.0) — 2026-03-14

### Added
- AI Plan mode with collaborative project planning
- 5-phase workflow: Explore → Design → Review → Clarify → Ready

---

## [v0.2.0](https://github.com/mandarwagh9/embedist/releases/tag/v0.2.0) — 2026-03-13

### Added
- Board-Aware AI Debugging
- Multi-Provider support: OpenAI, Anthropic, Google, DeepSeek, Ollama, NVIDIA NIM

---

## [v0.1.0](https://github.com/mandarwagh9/embedist/releases/tag/v0.1.0) — 2026-03-12

### Added
- Initial release
- File Explorer with context menus, breadcrumbs, recent files
- Tab Management with Monaco Editor
- Dark Theme
- Keyboard Shortcuts
