# Herdr M18 integration

This OpenDeck plugin puts Herdr terminals on the VSDInside/Mirabox M18. Each key shows a terminal's space and tab name, its reported state, and whether it belongs to a remote computer. Pressing the key selects that existing terminal in the local Herdr app. Plain shells are selectable too; an AI agent is not required.

**For Linux installation, follow [INSTALL.md](INSTALL.md).** It is a step-by-step runbook for people and agents, including verification, optional foreground activation, and removal. [Other-platform notes](docs/INSTALL.md) cover macOS and the experimental Windows build.

## Display and navigation

The profile contains fifteen session keys per page, previous/next controls at the bottom corners, and an unused center key. Sessions sort by space name, then terminal name (or tab name), with stable identity breaking ties. Names use case-sensitive Unicode ordering; digits are sorted as text.

Artwork is rendered at 64 × 64 pixels. Long space/tab names scroll continuously; short names stay still. Remote terminals have a connected or offline badge below the header, in the upper-left of the body. Unused slots show a single centered `EMPTY`. Animation shares a bounded output budget of at most 75 image submissions per second; physical display timing also depends on OpenDeck and the device.

WORKING, DONE, NEEDS YOU, ERROR and IDLE reflect reported lifecycle state. UNKNOWN means the integration lacks sufficient status evidence. DONE means a response finished, not that the task succeeded. On the M18, DONE remains visible through idle until its key is pressed. On macOS it also clears when that exact pane is focused in foreground Herdr. New work and attention states take priority.

Remote information comes from the local Herdr core's existing mirrors and cached connection metadata. The plugin does not establish remote connections, send terminal input, or run commands on a remote host. After an observed outage, a quiet terminal may remain UNKNOWN until new mirrored evidence arrives. Navigation is separate: the terminal remains selectable when fresh local connection, app-pane and terminal-identity checks pass. Offline, stale, removed or replaced targets are refused. See [architecture](docs/ARCHITECTURE.md) for the checks and their limits.

## Requirements and validation

The integration requires an existing Herdr app/core, OpenDeck, the separate M18 device plugin, and Node.js 22 or later. Linux text rendering also requires Python 3 and system Pango/Cairo libraries. The repository has no npm dependencies and does not bundle or install these prerequisites.

| Evidence | Scope |
| --- | --- |
| Linux development and tests | Ubuntu 26.04.1 LTS, x86_64, GNOME 50.1; tests run with Node 25.2.1 |
| Protocol and package references | Herdr app 0.1.21 / core 0.1.26, OpenDeck 2.14.2, M18 device plugin 0.2.0 |
| Later navigation check | Herdr app 0.1.22, including existing remote plain shells |
| Physical use | The maintained Linux prototype was used with an M18; the portable package's separate plugin identity has not been installed and physically accepted on the development machine |
| macOS | Apple Silicon: bootstrap, native labels, active OpenDeck profile, and Herdr API verified on the Mac Studio. Hardware focus and reconnect need additional testing. |
| Windows | Experimental: shared runtime and build contracts; native installation, named pipe, renderer, focus and hardware need validation. |

These version records describe the evidence, not a guarantee for every later release. [Platform notes](docs/PLATFORMS.md) identify the remaining acceptance work.

## Build from source

From a source checkout root—the directory containing `package.json`—run:

```sh
npm test
npm run build
```

Tests use synthetic app/core/OpenDeck fixtures and do not operate the user's terminals or run inference. The build writes OS archives, an OpenDeck import payload, a separate optional GNOME helper ZIP, and checksums into ignored `dist/`. Rebuilding overwrites outputs with the same names; preserve an earlier reviewed release if you need its exact bytes. The [Linux runbook](INSTALL.md#2-prepare-a-verified-release) also shows how to build into a fresh temporary directory.

Use the generated OS release wrapper for installation. A raw source checkout has no `release.json`, and importing `.streamDeckPlugin` alone does not create the required user configuration or profile. See [build details](docs/BUILD.md).

## Activation, reporting and privacy

The default `select-only` mode selects the terminal inside Herdr. Raising the Herdr window is optional. Linux uses a separately installed GNOME 50/native Wayland helper that requires explicit permission to inspect and activate windows. It is not a sandbox or isolation from other processes running as the same user. The normal installer never installs or enables that helper. macOS and Windows native activation may be refused by OS focus policy; no OS permissions are changed.

An optional Pi reporter maps Pi lifecycle hooks to Herdr status for one explicitly launched process. It requires an existing Herdr terminal and an independently installed/configured Pi. Installation and tests do not launch Pi. Invoking the launcher does start Pi; its `--offline` flag is not a promise that later user interaction cannot run inference. See [Pi reporting](INSTALL.md#8-optional-pi-reporting).

Runtime diagnostics contain local labels, identifiers and paths. Keep them private and out of Git. The integration has no telemetry. [Security notes](docs/SECURITY.md) describe the local IPC and executable-identity boundaries.

Screen-lock blanking depends on OpenDeck's native device behavior. A Linux/GNOME physical test failed despite the sleep-on-lock setting being enabled; that limitation remains unresolved. Do not rely on the keys to conceal information while locked without testing your own setup.

The owner has not selected a project license. See [LICENSE-PENDING.md](LICENSE-PENDING.md) and [third-party notices](THIRD_PARTY_NOTICES.md) before redistribution.

For private repository setup and the pre-publication checklist, see [GitHub handoff](docs/GITHUB.md).
