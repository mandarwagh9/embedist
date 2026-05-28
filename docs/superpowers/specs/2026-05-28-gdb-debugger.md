# Spec: GDB / OpenOCD Debugger

**Status:** proposed
**Owners:** TBD
**Tier:** 2

## Why

For ESP32 and ARM Cortex-M targets, embedded developers iterate on bugs through breakpoints and watch expressions. Embedist currently gives them `printf` over serial and that's it. CLion, PlatformIO IDE, and ESP-IDF VS Code all wrap `openocd` + `gdb`; without parity, anything beyond toy projects forces users back to those tools.

## Goal

Set / hit a breakpoint on an ESP32-S3 from inside Embedist. Show: source line, call stack, local variables, watch expressions, step-into / step-over / step-out / continue.

## Design

- **Sidecar:** `src-tauri/src/commands/debug.rs` (new) spawns `openocd` (board-specific config) and `gdb --interpreter=mi`. Lifetime managed by `BuildState`-style `DebugState`.
- **Wire format:** GDB/MI parsed into typed events (`StopEvent`, `FrameEvent`, `VariableEvent`) emitted via Tauri `debug-event` payload.
- **Frontend:** new `BottomPanel.tab = 'debug'` panel: stack on the left, locals/watches on the right, controls at the top. Monaco gutter shows breakpoint markers and the current-line caret.
- **Reuse:** `BuildPanel` already streams events; the debugger panel uses the same Tauri-event pattern.
- **Board config:** new `boards/<board>.json` registry mapping board → openocd config, gdb path, default reset behavior. Start with esp32, esp32s3, esp32c3.

## Phasing

1. **v1:** Breakpoints + step + locals only. No watch expressions, no memory view.
2. **v2:** Memory inspector + watch expressions + conditional breakpoints.
3. **v3:** Logic analyzer view via `itm`/`swo` capture.

## Risks

- Toolchain detection: which `gdb` binary? PlatformIO bundles per-platform xtensa-esp-elf-gdb in `~/.platformio/packages`. Embedist must locate it without making the user configure paths.
- OpenOCD config drift across ESP-IDF versions.
- Probing for an attached JTAG/USB probe on Windows; FTDI / WCH-LinkE / DAPLink each have different USB IDs.

## Verification

Plug an ESP32-S3 dev board into the host. Set a breakpoint on `loop()` in the example project. Hit "Debug" → board halts on entry, source view scrolls to the marker, hovering a variable shows its current value. `Step Over` advances one line.

## Out of scope (v1)

- Profiling
- Reverse debugging
- Trace capture
