# Platform support and acceptance matrix

| Capability | Linux | macOS | Windows |
| --- | --- | --- | --- |
| Bootstrap archive and payload hashes | Built and fixture-tested on Linux | Built; host-independent contracts tested | Built; host-independent contracts tested |
| Node runtime, paging, identity, remote mirror policy | Offline Linux tests pass | Active on Apple Silicon with OpenDeck 2.14.3 | Experimental; native execution untested |
| Local core transport | Unix socket, synthetic socket tests pass | Unix socket, local Herdr API and live terminal discovery verified | Named pipe from pinned Herdr source, native-host untested |
| Header rendering | Python ctypes with installed Pango/Cairo, real raster tests pass | JXA/AppKit worker, native nonblank Unicode PNG smoke test passed | Windows PowerShell/System.Drawing worker, untested |
| Foreground activation | Optional GNOME 50/native Wayland helper; new namespace not installed here | NSRunningApplication adapter; foreground query verified, physical key-to-focus acceptance pending | SetForegroundWindow adapter, untested; OS can deny |
| M18/device/hardware | No hardware actions during source unification | Device identified and active profile verified; full physical acceptance pending | Untested |
| Lock blanking | Native OpenDeck setting has known unresolved GNOME physical failure | Native OpenDeck behavior must be physically tested | Native OpenDeck behavior must be physically tested |

The parent prototype's physical Linux success does not substitute for installing and testing this new plugin identity. No Windows native validation, signing, notarization, publication or GitHub CI execution is claimed.

## Prerequisites

All platforms require Node.js 22+, an existing Herdr app/core, OpenDeck and the M18 device plugin. They are external prerequisites, not redistributed dependencies. On macOS the bootstrap pins the Node executable it is running under; on Linux and Windows OpenDeck must find Node on its process PATH. Start Herdr yourself before enabling monitoring. The plugin never installs a provider or starts a model.

Linux additionally needs Python 3 and system `pango-1.0`, `pangocairo-1.0`, `cairo`, `gobject-2.0` and GLib libraries. Python GI is needed only by the optional D-Bus activation client. The renderer uses ctypes and does not require Pycairo/GI Cairo. The optional Shell helper currently declares GNOME 50 and only accepts native Wayland Herdr windows with app ID `herdr-app.desktop` and a securely configured canonical executable.

macOS uses installed `/usr/bin/osascript` with JXA/Foundation/AppKit for text and optional activation; it does not use Python or System Events. Windows uses its installed Windows PowerShell and .NET System.Drawing; script policy must permit these reviewed scripts. The project deliberately does not add `ExecutionPolicy Bypass` or change persistent policy. Enterprise policy/signature requirements may therefore be an installation blocker to resolve with the machine owner.

## Pinned transport and API evidence

Herdr core 0.1.16 uses Windows named pipes, compatible with Node's local IPC. Its default is `\\.\pipe\herdr-core-<ASCII-alphanumeric USERNAME>-<session>.sock`; an explicit HC_SOCKET/custom config endpoint may override it. Unix uses XDG_RUNTIME_DIR, else an existing `/run/user/<uid>`, else its state directory. See [Windows implementation](https://github.com/herdrdev/herdr-core/blob/v0.1.16/crates/herdr-core/src/platform/windows.rs), [Unix implementation](https://github.com/herdrdev/herdr-core/blob/v0.1.16/crates/herdr-core/src/platform/unix.rs), and [path/session rules](https://github.com/herdrdev/herdr-core/blob/v0.1.16/crates/herdr-core/src/paths.rs). The app CLI handles its own separate control transport.

OpenDeck 2.14.2 recognizes `.js/.mjs/.cjs` CodePath entries and launches system Node; macOS uses the native executable dispatch for the packaged shell launcher; `.streamDeckPlugin` is a ZIP rooted at the plugin directory. The bootstrap archive additionally configures user-specific paths and a new profile; importing the unconfigured plugin alone is insufficient. [OpenDeck source](https://github.com/nekename/OpenDeck/tree/v2.14.2/src-tauri/src/plugins).

Windows measurement uses the same GenericTypographic StringFormat and anti-alias mode for measurement/drawing, avoiding a character-count estimate. [Graphics.MeasureString documentation](https://learn.microsoft.com/en-us/dotnet/api/system.drawing.graphics.measurestring?view=netframework-4.8). Apple uses AppKit NSString measurement and drawing into NSImage, then writes PNG output. [NSBitmapImageRep](https://developer.apple.com/documentation/appkit/nsbitmapimagerep?language=objc).

Foreground attempts follow [SetForegroundWindow](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setforegroundwindow) and [NSRunningApplication](https://developer.apple.com/documentation/appkit/nsrunningapplication?language=objc). Successful session selection does not imply that the operating system granted foreground activation.

Upstream M18 device plugin v0.2.0 publishes platform artifacts but describes Linux as primary, macOS as best-effort and Windows as untested. Our host validation is separate from upstream's claims. [M18 README](https://github.com/ibanks42/opendeck-m18/blob/v0.2.0/README.md).

## Before a public release

On each target OS/architecture, install into a fresh profile, check GUI Node PATH and local IPC, verify Unicode/RTL/emoji strips and all captions at native 64px, test manual Start/Stop and reconnect, check exact session focus during fast paging/renames, and perform a user-controlled lock/unlock test. Test remote state with an explicitly chosen harmless session; never infer reporting support from a provider name. Validate install refusal/recovery/uninstall on disposable profiles. Windows script signing/policy and macOS distribution signing/notarization remain release decisions for the owner.
