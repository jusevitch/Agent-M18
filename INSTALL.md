# Linux installation runbook

**On a Mac?** Use the [macOS installation guide](INSTALL-MACOS.md). For Windows, see the [experimental instructions](docs/INSTALL.md#windows-bootstrap).

This guide installs the portable `local.herdr.m18.integration.sdPlugin` into an existing user's OpenDeck configuration. It creates a separate **Herdr Integration** profile and starts with monitoring off. It does not adopt the earlier prototype, upgrade an existing installation in place, install dependencies, or configure remote computers.

Run commands as the desktop user, from that user's graphical session. Do not use root or `sudo`. For an agent, first establish what the user has authorized. Installation does not by itself authorize new system packages, udev rules, broader file/device permissions, GNOME extensions, logout, or interruption of another application. Ask only for actions not already authorized. Do not close Herdr terminals, disconnect remote computers, launch agents, or send terminal commands as an installation test.

The Linux test host was Ubuntu 26.04.1 LTS, x86_64, with GNOME 50.1 and Node 25.2.1. Node 22+ is required by the package. Herdr app 0.1.11 / core 0.1.16 were the protocol baseline; navigation was also checked with app 0.1.12. Physical prototype use does not establish acceptance of this portable package's new plugin identity. macOS and Windows instructions and limitations are in [docs/INSTALL.md](docs/INSTALL.md).

## 1. Check prerequisites and installation scope

Required components must already be installed:

- The newer **Herdr app and Herdr core**, not a legacy CLI with a similar name. The integration runs the app executable's `ls` and `do agent.focus` commands and reads the local core socket. It never calls `hc connect` to start a core.
- **OpenDeck** and its separate **M18 device plugin**. The source references are OpenDeck 2.14.2 and M18 plugin 0.2.0. OpenDeck must already recognize the M18 and have created its device/profile directories.
- **Node.js 22+**, available to the OpenDeck GUI process. A Node version manager configured only in an interactive shell may not supply the GUI's PATH.
- **Python 3** and the system Cairo, Pango, PangoCairo, GObject and GLib libraries. Python GI/Gio is needed only for optional GNOME activation.

Confirm the app executable and OpenDeck configuration directory from the user's installation. Do not guess a device ID, legacy app path, or Flatpak sandbox permission. If prerequisites or device access are missing, report the missing component and obtain authorization for the specific remedy; this guide intentionally has no blanket package-install, udev or permission commands.

Set these values in the shell used for the remaining steps. Replace the app placeholder with the actual executable, not a directory or desktop launcher. Keep the same configuration directory throughout installation, Start/Stop and rollback.

```sh
M18_APP='/absolute/path/to/herdr-app'
M18_CONFIG="${XDG_CONFIG_HOME:-$HOME/.config}/opendeck"
M18_PYTHON='/usr/bin/python3'
node --version
"$M18_PYTHON" --version
"$M18_PYTHON" -c 'import ctypes.util; names=("cairo","pango-1.0","pangocairo-1.0","gobject-2.0","glib-2.0"); missing=[n for n in names if not ctypes.util.find_library(n)]; print("Missing libraries:", missing); raise SystemExit(bool(missing))'
```

The library probe checks discoverability, not a rendered frame. The installer repeats this check with the selected interpreter. Use `--python "$M18_PYTHON"` below so the checked interpreter is also written into the runtime configuration. Do not edit that managed configuration afterward to work around a failure.

For a redirected or sandboxed OpenDeck installation, set `M18_CONFIG` to its actual configuration directory. The default is `$XDG_CONFIG_HOME/opendeck`, or `~/.config/opendeck`. Host executables and sockets must be accessible from the installed OpenDeck environment; the installer does not change sandbox permissions.

A single M18 profile is detected automatically. If there is more than one, inspect `"$M18_CONFIG/profiles"` privately and identify the intended device's `18-….json` file; its basename without `.json` is the `--device` value. Confirm the choice with the user's known device rather than assuming the first file is correct. Device IDs and profile contents need not be included in a public report. You can count candidate files without displaying their IDs:

```sh
"$M18_PYTHON" - "$M18_CONFIG" <<'PY'
import pathlib, re, sys
folder = pathlib.Path(sys.argv[1]) / 'profiles'
files = [p for p in folder.iterdir() if re.fullmatch(r'18-[A-Za-z0-9_-]+\.json', p.name)]
print(f'M18 profile candidates: {len(files)}')
PY
```

Choose activation mode before installation. The default is `select-only`: a key selects a terminal within Herdr, but does not claim to raise the window. If the user also wants GNOME foreground activation, complete [section 6](#6-optional-gnome-foreground-activation) and use its explicit mode flag in both the dry run and install commands. There is no supported silent mode change after installation.

## 2. Prepare a verified release

Use either an archive whose checksum came through a trusted channel, or a reviewed source checkout. Do not treat a checksum downloaded alongside an untrusted archive as proof of its publisher.

### From a Linux archive

**Current directory:** the download directory containing `herdr-m18-integration-0.1.1-linux.zip`. Fill in the full trusted SHA-256 value. The block stops before extraction if verification fails, and refuses an existing extraction directory.

```sh
M18_ARCHIVE='herdr-m18-integration-0.1.1-linux.zip'
M18_SHA256='REPLACE_WITH_TRUSTED_64_HEX_SHA256'
(
  set -eu
  printf '%s  %s\n' "$M18_SHA256" "$M18_ARCHIVE" | sha256sum --check --strict -
  test ! -e herdr-m18-integration-0.1.1-linux
  unzip "$M18_ARCHIVE"
) && cd herdr-m18-integration-0.1.1-linux
```

If the block fails, stop and resolve the cause; do not continue in the previous directory. Retain the verified archive and its checksum for rollback/audit purposes. The extracted `install.sh` embeds the expected `release.json` hash; installation then verifies the listed package files. Do not modify the extracted release before installing it.

### From source

**Current directory:** the source checkout root containing `package.json`, `runtime/` and `scripts/`. Review the revision first. These commands test the source and build a fresh release under ignored `.work/`, preserving any reviewed archives already in `dist/`:

```sh
npm test && mkdir -p .work &&
M18_BUILD=$(mktemp -d "$PWD/.work/linux-install.XXXXXX") &&
node --input-type=module -e 'import {build} from "./scripts/build.mjs"; console.log(JSON.stringify(build({output:process.argv[1]}),null,2));' "$M18_BUILD" &&
cd "$M18_BUILD/releases/herdr-m18-integration-0.1.1-linux"
```

Stop if any command fails. `npm test` uses synthetic fixtures; it does not install the integration or control the real desktop. The generated wrapper, manifest and payload are now together in the release directory. Running `node scripts/install.mjs install` directly from the raw checkout is not the installation path: that directory has no generated `release.json` or wrapper pin. The standalone `.streamDeckPlugin` is an unconfigured import payload; importing it alone is also incomplete and creates a collision with the bootstrap installer.

## 3. Inspect and dry-run the release

**Current directory for this and later commands:** the verified/generated Linux release directory containing `install.sh` and `release.json`.

```sh
sh install.sh doctor --app "$M18_APP" --config-dir "$M18_CONFIG"
sh install.sh install --app "$M18_APP" --config-dir "$M18_CONFIG" \
  --python "$M18_PYTHON" --dry-run
```

`doctor` is read-only. It reports the invoking Node version, configuration-directory existence, executable discovery and whether a custom core socket setting is present. It does **not** establish GUI Node PATH, device access, dependency completeness, live app/core readiness or successful focus. Its `coreSocket: null` means no explicit override was supplied; it does not prove that the default endpoint is absent.

The install dry run verifies the package and prerequisites, resolves paths, and checks for collisions without writing the plugin or profile. Add the same required options to **both** dry-run and install commands:

| Option | When needed |
| --- | --- |
| `--device "$M18_DEVICE"` | Multiple M18 devices exist; assign the privately verified ID to `M18_DEVICE` first. |
| `--core-socket "$M18_CORE_SOCKET"` | The local core uses a custom endpoint; assign the actual absolute path first. `HC_SOCKET` is also honored. |
| `--activation-mode gnome-shell-helper` | The separately approved GNOME setup in section 6 is complete. |

Default endpoint resolution follows Herdr core 0.1.16, including `HC_SESSION`. If core `config.toml` contains a socket override, the installer requires it explicitly instead of interpreting TOML or guessing. Do not replace it with a remote address. The local Herdr app/core must be running before monitoring begins; the installer does not start either.

A collision with the integration plugin, **Herdr Integration** profile, receipt or pending journal is a stop condition. This is a fresh installer, not an in-place updater. Preserve the existing state and use its supported removal/recovery path before a deliberate reinstall. Do not delete receipts or add force flags. An existing prototype has a different UUID and must use its own reviewed migration/rollback procedure.

## 4. Install and start monitoring

Close OpenDeck only when that interruption is authorized. Leave Herdr, its terminals and remote connections running. The following flag is the caller's assertion that OpenDeck is closed; the script does not detect or enforce process exclusion.

```sh
sh install.sh install --app "$M18_APP" --config-dir "$M18_CONFIG" \
  --python "$M18_PYTHON" --opendeck-closed
```

Include any device, core-socket or activation-mode options used in the successful dry run. Successful installation creates the new plugin, private runtime configuration, ownership receipt and separate profile. It does not change the selected profile or unrelated settings.

Reopen OpenDeck in an environment where it can find Node 22+, and open the existing Herdr app if needed. After the user is ready for the M18 profile to change:

```sh
sh install.sh start --config-dir "$M18_CONFIG"
sh install.sh status --config-dir "$M18_CONFIG"
```

If OpenDeck's CLI is not on PATH, supply its actual absolute executable as `--opendeck "$M18_OPENDECK"` on `start` and `stop`; assign that variable first. Do not guess an executable or restart unrelated applications to make discovery work.

`start` reloads this plugin, waits for a new bridge instance with matching loaded hashes, requests monitoring, switches the device to **Herdr Integration**, and checks the reported enabled/profile state. A timeout is a failed verification, not permission to keep retrying reloads while the user is working. Start in the action inspector also enables monitoring, but does not replace the installer's hash/readiness checks.

`status` reads the last saved `runtime-status.json`. It is not a live health probe and may show stale `enabled: true` after a crash. Compare `instanceId` with the successful Start result, check that `updated` advances, and correlate `pid`/launch time with the current bridge process. Keep full status output private: it contains session labels, identifiers and paths.

To pause monitoring:

```sh
sh install.sh stop --config-dir "$M18_CONFIG"
```

Stop does not close terminals, stop agents or disconnect computers. No autostart/login service is installed. Do not run two bridge installations against the same M18 profile; coordinate any deliberate switch from the prototype.

## 5. Verify without disrupting sessions

Check the rendered profile: fifteen slots per page, centered EMPTY tiles, scrolling long names, and distinct remote connected/offline badges. Ask the user to press an existing harmless local plain-shell key and then an existing remote plain-shell key. Both should select the exact intended tab/pane even when their status is UNKNOWN. Existing agent terminals should remain selectable too; do not launch an agent merely to test this.

Confirm the active tab and focused pane in the local app. Its separately reported “selected agent” field may refer to another terminal and is not sufficient evidence of plain-shell focus. Distinguish a successful supported local navigation test from an actual physical M18 press; report which was performed. Foreground-window activation is an additional check only if the optional helper was selected.

Allow the device to sit idle, then repeat one nonintrusive selection after at least 80 seconds. This checks beyond the bridge's normal stream heartbeat/timeout intervals without forcing a remote disconnect. Confirm monitoring remains enabled and the status timestamp continues to advance. Keep verification bounded to the installation task; do not create an indefinite monitor.

Offline/stale metadata, replacement identities, stream reconnects and pending-click cancellation are covered by synthetic regressions. Do not sever a real connection, reset Herdr, close a terminal or type into a remote shell to exercise those cases. Selection does not manufacture agent-status evidence; UNKNOWN may legitimately remain UNKNOWN after navigation.

Lock blanking is unresolved on the tested Linux/GNOME setup despite OpenDeck's native sleep-on-lock option. Do not claim privacy from these displays. Any physical lock/unlock test or setting change requires the user's authorization; the installer neither changes lock policy nor performs that test.

## 6. Optional GNOME foreground activation

Skip this section for `select-only`. The optional extension declares **GNOME Shell 50** and requires native Wayland Herdr windows with app ID `herdr-app.desktop`. It runs inside GNOME Shell with window-inspection/activation privileges. Obtain explicit authorization for that trust change if it is not already granted. Do not broaden its compatibility list or weaken executable checks to make another desktop work.

Verify the actual session and the configured Python interpreter:

```sh
gnome-shell --version
printf '%s\n' "${XDG_SESSION_TYPE:-unknown}"
"$M18_PYTHON" -c 'from gi.repository import Gio, GLib; print("Gio/GLib available")'
```

The separate `herdr-m18-integration-focus@local.shell-extension.zip` is beside the OS archives in a build output directory, not inside the OS release folder. For the source-build path above it is under `$M18_BUILD`; for a downloaded release, obtain it and its trusted checksum separately. Set `M18_HELPER_ZIP` to its absolute path and `M18_HELPER_SHA256` to its trusted hash. For a reviewed local build, use the hash recorded in that build's `SHA256SUMS` to check that the reviewed bytes were retained.

```sh
printf '%s  %s\n' "$M18_HELPER_SHA256" "$M18_HELPER_ZIP" | sha256sum --check --strict -
```

Stop on mismatch. Inspect the archive's `metadata.json`, `extension.js` and `policy.js` before installation. Then, from the Linux release directory, configure the canonical executable binding:

```sh
node scripts/gnome.mjs configure --app "$M18_APP" --consent-shell-window-access --dry-run
node scripts/gnome.mjs configure --app "$M18_APP" --consent-shell-window-access
```

This creates a user-owned mode-0700 directory under the user's XDG config home, with a mode-0600 binding and receipt. It refuses an existing binding. It does not install or enable an extension. The binding path follows the user's `XDG_CONFIG_HOME`, independently of OpenDeck's `--config-dir`.

With the authorized, verified helper bytes:

```sh
gnome-extensions install "$M18_HELPER_ZIP"
gnome-extensions info herdr-m18-integration-focus@local
```

Inspect discovery before enabling. If the helper is not discovered, stop; an optional user-controlled logout/login may be needed. Do not log out automatically or force an overwrite. Once discovered:

```sh
gnome-extensions enable herdr-m18-integration-focus@local
gnome-extensions info herdr-m18-integration-focus@local
```

Verify the reported state and any errors. Use `--activation-mode gnome-shell-helper` in the **initial** plugin dry run and install. If select-only was already installed, use guarded rollback followed by an authorized reinstall; do not edit the runtime config or receipt. The helper uses a distinct UUID and does not replace the prototype extension.

Authorization combines a rotating same-user token with bounded process/liveness checks; tokens travel on stdin, not argv. It is not same-user isolation, constant-time JavaScript or a compositor sandbox. The helper refuses locked sessions, ambiguous targets and modal bypass. These bounds and remaining denial-of-service limits are documented in [SECURITY.md](docs/SECURITY.md).

To remove the optional helper, first stop the bridge or remove the helper-mode integration. Then, when authorized:

```sh
gnome-extensions disable herdr-m18-integration-focus@local
gnome-extensions uninstall herdr-m18-integration-focus@local
node scripts/gnome.mjs remove --dry-run
node scripts/gnome.mjs remove
```

The binding remover preserves a changed binding and does not disable/uninstall an extension itself. If a GNOME operation fails, preserve its error and check actual state before proceeding; do not assume removal succeeded.

## 7. Troubleshooting, rollback and recovery

| Symptom | Next check |
| --- | --- |
| `release.json` missing | Use the generated/extracted release wrapper, not raw source or the unconfigured import payload. |
| Plugin does not start | Check the OpenDeck GUI's Node PATH, executable access and logs. A successful terminal `node --version` is insufficient. |
| NAME ERROR or NAME LIMIT | Check the selected Python and native libraries; labels may also exceed explicit renderer limits. Do not install dependencies without authorization. |
| No sessions or OFFLINE | Check the existing local Herdr app/core and actual configured endpoint. Inspect local metadata; do not restart remote computers. |
| UNKNOWN but connected | This can be a quiet shell or pending lifecycle evidence. Test exact pane selection separately from status reporting. |
| Selected pane, window not raised | Expected in select-only. In helper mode check discovery, binding, native Wayland identity and helper errors; do not loosen policy. |
| Start times out or status seems stale | Inspect the current bridge process, timestamp and logs before another action. Avoid repeated blind reloads. |
| Hash/collision/changed-file refusal | Preserve files, receipt and journal. Determine whether this is an existing installation, user edit or interrupted transaction; do not bypass the check. |

For normal removal, stop monitoring if possible, select a different profile in OpenDeck, and close OpenDeck when authorized. Then, **from the retained release directory**, use the same configuration path:

```sh
sh install.sh rollback --config-dir "$M18_CONFIG" --dry-run
sh install.sh rollback --config-dir "$M18_CONFIG" --opendeck-closed
```

Rollback verifies owned plugin/profile hashes and refuses later edits or unexpected files. It archives the plugin, generated profile and receipt under `"$M18_CONFIG/herdr-m18-integration-state/removed-ID"`; it does not remove unrelated profiles or the optional GNOME helper. The archive can contain private runtime state. Keep it local and preserve the original release/receipt for inspection. This command removes a fresh installation; it is not an automatic downgrade or restore of an older version.

An interrupted transaction may leave `herdr-m18-integration-state/transaction.json`. Preserve it and the receipt/staging files. The same guarded rollback command performs recovery: it restores an uncommitted state or recognizes a committed one. A recovery result can leave a committed installation present; inspect the result before deciding whether a separate normal rollback is still required. Ambiguous or edited state is preserved for investigation. Never delete a journal to make installation pass.

## 8. Optional Pi reporting

This is separate from installing the bridge. Pi and its provider configuration must already exist, and launching it requires the user's authorization. The included adapter targets Pi 0.87.1 lifecycle hooks and reports state without reading prompts or output. It is loaded for one process, not installed globally.

Inside an existing Herdr terminal (TTY), from the extracted release directory:

```sh
node plugin/local.herdr.m18.integration.sdPlugin/pi-launch.mjs
```

From a source checkout root the path is `runtime/pi-launch.mjs`; after installation it is `"$M18_CONFIG/plugins/local.herdr.m18.integration.sdPlugin/pi-launch.mjs"`. The launcher invokes Pi with `--offline --extension` and a process-scoped reporting variable. `--offline` is not a guarantee against inference after the user launches or interacts with Pi. Do not run this command as an installation smoke test, and do not add credentials or provider configuration for this task.
