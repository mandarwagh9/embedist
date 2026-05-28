# Production-Grade Embedist — Design Spec

**Date:** 2026-05-28
**Scope:** Define what "production grade" means for Embedist v0.37.0 → v0.38.0 and the work required to get there.
**Authored by:** Claude Code (autonomous, per `/goal` directive — no interactive brainstorm).

## Problem

Embedist ships as a single-developer Tauri 2 desktop app. As of v0.37.0 it has:

- **No test suite** (`*.test.*`, `*.spec.*`, `src-tauri/tests` all absent).
- **No CI** (no `.github/workflows/`); every release relies on local `npm run build` + `cargo clippy`.
- **A stale TODO list** — `TODO-fix.md` claims 9 open items, but several have matching fix commits in `git log` (e.g. 3.5 token usage, 3.10 DeepSeek tool calling) suggesting drift.
- **A documented security concern** — `run_shell` (TODO 7.3) executes arbitrary shell commands subject only to a metacharacter denylist; no allowlist, no audit log.
- **Three small UX stubs** — `PlanPhaseIndicator` returns null, the keyboard-shortcuts modal is a stub, the bottom panel has no drag handle.

Without tests and CI, regressions in any of the AI provider integrations or the Rust security surface land silently. Without TODO reconciliation, the project's published quality bar is inaccurate.

## Goals

1. **Truthful TODO list.** Every "open" item is genuinely open against current code.
2. **Closed quick wins.** Every Low/Trivial open item is fixed.
3. **Security-reviewed shell.** `run_shell` is either restricted to a small allowlist of safe operations, or its denylist is upgraded with rationale, audit logging, and tests.
4. **Minimum viable test suite.** Rust `cargo test` runs at least one test for every security-sensitive function (path validation, name validation, shell-arg sanitization). Target: 20+ tests.
5. **CI gate.** Push and PR trigger a Windows GitHub Actions job that runs `tsc && vite build`, `cargo fmt --check`, `cargo clippy -- -D warnings`, `cargo test`. Red CI blocks merge.
6. **Version + changelog.** Bump to v0.38.0 with a single CHANGELOG entry summarizing the production-grade work.

## Non-Goals

- **Cross-platform support.** Embedist is Windows-only by design (NSIS bundle, `winreg` dep, PTY uses ConPTY). CI is Windows-only.
- **E2E UI tests.** Tauri WebView E2E is high-cost and out of scope. UI is verified manually + via TypeScript strict mode.
- **Refactoring large modules.** `ai.rs` and `useAgent.ts` are large but functional. No structural refactor.
- **Adding features.** No new providers, no new editor capabilities, no new boards.

## Scope (concrete work units)

### A. TODO reconciliation
Read each "open" item in `TODO-fix.md` against current source. For each:
- If code already implements it: mark **FIXED**, cite the commit/file:line.
- If still open: keep open, refine the fix description.

### B. Close genuinely-open items
Implement everything Low/Trivial that survives reconciliation. Anticipated, before reconciliation:

| # | Item | Effort | Files |
|---|---|---|---|
| 3.2 | `defaultImplementationMode` toggle UI | Low | `settingsStore.ts`, `AISettings.tsx` |
| 3.4 | `PlanPhaseIndicator` implementation | Low | `PlanPhaseIndicator.tsx` |
| 3.5 | Token usage display | Low | `MessageBubble.tsx`, `aiStore.ts` (verify against current code first — may already be done) |
| 3.8 | Plan phase auto-detection | Medium | `AIChatPanel.tsx` — replace substring matching with explicit markers |
| 5.1 | `SerialConfig` dead code | Trivial | `serial.rs` — wire or delete |
| 6.6 | Bottom panel resize handle | Low | `BottomPanel.tsx` |
| 6.9 | Keyboard shortcuts help modal | Low | New `KeyboardShortcutsModal.tsx` + `MenuBar.tsx` |

### C. `run_shell` security
- Audit `src-tauri/src/commands/filesystem.rs::run_shell` and every call site in `src/lib/agent-tools.ts`.
- Apply defense-in-depth: keep the existing metachar denylist **and** add a command allowlist (`pio`, `git`, `npm`, `cargo`, plus a small set the agent provably needs).
- Log every invocation via `log::info!` so the user can audit what the AI ran.
- Add `#[cfg(test)]` cases for the validator: blocks `;`, `&&`, `|`, `>`, `` ` ``, `$()`, and rejects non-allowlisted commands.

### D. Rust test scaffolding
- Per-module `#[cfg(test)] mod tests` blocks. No new test-only binary.
- Cover at minimum:
  - `filesystem.rs`: `is_path_safe`/equivalent, name validation, shell-arg validation.
  - `serial.rs`: baud-rate parsing, line-ending handling.
  - `platformio.rs`: `parseAnsiColor`-equivalent if any, board parsing from `platformio.ini`.
  - `ai.rs`: provider URL builders, tool-call message-format helpers.
- Run with `cargo test --manifest-path src-tauri/Cargo.toml`.

### E. CI
`.github/workflows/ci.yml`:
```yaml
on: [push, pull_request]
jobs:
  windows:
    runs-on: windows-latest
    steps:
      - checkout
      - setup-node 24
      - setup rust stable
      - npm ci
      - npm run build           # tsc + vite
      - cargo fmt --check (manifest=src-tauri/Cargo.toml)
      - cargo clippy -- -D warnings
      - cargo test
```
No release/publish job — keep tag-based release manual (current process).

### F. Release
- Bump `package.json`, `Cargo.toml`, `tauri.conf.json` to `0.38.0`.
- Single CHANGELOG entry under `## v0.38.0 — Production-grade hardening`.
- Do NOT publish a GitHub release; leave that to the human.

## Architecture impact

Minimal. All changes are additive or scoped to single files. No new modules at the top level. The only new top-level artifact is `.github/workflows/ci.yml`.

The most invasive change is the `run_shell` allowlist — it may reject calls the agent previously made. Mitigation: log the rejection clearly and surface to the user in the agent activity log, not silent failure.

## Verification

After all work is done:
1. `npm run build` exits 0.
2. `cargo clippy --manifest-path src-tauri/Cargo.toml -- -D warnings` exits 0.
3. `cargo test --manifest-path src-tauri/Cargo.toml` exits 0 with >= 20 tests passing.
4. `npm run tauri dev` launches; manually verify: open a folder, open a file in Monaco, see token-usage display, open keyboard-shortcuts modal, drag bottom panel.
5. `TODO-fix.md` "open" count matches what is actually open (likely 0 after this work, or only "ONGOING" items like 8.5).

## Risks

- **`run_shell` allowlist breaks agent flows.** Mitigation: derive the allowlist from existing call sites in `agent-tools.ts`, not from a guess.
- **TODO 3.8 phase-marker change requires AI prompt updates.** Mitigation: keep substring fallback for one release; add explicit markers as the preferred path.
- **CI on `windows-latest` is slow (~10-15 min).** Acceptable for a Windows-only project — cross-platform CI would be the wrong trade-off.

## Out of scope follow-ups (not blocking this milestone)

- E2E tests via Playwright + Tauri driver.
- Code signing for Windows (removes SmartScreen warning).
- Linux/macOS support.
- Telemetry / crash reporting.
