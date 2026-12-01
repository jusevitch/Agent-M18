# External dependencies and attribution

The integration communicates with independently installed **OpenDeck**, the **OpenDeck M18 device plugin**, **Herdr app/core**, and **Node.js**. It uses platform text and window APIs through separately installed system software. These projects are not bundled or relicensed here.

- OpenDeck: https://github.com/nekename/OpenDeck
- OpenDeck M18 plugin: https://github.com/ibanks42/opendeck-m18
- Node.js: https://nodejs.org/
- Linux label rendering uses the system Pango, Cairo, GLib and font libraries through Python's standard library; no font or library binary is copied.
- macOS rendering uses the operating system's AppKit framework.
- Windows rendering uses the operating system's .NET/System.Drawing facilities where available.

SVG icons and project source are included as integration assets, not copied third-party binaries. Product names identify interoperability targets and do not imply endorsement. The integration is licensed under the [MIT License](LICENSE); external projects retain their own licenses.
