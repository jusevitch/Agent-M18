# Herdr M18 integration

A standalone OpenDeck plugin for the VSDInside/Mirabox M18: see local and connected-computer Herdr sessions, their reported lifecycle state, and select the exact session with a button. Installation never starts an agent or sends a terminal command. This repository has no npm dependencies and contains no Herdr, OpenDeck, device-plugin or agent binaries.

The repository is ready for a Git remote. Linux software tests and deterministic package checks run locally; **Windows and macOS execution and hardware behavior are untested**. Those packages contain the same portable JavaScript runtime plus native platform adapters and bootstrap scripts, not signed native installers. The original working prototype and live installation are separate and are not changed by building this repository.

## What the keys show

- Native 64 × 64 artwork, a measured scrolling space/tab header, and a clear lifecycle symbol and caption. Short names stay still; overflowing names wrap indefinitely.
- A 16 × 16 connected/offline badge in the upper-left of the body, below the header, for remote sessions. Local sessions have no badge. OFFLINE remains explicit text.
- Fifteen sessions per page, previous/next controls at the bottom corners, and an unused center button. Empty automatic slots show one centered `EMPTY`.
- Lexicographic space name, then visible terminal name (or tab name), then stable identity order. Names use NFC-normalized, case-sensitive Unicode code-point comparison, not natural-number or locale sorting.
- Manual Start/Stop. New reported state replaces DONE; DONE has no invented expiration or success inference. Nonreporting agents remain UNKNOWN.

Remote sessions come solely from the local Herdr core's existing mirrors and local cached computer metadata. The plugin neither contacts a remote host directly nor polls remote `terminal.get`. After an observed outage, unchanged cached status stays UNKNOWN after reconnect until meaningful new mirror evidence arrives; quiet sessions can remain UNKNOWN, but their existing pane remains selectable when fresh local app, mirror identity and online-computer checks pass. [Architecture and limits](docs/ARCHITECTURE.md) explain this conservative behavior.

## Prerequisites and quick start

The protocol baseline is Herdr app 0.1.11 / core 0.1.16. Install and open **Herdr**, **OpenDeck**, and the **OpenDeck M18 device plugin** yourself first. Node.js **22 or later** must be available on the PATH inherited by the OpenDeck GUI. Linux also needs existing Python 3 and system Pango/Cairo libraries. No prerequisite is downloaded by these scripts. See the [platform matrix](docs/PLATFORMS.md) before choosing native activation or using an untested platform.

From a source checkout root (the folder containing `package.json`), test and build with Node 22+. These developer commands do not apply inside an extracted OS archive:

```sh
npm test
npm run build
```

The build writes OS bootstrap archives, a `.streamDeckPlugin` import payload, a separate optional GNOME helper ZIP, and `dist/SHA256SUMS`. Verify your downloaded/copied archive against a separately trusted checksum before extracting it. Each archive's wrapper also pins its internal manifest and verifies all payload files.

Linux, after extracting `herdr-m18-integration-0.1.1-linux.zip`:

```sh
cd herdr-m18-integration-0.1.1-linux
sh install.sh doctor
sh install.sh install --app /absolute/path/to/herdr-app --dry-run
# Close OpenDeck yourself before the next command.
sh install.sh install --app /absolute/path/to/herdr-app --opendeck-closed
```

macOS, after extracting `herdr-m18-integration-0.1.1-macos.zip`:

```sh
cd herdr-m18-integration-0.1.1-macos
sh install.sh doctor
sh install.sh install --app /Applications/Herdr.app/Contents/MacOS/herdr-app --dry-run
# Adjust the executable path to your installation and close OpenDeck first.
sh install.sh install --app /Applications/Herdr.app/Contents/MacOS/herdr-app --opendeck-closed
```

Windows PowerShell, after extracting `herdr-m18-integration-0.1.1-windows.zip`:

```powershell
Set-Location herdr-m18-integration-0.1.1-windows
.\install.ps1 doctor
.\install.ps1 install --app 'C:\absolute\path\herdr-app.exe' --dry-run
# Close OpenDeck yourself before the next command.
.\install.ps1 install --app 'C:\absolute\path\herdr-app.exe' --opendeck-closed
```

Windows script execution must comply with your existing PowerShell policy; no policy bypass is included. After installation, reopen OpenDeck and Herdr, then use the wrapper's `start` command or Start in the action inspector. `stop` pauses monitoring; `status` reports the current bridge instance. If multiple M18 devices exist, supply `--device` explicitly. The [installation guide](docs/INSTALL.md) covers paths, manifest verification, startup, rollback, migration and the optional GNOME helper. Installing refuses any existing integration directory/profile; it does not overwrite the old prototype.

Session selection works in the default **select-only** mode. Bringing the whole Herdr window to the foreground is a separate option: untested native adapters on macOS/Windows, or the explicitly installed GNOME helper on supported Linux/GNOME. Native OS activation can be denied and is reported as a failure. Nothing changes foreground-lock settings or injects input.

## Optional Pi lifecycle reporting

The included reporter consumes Pi's explicit lifecycle hooks. It does not inspect prompts/output, infer task success, contact providers, or install global Pi settings. Pi and any provider configuration are separate user prerequisites; the hooks were designed against Pi 0.87.1.

From the repository root, run this inside an existing Herdr terminal (TTY) so reporting belongs to that session. It starts one explicitly requested Pi process on Linux/macOS:

```sh
node runtime/pi-launch.mjs
```

For a Windows npm installation, pass the actual installed JavaScript entry to avoid executing a `.cmd` shim through a shell:

```powershell
node runtime/pi-launch.mjs --pi-entry 'C:\absolute\path\to\pi\dist\cli.js'
```

From an extracted bootstrap archive root, still inside an existing Herdr terminal (TTY), use its packaged path instead:

```sh
node plugin/local.herdr.m18.integration.sdPlugin/pi-launch.mjs
```

On Windows append the same `--pi-entry` argument shown above. After installation, the launcher is at `<OpenDeck config directory>/plugins/local.herdr.m18.integration.sdPlugin/pi-launch.mjs`; pass that absolute path to Node from the Herdr terminal. The matching `pi-herdr.ts` is beside it. These paths refer to the public reporter only, not generated runtime status or user configuration.

Alternatively, set `HERDR_M18_REPORT=1` for that process and load `runtime/pi-herdr.ts` with Pi's extension argument. This is opt-in and requires a Herdr TTY. The test suite simulates lifecycle events and never launches Pi or runs inference.

## Privacy, lock behavior and release status

Runtime diagnostics contain local session labels and addresses; they are generated only after installation and excluded from source packages. Keep installation state private. There is no telemetry or cloud service in this integration. See [security boundaries](docs/SECURITY.md).

Screen-lock blanking belongs to OpenDeck's existing **sleep when computer locked** setting, covering its device/profile layer. This plugin does not alter lock settings or claim that setting works on every desktop. The prior Linux/GNOME physical test failed despite it being enabled; initial-state/listener behavior remains a known limitation. Do not rely on the keys for privacy until you test lock blanking yourself. No automatic lock/unlock is performed by these scripts.

The repository's license is pending the owner's choice; see the packaging/license documentation before publication. CI is supplied for future validation, but no workflow, publishing, signing, Git remote, or push is performed here.
