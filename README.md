# Herdr M18 integration

An OpenDeck plugin that turns a VSDInside/Mirabox M18 into a dashboard for Herdr. See what your local and remote agents are doing, then press a key to select that terminal in Herdr. Plain shells work too.

![Illustrated M18 with agents running a simulation and a build, a finished test, a proof awaiting input, and a failed lint job](docs/m18-agent-dashboard.svg)

*Example layout, not a screenshot. The M18 displays agents running in Herdr; it does not run them itself.*

## Install

[macOS](INSTALL-MACOS.md) · [Linux](INSTALL-LINUX.md) · [Windows (experimental)](docs/INSTALL.md#windows-bootstrap)

You’ll need **Node.js 22+**, **Herdr with its local core**, and **OpenDeck with the separate M18 device plugin**. Linux also needs Python 3 and Pango/Cairo. Follow the guide for your OS and use its release installer; importing the OpenDeck plugin alone is not enough. Windows packages build, but native operation and hardware are untested. See [platform notes](docs/PLATFORMS.md) for what’s been verified.

## Use

- Each page shows up to 15 sessions. Use the arrow keys to change pages.
- **DONE** means the agent finished responding, not that its task succeeded. The check stays until you press its key, or on macOS until you focus that exact pane in Herdr. **UNKNOWN** means status is unavailable.
- Keys select the terminal inside Herdr by default. [Window raising](docs/INSTALL.md#operation-and-removal) is optional; on Linux see the [GNOME setup](INSTALL-LINUX.md#6-optional-gnome-foreground-activation). [Platform notes](docs/PLATFORMS.md) explain screen-lock limitations.

## Build from source

```sh
npm test
npm run build
```

The build writes platform archives and checksums to `dist/`. See [build details](docs/BUILD.md), [architecture](docs/ARCHITECTURE.md), and [security notes](docs/SECURITY.md). No project license has been selected; see [licensing](LICENSE-PENDING.md) and [third-party notices](THIRD_PARTY_NOTICES.md) before redistributing.
