# Architecture

OpenDeck launches `plugin.mjs` directly with system Node.js. The plugin registers the new `local.herdr.m18.integration.sdPlugin` identity, waits for manual Start, reads the selected profile, and binds at most fifteen visible session keys. Existing prototype UUIDs and profiles are not migrated implicitly.

## Data flow

1. The local Herdr app executable supplies its cached `ls` tree. Its CLI performs the final `agent.focus` operation only after a user keypress passes identity checks.
2. The local core socket supplies local terminal records, cached `machine.list` metadata, and mirrored remote snapshots/events. Windows uses Herdr core's named pipe; Linux/macOS use Unix sockets. `hc connect` is not used, so the bridge does not auto-start a core.
3. Remote targets retain permanent core ID, terminal ID and creation epoch. The current computer alias is a route, never identity. A stale app layout cannot transfer an old session to a different core that reused its alias.
4. Pure model/pager functions derive state, sort order and pages. A shared scheduler sends bounded latest artwork to OpenDeck. Label strips are measured and drawn once by the same platform text engine, then clipped and translated inside SVG.

A button may select only the identity represented by its last successfully submitted image and the current visible slot. The checks repeat after asynchronous app/mirror/metadata reads. This is a submission guarantee: OpenDeck/M18 do not acknowledge when pixels physically reach the LCD.

## Remote freshness and lifecycle

Computer metadata is polled on the one-second timer, with additional discovery and focus checks. Each request has a 1.5-second timeout; records become stale after 2.5 seconds. Nonconnected, invalid, missing or stale metadata makes known remote sessions OFFLINE even if mirrored status remains green. Local sessions are isolated from remote metadata failures.

An observed outage creates a generation barrier. Reconnection shows UNKNOWN with a connected badge until meaningful post-barrier local mirrored evidence for that terminal arrives. This status-evidence barrier does not prohibit navigation: a live existing pane can be selected after fresh local app, mirror identity and online-computer checks, even without an AI agent. A connection-generation change or removed/replaced/disconnected watch during those checks cancels the pending click. An unchanged snapshot, alias-only change, old response or guessed delay cannot clear the barrier. A quiet session can stay UNKNOWN indefinitely. First launch while metadata already says connected uses the available local mirror; an outage wholly between polls cannot be observed. These are local-cache guarantees, not proof of remote end-to-end synchronization.

Only native reported lifecycle data is used. DONE means a response settled, not that the work was correct. New work, blocked/error, idle, unknown or disconnected state supersedes it. Pi's optional reporter maps explicit settlement outcomes and nested prompt hooks; other agents need their own supported reporting integration.

## Rendering and resource limits

Artwork is native 64 × 64. Header text uses a 58-pixel viewport and a 16-pixel loop gap at 12 pixels/second. The Linux font is 10-pixel DejaVu Sans Bold; macOS uses native bold system font and Windows Segoe UI Bold. Measurement and rasterization use the same font/layout engine on each platform. Header raster height is at most 15 pixels. An unsupported label produces an explicit NAME LIMIT/NAME ERROR display rather than silently shortened text.

One monotonic timer wakes at 100 ms deadlines; early wakes wait and late wakes never replay a backlog. At most eight frames are attempted per pass and fifteen in every rolling 200 ms: a maximum of 75 submissions/second. Semantic/identity updates take priority over animation. Five animated keys can reach roughly 10 fps; fifteen share about 5 fps. Working-spinner steps remain 200 ms. USB/device cadence is separate and has no hardware acknowledgement.

The bridge rejects image messages above 96 KiB and waits when the WebSocket buffer reaches 256 KiB. It stores current state, not a frame queue. Only the fifteen visible session subscriptions are long-lived. Discovery permits four concurrent short local snapshot reads; each visible watch can have one coalesced refresh. Remote refresh reads are local `events.subscribe` snapshots and close after a reply or a three-second timeout. Therefore fifteen is not a limit on all transient sockets.

Label work has a maximum of fifteen labels per batch, 8,192 UTF-8 bytes per label, raw raster bounds 32,768 × 32, output PNG at most 16 KiB, a five-second child timeout and a 2 MiB combined child-output limit. A bounded cache stores 128 entries / 4 MiB of accounted label and base64-PNG bytes plus entry allowance; this is not a total process-memory limit. One child renders a cache miss batch, never an animation frame. Stop/disconnect cancels pending work and invalidates stale callbacks; transient renderer errors retry after an explicit lifecycle restart.

## Installation/runtime contract

`runtime/files.json` is the explicit public payload allowlist. Build tools add the OpenDeck manifest/artwork and hash every packaged file. Installers generate private schema-1 `runtime-config.json` containing canonical `app`, local `coreSocket`, `device`, absolute `deviceProfile`, and an activation mode. Linux may specify its existing Python executable. The default mode is `select-only`.

`runtime-status.json` reports a random `instanceId` for each bridge launch, launch time, enabled state, selected profile and loaded file hashes. Startup tools verify a fresh instance and expected hashes before reporting success. Generated diagnostics, receipts, backups, page state and configuration are not repository inputs.

The default endpoint resolver follows pinned Herdr core 0.1.16 rules. `HC_SOCKET` wins after session-name validation; `HC_SESSION` defaults to `default`. A custom `socket` in Herdr's `config.toml` must be supplied explicitly to installation via `--core-socket`. The resolver does not parse TOML or silently start a core.
