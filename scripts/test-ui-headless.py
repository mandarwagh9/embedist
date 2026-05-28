"""Visual smoke test of the Embedist UI against the Vite dev server.

We can drive the React frontend in headless Chromium, but Tauri's
`invoke()` IPC has no backend here, so any feature that calls into the
Rust commands (open folder, build, list providers, etc) will fail in the
console. We treat those as expected noise and report anything else.

Outputs go to scripts/ui-screenshots/*.png; the script returns a small
JSON summary on stdout for easy parsing.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright, ConsoleMessage

OUT = Path(__file__).resolve().parent.parent / "scripts" / "ui-screenshots"
OUT.mkdir(parents=True, exist_ok=True)

URL = "http://localhost:1420"

# Console messages that are expected because the Tauri backend isn't here.
EXPECTED_NOISE = (
    "Tauri",  # explicit tauri ipc errors
    "invoke",
    "IPC",
    "rejected: window.__TAURI_IPC__",
    "ResizeObserver",
)


def is_expected_noise(msg: ConsoleMessage) -> bool:
    text = msg.text or ""
    return any(needle in text for needle in EXPECTED_NOISE)


def main() -> int:
    findings: list[str] = []
    console_errors: list[str] = []

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1280, "height": 800})

        # The Tauri runtime exposes window.__TAURI_INTERNALS__ inside the
        # native WebView. We're in plain Chromium, so we install a minimal
        # shim before any script runs — just enough so getCurrentWindow()
        # and invoke()/listen() don't throw. invoke() resolves with empty
        # data so most fetches that hit the backend simply no-op.
        context.add_init_script("""
            (() => {
              // Many Embedist commands return arrays — providers list, board
              // list, file list, etc. Returning [] is safer than {} so the
              // .map() calls in the renderer don't blow up.
              const empty = async () => [];
              const noop = async () => {};
              window.__TAURI_INTERNALS__ = {
                metadata: {
                  currentWebview: { label: 'main' },
                  currentWindow: { label: 'main' },
                  windows: [{ label: 'main' }],
                  webviews: [{ label: 'main' }],
                },
                transformCallback: (cb) => (Math.random() * 1e9) | 0,
                invoke: empty,
                ipc: { postMessage: () => {} },
                runCallback: () => {},
                convertFileSrc: (p) => p,
                // Tauri 2 event subsystem hangs off __TAURI_INTERNALS__.
                // The unlisten chunk reads .unregisterListener(); make it a noop.
                unregisterListener: () => {},
                registerListener: () => 0,
              };
              window.__TAURI_IPC__ = noop;
              window.__TAURI__ = {
                event: {
                  emit: noop,
                  listen: async () => () => {},
                  once: async () => () => {},
                },
              };
            })();
        """)

        page = context.new_page()

        all_console: list[str] = []
        page.on("console", lambda m: all_console.append(f"[{m.type}] {m.text}"))
        # pageerror gives us the Error object; capture name + message + stack
        def _on_pageerror(err):
            try:
                all_console.append(f"[pageerror] {err.name}: {err.message}\n{err.stack}")
            except Exception:
                all_console.append(f"[pageerror] {err}")
        page.on("pageerror", _on_pageerror)

        # ---- (1) baseline dark theme ---------------------------------------
        page.goto(URL, wait_until="domcontentloaded")
        page.wait_for_load_state("networkidle", timeout=15000)
        # App.tsx defers `appReady` 100 ms then shows the real UI. Give it some headroom.
        page.wait_for_timeout(800)
        page.screenshot(path=str(OUT / "01-dark-default.png"), full_page=False)

        # ---- DOM sanity: did the React app actually mount? -----------------
        root_html = page.evaluate("document.querySelector('#root')?.innerHTML?.length ?? 0")
        if root_html < 200:
            findings.append(f"React root barely rendered ({root_html} chars of innerHTML)")
        else:
            findings.append(f"OK React mounted ({root_html:,} chars in #root)")

        title = page.title()
        findings.append(f"OK page title = {title!r}")

        # ---- (2) Tab cycling — does :focus-visible draw the new ring? ------
        # Tab a handful of times and capture which element has focus + its
        # computed outline. The CSS rule sets `outline: 2px solid var(--accent)`
        # so we expect a non-empty, non-"none" outline-style on each focused
        # element after Tab.
        focus_log: list[dict] = []
        # Make sure the document has actual focus so :focus-visible can fire
        # (Chrome's heuristic for "keyboard navigation" needs the page to be
        # the focused frame).
        page.evaluate("window.focus(); document.body.focus();")
        for i in range(8):
            page.keyboard.press("Tab")
            # Wait long enough for any `transition: all` on the focused
            # element to complete; component CSS uses --transition-fast
            # (100ms) and --transition-normal (150ms), so 400ms covers both.
            page.wait_for_timeout(400)
            info = page.evaluate("""() => {
                const el = document.activeElement;
                if (!el || el === document.body) return null;
                const cs = getComputedStyle(el);
                let matchesFocusVisible = false;
                try { matchesFocusVisible = el.matches(':focus-visible'); } catch {}
                return {
                    tag: el.tagName.toLowerCase(),
                    cls: (el.className || '').toString().slice(0, 60),
                    text: (el.innerText || el.value || '').toString().slice(0, 40),
                    outline: cs.outline,
                    outlineStyle: cs.outlineStyle,
                    outlineColor: cs.outlineColor,
                    outlineWidth: cs.outlineWidth,
                    boxShadow: cs.boxShadow,
                    matchesFocusVisible,
                };
            }""")
            if info is not None:
                focus_log.append(info)
        page.screenshot(path=str(OUT / "02-tab-focus.png"), full_page=False)

        ringed = [f for f in focus_log if f.get("outlineStyle") not in (None, "none", "")]
        findings.append(
            f"Tab visited {len(focus_log)} elements; {len(ringed)} show a focus outline"
        )
        # Sample first 5 for evidence with explicit width/style/color
        for f in focus_log[:5]:
            findings.append(
                f"  focused <{f['tag']}> {f['cls'][:30]!r} "
                f"outline-w={f['outlineWidth']} :focus-visible={f.get('matchesFocusVisible')} "
                f"box-shadow={f.get('boxShadow', '')[:50]}"
            )

        # ---- (3) light theme contrast -------------------------------------
        # The settings store reads `theme` and the App applies it via
        # data-theme. Setting the attribute directly tests the CSS payload.
        page.evaluate("document.documentElement.setAttribute('data-theme', 'light')")
        page.wait_for_timeout(200)
        page.screenshot(path=str(OUT / "03-light-theme.png"), full_page=False)

        contrast = page.evaluate("""() => {
            const cs = getComputedStyle(document.body);
            return { bg: cs.backgroundColor, fg: cs.color };
        }""")
        findings.append(f"light theme body bg={contrast['bg']} fg={contrast['fg']}")

        # ---- (4) click Serial in sidebar, then Plot view toggle ------------
        # The Sidebar component lives at .app-sidebar (best guess) with icon
        # buttons. We'll surface what's actually there before deciding how
        # to click.
        page.evaluate("document.documentElement.setAttribute('data-theme', 'dark')")
        page.wait_for_timeout(150)

        # Try clicking a sidebar button with title or aria-label containing 'serial'.
        clicked_serial = page.evaluate("""() => {
            const candidates = [...document.querySelectorAll('button, [role="button"]')];
            const target = candidates.find(el => {
                const t = (el.getAttribute('title') || el.getAttribute('aria-label') || el.innerText || '').toLowerCase();
                return t.includes('serial');
            });
            if (target) { target.click(); return true; }
            return false;
        }""")
        findings.append(f"clicked sidebar Serial: {clicked_serial}")
        page.wait_for_timeout(400)
        page.screenshot(path=str(OUT / "04-serial-sidebar.png"), full_page=False)

        # Plot button is `.serial-view-btn` containing the text "Plot"
        clicked_plot = page.evaluate("""() => {
            const btn = [...document.querySelectorAll('button')]
                .find(b => b.textContent?.trim() === 'Plot' && b.classList.contains('serial-view-btn'));
            if (btn) { btn.click(); return true; }
            return false;
        }""")
        findings.append(f"clicked Plot view toggle: {clicked_plot}")
        page.wait_for_timeout(300)
        page.screenshot(path=str(OUT / "05-plotter-empty-state.png"), full_page=False)

        # Verify the plotter empty-state SVG label rendered
        empty_text = page.evaluate("""() => {
            const el = document.querySelector('.serial-plotter-empty');
            return el ? el.textContent : null;
        }""")
        findings.append(f"plotter empty-state text: {empty_text!r}")

        # ---- (5) click Split mode to test the dual-view layout -------------
        page.evaluate("""() => {
            const btn = [...document.querySelectorAll('button.serial-view-btn')]
                .find(b => b.textContent?.trim() === 'Split');
            if (btn) btn.click();
        }""")
        page.wait_for_timeout(300)
        page.screenshot(path=str(OUT / "06-plotter-split-view.png"), full_page=False)

        # ---- Done ----------------------------------------------------------
        browser.close()

    summary = {
        "screenshots_dir": str(OUT),
        "findings": findings,
        "console": all_console[:40],
        "ok": True,
    }
    print(json.dumps(summary, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
