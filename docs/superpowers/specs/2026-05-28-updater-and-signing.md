# Spec: Auto-updater + Code Signing

**Status:** proposed
**Owners:** TBD
**Tier:** 2

## Why

Two production-readiness gaps:
1. **No auto-update.** Users on v0.34 don't know v0.38 exists. README points at the GitHub releases page; nobody clicks that monthly.
2. **No code signing.** Every install triggers Windows SmartScreen. The README has a paragraph telling users to click "Run anyway" — that's a trust-bleeding workaround, not a fix.

Both are blocked by the same release-pipeline work.

## Goal

- Auto-update: app checks `https://updates.embedist.dev/latest.json` on launch and offers a one-click install when a newer signed build is available.
- Signing: NSIS installer and `embedist.exe` are signed with an EV code-signing certificate; SmartScreen warning disappears within ~30 days of accumulated installs.

## Design

### Updater

- Add `tauri-plugin-updater = "2"` to `src-tauri/Cargo.toml`.
- Configure `src-tauri/tauri.conf.json`:
  ```jsonc
  "plugins": {
    "updater": {
      "active": true,
      "endpoints": ["https://updates.embedist.dev/{{target}}-{{current_version}}"],
      "pubkey": "<minisign public key from release CI>"
    }
  }
  ```
- Release CI (`.github/workflows/release.yml`, new): on a tag push, build the NSIS + portable artifacts, sign them, generate the update manifest, sign the manifest with minisign, upload to a CDN bucket.
- Frontend: `src/hooks/useUpdater.ts` polls on launch, shows a non-blocking toast when an update is available.

### Signing

- Acquire an EV code-signing certificate (DigiCert / Sectigo / SSL.com — ~$300/yr or $700 one-time).
- Store the signing PFX in GitHub Actions secrets; release CI uses `signtool` after `tauri build`.
- Add `WiX` (or stick with NSIS) `signCommand` so the installer is signed too.

## Phasing

1. **v1:** Updater wired, signed manifests, but app itself is still unsigned — installer just downloads the new build.
2. **v2:** App + installer both signed.
3. **v3:** Delta updates (only download changed files).

## Risks

- EV cert is gated by a human approval step at the CA. Plan 2–4 weeks for issuance.
- Apple notarization equivalent doesn't exist on Windows; SmartScreen reputation accrues over downloads.
- The `pubkey` in `tauri.conf.json` is permanently embedded — losing the signing private key bricks updates.

## Out of scope

- Delta / bsdiff updates
- macOS / Linux signing (those are separate platform projects)
- Signed nightly channel — start with stable only
