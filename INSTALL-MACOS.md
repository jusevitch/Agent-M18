# Install Herdr M18 on macOS

## 1. Check prerequisites

You need Node.js 22 or later, Herdr with a running local core, and OpenDeck with its separate M18 device plugin. Proceed once OpenDeck recognizes your connected M18. This project does not install those prerequisites, change macOS permissions, or require `sudo`. The integration has been tested on Apple Silicon; Intel hardware has not been verified.

## 2. Prepare the macOS release

The source checkout does not have an `install.sh` at its root. From the folder containing `package.json`, run:

```sh
node --version
npm run build
cd dist/releases/herdr-m18-integration-0.1.5-macos
```

If you received a ZIP instead, compare `shasum -a 256 herdr-m18-integration-0.1.5-macos.zip` with the checksum from your trusted source, then unzip and enter the extracted folder. In either case, run the commands below from the release folder that contains `install.sh`.

## 3. Check and install

Use the actual Herdr executable path if your app is elsewhere:

```sh
HERDR_APP=/Applications/Herdr.app/Contents/MacOS/Herdr
sh install.sh doctor --app "$HERDR_APP"
sh install.sh install --app "$HERDR_APP" --dry-run
```

If the dry run succeeds, quit OpenDeck normally (not just its window), then install:

```sh
sh install.sh install --app "$HERDR_APP" --opendeck-closed
```

This is for a **fresh install**. If the plugin/profile already exists, do not delete it or force a reinstall. The installer refuses collisions and is not an updater. For a custom OpenDeck config directory or Herdr core socket, see the [platform notes](docs/INSTALL.md) before proceeding.

## 4. Start and verify

Open Herdr and OpenDeck again. The following example detects a standard or per-user OpenDeck installation. If both exist, use the executable for the copy you opened.

```sh
OPENDECK="/Applications/OpenDeck.app/Contents/MacOS/opendeck"
[ -x "$OPENDECK" ] || OPENDECK="$HOME/Applications/OpenDeck.app/Contents/MacOS/opendeck"
sh install.sh start --opendeck "$OPENDECK"
sh install.sh status
```

Start switches the M18 to **Herdr Integration**. Check that the keys reflect your current Herdr sessions; press a session key to verify that it selects the matching terminal. The default selects inside Herdr without raising its window. See the [platform notes](docs/INSTALL.md#operation-and-removal) for optional foreground activation, stopping, and safe removal.

The installer records the absolute Node path so OpenDeck can find it even when launched from Finder. Keep that Node installation in place; if moving or replacing it, see the [platform notes](docs/INSTALL.md) first.
