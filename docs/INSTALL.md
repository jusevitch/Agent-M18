# Install, operate and remove

These are local source packages, not signed native installers. Linux build and fixture tests run on the development host. Windows/macOS archives and native adapters are **UNTESTED on those operating systems**. The separately installed M18 driver also describes macOS as best effort and Windows as untested. See PLATFORMS.md before relying on either.

## Prerequisites

Install OpenDeck, its M18 device plugin, Herdr app/core, and Node.js **22 or newer** yourself. This installer downloads nothing and starts neither Herdr/core nor a model. OpenDeck must be able to find `node` on its GUI process PATH, not only in a terminal. A shell version manager may require launching OpenDeck from the configured environment. Linux measured text additionally requires existing Python 3 and system Pango/Cairo/GLib libraries. macOS uses system JXA/AppKit; Windows uses PowerShell/.NET System.Drawing. No third-party binaries or fonts are bundled.

Open OpenDeck once with the device available so its configuration and M18 device profiles exist. The package does not need the device connected for build/tests; actual device setup and operation do. Default OpenDeck folders follow its Tauri identifier `opendeck`:

| OS | Configuration folder |
|---|---|
| Linux | `$XDG_CONFIG_HOME/opendeck`, otherwise `~/.config/opendeck` |
| macOS | `~/Library/Application Support/opendeck` |
| Windows | `%APPDATA%\opendeck` |

Use `--config-dir` for portable, Flatpak or redirected installations. The installer refuses a missing configuration/profile tree instead of creating a guessed OpenDeck installation. Flatpak access to host Node, Herdr and sockets must be arranged by the user; no sandbox permissions are changed here.

## Verify and install an OS archive

Verify the selected ZIP against the separately supplied `SHA256SUMS` before extraction. Linux/macOS can use `sha256sum -c SHA256SUMS` (macOS also provides `shasum -a 256 FILE`). Windows can use `Get-FileHash FILE -Algorithm SHA256`. Compare the full hash, then extract your OS ZIP and change into its single release folder.

On Linux/macOS, the bundled shell wrapper supplies the exact reviewed release-manifest pin:

```sh
sh install.sh doctor
sh install.sh install --app /absolute/path/to/herdr-app --dry-run
# Close OpenDeck before the next command.
sh install.sh install --app /absolute/path/to/herdr-app --opendeck-closed
```

On Windows, if local policy permits the supplied unsigned PowerShell wrapper:

```powershell
.\install.ps1 doctor
.\install.ps1 install --app 'C:\Path\To\herdr-app.exe' --dry-run
# Close OpenDeck before the next command.
.\install.ps1 install --app 'C:\Path\To\herdr-app.exe' --opendeck-closed
```

Do not change execution policy to make this work. As an alternative, run `node scripts/install.mjs` directly and pass `--package . --manifest-sha256 HASH`, using the exact manifest pin embedded in the reviewed wrapper. Node does not require executing the PowerShell wrapper.

The `--opendeck-closed` flag is your explicit assertion that OpenDeck is closed; it is not a process-exclusion proof. Install/rollback require it, dry-run does not. The installer canonicalizes the supplied app executable and rejects unsafe Unix executable ownership/modes. It creates a new `local.herdr.m18.integration.sdPlugin` directory and a separate **Herdr Integration** profile. Existing plugin/profile/receipt paths are refused; no automatic migration or update overwrites them. The existing selected profile and settings are untouched.

If multiple M18 profiles exist, pass `--device DEVICE_ID`. Select the ID from your own OpenDeck profiles; no real device ID is included in the package. The new profile has 15 session slots, previous/next controls in the bottom-left/right positions, and an unused center.

Core endpoint detection follows Herdr core 0.1.16 local endpoints. `--core-socket` or `HC_SOCKET` takes precedence. A `socket` override in core `config.toml` must be supplied explicitly; the installer detects the setting and refuses to guess. It never calls `hc connect`, which can start a core. Windows uses a local named pipe; Unix uses the configured runtime directory or core state fallback. Open your existing local Herdr app/core before manual Start.

