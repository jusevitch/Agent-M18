# Reproducible local builds

Requirements: existing Node.js 22+, and the prerequisites in [the Linux runbook](../INSTALL.md) or [other-platform notes](INSTALL.md) for runtime tests. No npm dependencies or downloads are required. No live OpenDeck/Herdr installation is modified by build/tests.

```sh
npm test
npm run build
```

The build reads the explicit `runtime/files.json` allowlist, not an unrestricted directory copy. It excludes personal runtime config, diagnostic state, tokens, receipts and backups. The separate GNOME helper allowlist is exactly extension.js, policy.js and metadata.json. Project source outside these allowlists is not silently bundled.

Outputs in ignored `dist/`:

- `herdr-m18-integration-0.1.2-linux.zip`
- `herdr-m18-integration-0.1.2-macos.zip`
- `herdr-m18-integration-0.1.2-windows.zip`
- `herdr-m18-integration-0.1.2.streamDeckPlugin`
- `herdr-m18-integration-focus@local.shell-extension.zip`
- `SHA256SUMS`

The previous 0.1.0 and 0.1.1 archives remain unchanged in `dist/`; `SHA256SUMS-0.1.0` retains their reviewed hashes. The current `SHA256SUMS` describes the latest build. The unchanged optional GNOME helper is shared between these patch releases.

Extracted OS release trees also appear under `dist/releases/` for inspection. The ZIP writer uses stored entries, sorted paths and a fixed timestamp, so repeated builds from identical source produce identical bytes. Release manifests pin every payload/script/document file; bootstrap scripts embed the exact manifest hash. The top-level checksums pin the complete archives. These hashes provide integrity, not a publisher identity or a code-signing certificate.

The native OpenDeck archive has the documented single root `local.herdr.m18.integration.sdPlugin/`. Linux and Windows manifests point to plugin.mjs. macOS uses a launcher that reads the installer-pinned absolute Node path from private local data without interpreting it as shell code. The package requires Node22 even though OpenDeck itself accepts an older Node minimum.

The test runner discovers both `*.test.mjs` and `*-test.mjs`, including independent tests, and uses plain `node --test` for Node22 compatibility. Fixtures live under ignored `.work/` and clean up their temporary trees. Installer tests use synthetic OpenDeck folders, fake app executables and mocked command/status seams; no desktop controls, real remote sessions, Pi or paid inference run. Native macOS/Windows commands require future execution on those operating systems and are not validated by cross-platform archive generation.

CI runs tests/builds without publishing. Windows/macOS jobs are future validation, not evidence that they have run. The repository intentionally has no Git remote, publish job, release upload, signing identity or selected project license. Choose a license and complete native platform validation before public release. See [LICENSE-PENDING.md](../LICENSE-PENDING.md) and [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md).
