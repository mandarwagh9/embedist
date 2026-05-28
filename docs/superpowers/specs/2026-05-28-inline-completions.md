# Spec: AI Inline Completions (Copilot-style ghost text)

**Status:** proposed
**Owners:** TBD
**Tier:** 2

## Why

Inline AI completions ("ghost text" you accept with `Tab`) are the single biggest productivity win that AI-IDEs offer over the previous generation. Cursor, Copilot, Continue.dev, Codeium, and Windsurf all ship this. Embedist has chat / plan / agent but no per-keystroke completion, so the AI is invisible during normal typing.

## Goal

Pressing `Tab` accepts a model-generated continuation of the current line / next few lines. Pressing `Esc` dismisses. Completions stream and update on every keystroke, debounced 300 ms.

## Design

- **Monaco hook:** `monaco.languages.registerInlineCompletionsProvider` for every language Embedist supports. The provider returns a streaming async iterator.
- **Backend route:** new `src-tauri/src/commands/ai.rs::chat_completion_stream(prefix, suffix, language)` that hits the configured provider's text-completion endpoint. For chat-only providers (Anthropic Messages API) wrap in a fixed system prompt "complete this code; emit only the continuation, no explanation."
- **Context:** include 80 lines before the cursor + the active file's path + project board (when known) so completions are board-aware ("on ESP32 prefer `pinMode(LED_BUILTIN, OUTPUT)` not Arduino-classic constants").
- **Throttling:** abort the previous in-flight request when a new keystroke arrives.
- **Settings:** `Settings → AI → Inline completions [off / model picker]`. Default off — opt-in because of per-keystroke cost.
- **Visual:** Monaco's built-in ghost-text rendering; no custom UI.

## Phasing

1. **v1:** Single-line completion, accept-on-tab only.
2. **v2:** Multi-line block completion (Cursor's "tab tab tab" UX).
3. **v3:** Inline rewrite ("cmd+k" partial selection rewrite — Cursor's killer feature).

## Risks

- Cost: at $0.15/Mtok input, one developer-day of typing can cost $5–$10 on Sonnet. Mitigate with the per-conversation cost surface added in v0.39.0, plus a hard daily budget in Settings.
- Latency: streaming has to start < 250 ms for ghost text to feel right. Anthropic + OpenAI usually do; DeepSeek/Ollama may not.
- Privacy: per-keystroke uploads of source code. Add a single Settings toggle to disable for sensitive workspaces and a per-folder allowlist.

## Verification

Type `digitalWrite(LED_BUILTIN, ` in a new sketch with an ESP32 platformio.ini. Ghost text appears: `HIGH);` within 400 ms. Tab accepts.
