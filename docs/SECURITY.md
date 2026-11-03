# Security boundaries

The bridge is an ordinary process running as the current user. It is not a sandbox around Herdr or OpenDeck, and its files/tokens do not isolate it from another malicious process with the same user privileges. It adds no remote credentials, telemetry, network service or inference dependency. OpenDeck's loopback WebSocket and Herdr's local IPC remain existing same-user trust surfaces.

## Session selection and remote scope

Only a user button press invokes the local app's `agent.focus`. The plugin never types into a terminal, runs a remote command, opens a direct remote connection, or asks a remote core for `terminal.get`/`terminal.list`. Local mirrors are sufficient for its display. Remote aliases are routing labels; core ID, terminal ID and creation time define the session. Missing, stale, disconnected, replaced or ambiguous navigation targets fail closed. Pending selection also checks that the computer generation and exact live watch/creation identity survive every asynchronous read. Lifecycle evidence after reconnect controls the displayed status, independently of whether a verified existing pane can be selected. Image submission identity prevents a changed page from silently selecting its replacement before a new frame was sent.

Config executable paths are canonicalized, must refer to a file, and on Unix must be owned by the current user/root, executable, and not group/world writable. Platform workers receive paths or labels as bounded JSON on stdin. They do not interpolate text into a shell, PowerShell expression, Pango markup or AppleScript source. Normal installation defaults to selecting the tab only.

## Optional foreground activation

The macOS and Windows adapters are opt-in and untested off-host. They enumerate existing processes, match the configured executable, refuse ambiguity, capture process identity, attempt the normal OS foreground API and verify the same process/window afterward. The OS may deny activation. They do not launch a new app, simulate input, attach input threads, change foreground lock timeouts, use System Events, or request Accessibility access. Platform execution and identity edge cases still require native-host acceptance testing.

The GNOME helper is a separate, explicitly installed Shell extension, presently targeting GNOME 50/native Wayland. It can inspect and activate windows inside the compositor; installing it is a real trust decision. The normal plugin installer never installs or enables it. The independent namespace avoids overwriting the old prototype helper.

A private mode-0700 config directory and mode-0600 binding file contain the canonical expected Herdr executable. Missing, symlinked, unsafe-owner/mode or noncanonical bindings fail closed. The helper checks the running process's `/proc` executable, device/inode and start time, rejects zombie/deleted executable identities, filters verified native Wayland normal windows before ambiguity, refuses locked/greeter sessions and modal bypass, and verifies the original window/process after activation.

Both Activate and GetState require a 64-hex token. A cryptographically random lease is created only during explicitly enabled monitoring, rotated at Start, removed at Stop/shutdown and refreshed each second. The helper also verifies a live process and a monotonic lease age no greater than three seconds, so a stale file after SIGKILL is insufficient. File reads bind opened-stream ownership/mode/inode to the validated pathname. Token transport uses stdin rather than command-line arguments. Tokens are readable by this user and therefore are not same-user process isolation.

Authorization admission limits expensive helper work to one attempt per 100 ms; activation is single-flight with a 250 ms cooldown and bounded pending cleanup. Malformed/unauthenticated bus floods can still consume dispatch work in the compositor. JavaScript is not guaranteed constant-time, and this design does not claim a GNOME extension sandbox or complete denial-of-service protection. Ordinary Stop revokes immediately; if removal fails while the process remains alive, an already-issued lease can survive for its remaining three-second lifetime.

## Files, installation and privacy

The package manifest pins reviewed payload bytes. A checksum must be obtained through a trusted channel; a hash copied beside an attacker-modified archive alone does not establish authenticity. Packages are not signed. The installer refuses collisions, does not overwrite unrelated profiles, and journals scoped installation/removal for recovery. Read the installation guide before rollback; preserve receipts/backups and stop if managed files were independently edited.

Generated status contains labels, session identifiers and local paths. It is local diagnostic data, not telemetry, and must not be committed or included in a bug report without review. The repository/build allowlists exclude diagnostics, user configs, receipts, backups, tokens and personal test results. No current user deployment data is needed to build.

OpenDeck's native sleep-on-lock feature is outside this plugin's rendering authority. The known Linux/GNOME physical failure is unresolved. Other profiles/device plugins can control the display. Do not treat these buttons as confidential until your own lock test confirms blanking; this repository neither changes lock policy nor claims to provide a complete lock-screen privacy barrier.
