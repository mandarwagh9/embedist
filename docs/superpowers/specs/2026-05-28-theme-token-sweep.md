# Spec: Theme Token Sweep

**Status:** proposed
**Owners:** TBD
**Tier:** 3
**Sibling:** the v0.39.0 design-system commit landed the token *system* (focus ring, light theme, shadows). This spec is about the *consumers* still bypassing it.

## Why

A headless UI test against `localhost:1420` after the v0.39.0 token rebuild revealed that flipping `data-theme="light"` only restyled the outer chrome (titlebar, sidebar, statusbar, body). The SetupWizard modal stayed dark because it was hardcoded to a Catppuccin palette. After fixing SetupWizard.css and Toast.css inline as part of the post-v0.39.0 hotfix, the audit shows **17 more files** with hex literals that should be tokens but aren't.

## Scope

`grep -rn -E "#[0-9a-fA-F]{3,6}\b" src/components/` finds 147 hits across 19 files. Fixed in this session: SetupWizard.css, Toast.css. The remaining 17 break into three categories.

### Category A — bug, fix to tokens

These use a hardcoded color where a status token exists. Pure mechanical replace.

| File | Hits | Replace with |
|---|---|---|
| `AgentActivityPanel.css:70` | error red `#e74c3c` | `var(--error)` |
| `AgentToolbar.css:69` | error red `#e74c3c` | `var(--error)` |
| `FeedbackPanel.css:35` | success green `#22c55e` | `var(--success)` |
| `FeedbackPanel.css:41,81` | error red `#ef4444` | `var(--error)` |
| `ContextMenu.css` | check on file | `var(--bg-surface)` etc |
| `FileExplorer.css` | check on file | mix of bg + status |
| `CodeEditor.css` (wrapper) | check on file | `var(--bg-primary)` |
| `TerminalPanel.css` | check on file | `var(--bg-primary)` |
| `ModeToggle.css:51` | agent purple `#A78BFA` | introduce `var(--mode-agent)` token |

### Category B — intentional, leave alone

These are domain-specific palettes that should NOT follow the app theme.

- **`MarkdownRenderer.css`** — One Dark Pro syntax highlighting (`#C678DD`, `#98C379`, etc). Code blocks should remain dark-themed even in a light app theme; that's the convention every code IDE follows (VS Code, Cursor, Zed). Leave as-is.
- **`AgentActivityPanel.css:40-43`** — per-activity-type icon colors (shell `#9b59b6`, search `#3498db`, error `#e74c3c`). These are semantic icons, not theme surfaces. Could promote to `--icon-shell`, `--icon-search` tokens but they don't need to flip with theme.

### Category C — TSX inline style colors

Inline `style={{ color: '#...' }}` in TSX files (e.g. `AgentActivityPanel.tsx`, `PlanPhaseIndicator.tsx`, `ToolCallBlock.tsx`). Need case-by-case judgment. Roughly half are category A, half are category B per pattern above.

## Verification

After the sweep:

1. Run the existing headless UI test: every panel screenshot should render with appropriate contrast in both `data-theme="dark"` and `data-theme="light"`.
2. The Monaco editor stays dark regardless of theme (its theme is independent — `settingsStore.editor.theme`).
3. `MarkdownRenderer` code-block syntax highlighting stays the same dark palette in both themes.

## Risks

- Color-mix isn't supported in older Chromium. Embedist's bundled Tauri WebView is recent enough (Chromium 120+), but if cross-platform support ever lands the macOS WebKit baseline (Safari 16.4) covers it; older WebKit fallback would need explicit rgba values.
- The agent-purple-as-mode-color (`#A78BFA`) appears in several places. Adding `--mode-agent` and similar tokens makes mode color theming a coherent system — worth doing once across all mode-tagged surfaces, not piecemeal.

## Estimate

~2 hours: one pass through 9 component CSS files in Category A + a smaller TSX sweep + a screenshot diff against this branch's baseline.
