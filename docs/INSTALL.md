# Installation guides and other platforms

The canonical Linux runbook is [../INSTALL.md](../INSTALL.md). It covers authorization, verified archives/source builds, prerequisites, device/config paths, dry runs, manual Start/Stop, optional GNOME activation, verification and receipt-preserving removal. Use that guide for Linux; this page does not maintain a second Linux procedure.

## macOS and Windows status

The archives contain portable JavaScript and native text/activation adapters, not signed native installers. Apple Silicon installation and the native label worker have been verified. Windows native execution and full hardware acceptance remain untested. The separate M18 device plugin describes macOS support as best effort and Windows as untested. Review [PLATFORMS.md](PLATFORMS.md) before relying on either package.

Install Herdr app/core, OpenDeck, its M18 device plugin, and Node.js 22+ separately. On macOS the installer pins the absolute path of the Node executable used to run it, so Finder-launched OpenDeck does not need your shell PATH. If that Node installation is removed or moved, use the documented rollback and reinstall with the replacement Node. Windows still requires Node on the OpenDeck process PATH. macOS text rendering uses system JXA/AppKit; Windows uses Windows PowerShell/.NET System.Drawing. These platforms do not use the Linux Python renderer. No prerequisite, provider or device permission is installed by this project.

Default OpenDeck configuration directories are `~/Library/Application Support/opendeck` on macOS and `%APPDATA%\opendeck` on Windows. Use `--config-dir` for a verified custom location and keep it consistent for all commands. OpenDeck must already have created the intended device/profile tree. Multiple M18 devices require an explicit `--device` choice. Use `--core-socket` for a custom local endpoint; Windows core uses a named pipe.

Verify the OS ZIP against a checksum obtained through a trusted channel before extraction. macOS can use `shasum -a 256 FILE`; Windows can use `Get-FileHash FILE -Algorithm SHA256`. Compare the entire value. The extracted wrapper embeds the release-manifest hash, and installation verifies the payload against it. Preserve the verified release directory.

## macOS bootstrap

**Current directory:** the extracted `herdr-m18-integration-0.1.5-macos` folder. Replace the example app path with the actual executable.

```sh
sh install.sh doctor --app /Applications/Herdr.app/Contents/MacOS/Herdr
sh install.sh install --app /Applications/Herdr.app/Contents/MacOS/Herdr --dry-run
# Close OpenDeck only when that interruption is authorized.
sh install.sh install --app /Applications/Herdr.app/Contents/MacOS/Herdr --opendeck-closed
```

## Windows bootstrap

**Current directory:** the extracted `herdr-m18-integration-0.1.5-windows` folder. Run only if existing policy permits the reviewed unsigned wrapper.

```powershell
.\install.ps1 doctor --app 'C:\absolute\path\herdr-app.exe'
.\install.ps1 install --app 'C:\absolute\path\herdr-app.exe' --dry-run
# Close OpenDeck only when that interruption is authorized.
.\install.ps1 install --app 'C:\absolute\path\herdr-app.exe' --opendeck-closed
```

The project does not bypass or change PowerShell execution policy. An agent must not do so to resolve a failure. If policy blocks the wrapper, an authorized alternative is `node scripts/install.mjs install --package . --manifest-sha256 HASH ...`, with the exact pin from the reviewed wrapper and the same options. Native Windows label/activation workers are themselves PowerShell scripts; using Node for bootstrap does not solve a policy restriction on those workers. Signing or policy exceptions require a separate owner decision.

## Operation and removal

The default activation mode is select-only. `--activation-mode native` is an explicit macOS/Windows install option; the native APIs can deny foreground activation. It must be included in both dry-run and install commands if selected. There is no automatic mode change after installation.

Installation creates a new plugin/profile and refuses collisions; it is not an in-place updater. `--opendeck-closed` is the caller's assertion, not process detection. After successful installation, reopen OpenDeck and Herdr and use the platform wrapper's `start`, `status` and `stop` commands. Start reloads the plugin and changes the selected profile; Stop pauses monitoring only. Status reads a potentially stale saved file. `--opendeck` accepts an explicit existing OpenDeck executable; `--config-dir` must remain consistent.

For removal, select another profile and close OpenDeck when authorized, then use the wrapper's `rollback --dry-run` and `rollback --opendeck-closed`. Preserve receipts and pending journals. Changed managed files are a stop condition, and removal archives contain private runtime state. The detailed command semantics and recovery cautions in the [Linux runbook](../INSTALL.md#7-troubleshooting-rollback-and-recovery) apply, with the appropriate platform wrapper and paths; Linux GNOME steps do not.