The `.streamDeckPlugin` file is a valid single-root OpenDeck import payload. It intentionally contains no personal runtime configuration or profile. Import alone is not complete setup; use the OS archive/bootstrap instead. The bootstrap refuses an already imported same-name directory. Remove only that unconfigured import through OpenDeck before using the bootstrap, or retain it for manual configuration by an expert. It never adopts or overwrites an existing directory silently.

## Manual Start and Stop

After installation, open OpenDeck and the local Herdr app, then run:

```sh
node scripts/install.mjs start
node scripts/install.mjs status
node scripts/install.mjs stop
```

Use `--config-dir` and `--opendeck /absolute/path/to/OpenDeck` as needed. Start waits for a new bridge instance and matching loaded hashes after reload, requests manual Start, then verifies enabled state and the selected Herdr Integration profile. It does not treat CLI exit as readiness. Registration retries are bounded. A timeout reports failure instead of claiming success. No autostart/login service is installed. Stop stops monitoring, not agents. No command launches a model or sends terminal input.

## Optional foreground activation

Default `select-only` routes the exact selected session through the local Herdr app without claiming that the operating system raised its window. Windows/macOS `--activation-mode native` is optional at installation and uses process-identity checks plus native APIs; native execution remains untested off-host and OS focus policy may refuse it. No input injection or accessibility permission changes are made.

GNOME activation is a separate privileged choice, currently declared compatible with **GNOME Shell 50 only**. A Shell extension executes inside GNOME Shell and can inspect/activate windows. This is not a sandbox. The same-user token is an authorization/liveness mechanism, not isolation from other same-user processes.

1. Verify the separate `herdr-m18-integration-focus@local.shell-extension.zip` checksum.
2. Explicitly configure the canonical Herdr executable binding:

   ```sh
   node scripts/gnome.mjs configure --app /absolute/path/to/herdr-app --consent-shell-window-access --dry-run
   node scripts/gnome.mjs configure --app /absolute/path/to/herdr-app --consent-shell-window-access
   ```

3. Inspect the extension source and compatibility metadata. If accepted, explicitly install and enable it yourself:

   ```sh
   gnome-extensions install herdr-m18-integration-focus@local.shell-extension.zip
   gnome-extensions enable herdr-m18-integration-focus@local
   ```

   If GNOME does not discover a newly installed extension, an optional user-controlled logout/login may be needed. This project never logs you out. No force overwrite is requested.

4. Install the integration with explicit `--activation-mode gnome-shell-helper`. Normal plugin installation never installs/enables an extension or writes its binding. A mode change later requires guarded rollback/reinstall; there is no silent trust grant.

The binding directory is user-owned mode0700 and its file mode0600. The helper fails closed without a safe binding and validates the canonical running executable. Tokens travel on stdin, not process arguments. To remove the separate binding after disabling/removing the extension, use `node scripts/gnome.mjs remove`; changed bindings are preserved. This does not uninstall or disable any extension automatically.

## Rollback, recovery and migration

Select another profile in OpenDeck first, then close OpenDeck:

```sh
node scripts/install.mjs rollback --dry-run
node scripts/install.mjs rollback --opendeck-closed
```

Rollback checks exact owned file/profile hashes and refuses later user edits or unexpected files. It archives the owned plugin, generated profile and receipt under `herdr-m18-integration-state/removed-ID` rather than deleting the backup. No preexisting files were overwritten by fresh installation. The backup may contain private runtime state; keep it local and never publish it. Recovery journals cover interrupted installation and removal. If a transaction is pending, the same rollback command restores an uncommitted state or recognizes a committed one. A changed/ambiguous state is preserved for inspection, not overwritten.

The new UUID intentionally differs from the prototype. It does not reuse prototype receipts or backups, and does not edit an older extension. Migration is manual: keep the original installation while inspecting the new package, stop the old bridge yourself before using the new profile, and use the old installation's own reviewed rollback process only if desired. Do not copy old runtime configuration, session dumps or private backups into this repository.

Native OpenDeck sleep-on-lock remains user controlled. This installer does not change that global setting. The known Linux startup/listener limitations and the unresolved physical failure are documented in SECURITY.md/PLATFORMS.md; packaging does not claim to fix them.
