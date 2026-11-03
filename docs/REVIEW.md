# Standalone repository review

Status: **final independent review PASS; standalone repository and five offline installable artifacts complete**. No live installation, dependency installation, publication, remote-host action, automatic focus action, lock or power change occurred.

## Scope and separation

This repository extracts the existing M18/Herdr integration into a self-contained source tree and reproducible installable archives. It preserves local and locally mirrored remote sessions, identity-safe selection, lifecycle states, bounded animation, measured full-label scrolling, 15-slot pagination, centered empty tiles and the larger upper-left body connection indicator. Optional native foreground activation is separated from session selection. Platform support is stated according to implemented contracts and available validation, never inferred from an archive filename.

The requested Astra Extra High orchestrator (`/root/astra_orchestrator`) owns this review journal and final integration. Runtime writer `/root/astra_orchestrator/writer` owns runtime, platform adapters and core documentation; separate writer `/root/astra_orchestrator/packaging_writer` owns build/install/rollback tools, packaging tests, CI and release metadata. Adversarial reviewer `/root/astra_orchestrator/reviewer` owns only independent tests and findings and never fixes implementation code. The parent performed independent primary-source research and final artifact/privacy/repository checks.

Before work, the destination did not exist. A read-only baseline of 379 prototype and installed files, including modes, was retained outside repository contents for final preservation verification. No private runtime configuration, device identity, computer address, session name, receipt, log or backup is intentionally copied into the repository. At the initial packaging handoff, the local Git repository had no remote or commits; publication remains with the owner.

## Initial implementation contract

- New plugin UUID `local.herdr.m18.integration` avoids implicit replacement of the working prototype.
- Flat OpenDeck runtime payload with `plugin.mjs` as the entry point; Node 22 or newer is a prerequisite, with no bundled Node or installed npm dependencies.
- Generated current-user configuration and a separately owned Integration profile; no automatic profile selection, monitoring start or login autostart.
- Session selection is the default. Linux GNOME foreground activation requires a separate explicit helper installation, private canonical executable configuration and reviewed-artifact verification.
- Linux-only process/lease mechanisms are platform-gated. Native Windows/macOS activation and label workers require honest off-host validation labels and supported API use, without input injection or foreground-policy bypasses.
- Deterministic build archives and payload hashes; install dry-run, prerequisite checks, collision refusal, bounded ownership receipts and guarded rollback/uninstall.
- No new license grant is chosen for the owner's source. License status and any third-party attribution are explicit; third-party binaries are not bundled.

## Initial risks under review

Measured Unicode text must use the same native shaping/font for measurement and drawing; character counts are not sufficient. Windows/macOS cannot inherit Linux `/proc`, Unix-socket, permission or executable-path assumptions. Existing upstream Herdr availability and IPC support must be verified before claiming a platform works. GNOME executable binding must fail closed without a usable canonical configuration, and tokens must not appear in process arguments. Install paths, rollback ownership, archive contents, generated configuration and privacy scans require independent tests. Native OpenDeck sleep-on-lock limitations remain documented; this package does not fix the previously observed Linux lock-blanking failure.

## Round 1: implementation review

Early privacy inspection found no personal path, name or session matches in the new runtime/scripts/tests examined so far. This is an intermediate result, not final release approval. The reviewer identified a concrete recovery gap in the first installer: rollback lacked a durable journal, so interruption after moving the plugin could strand the canonical installation and a later receipt move could lose its recovery entry point. The packaging writer received the finding and an independent fault-injection reproduction is being added. Review verdict at this point is **correction required**; no live installer was run.

Pinned upstream source confirms the portable IPC contract: Windows core uses named pipes compatible with Node IPC; the app's own command channel is handled by its CLI. Linux/macOS core paths use the configured socket override or runtime directory, falling back to the session state directory. `hc connect` is intentionally avoided because it can start a core. Upstream Herdr publishes supported-platform releases, while the external M18 driver separately describes macOS as best effort and Windows as untested. Those limits remain distinct from this repository's own off-host validation status.

Further early findings were concrete and corrected by the responsible writers: the public test runner initially missed one test filename convention and used a Node 25 flag incompatible with the declared Node 22 minimum; endpoint validation needed upstream control-character and override-order semantics; the privacy checker itself contained host-specific guard literals, which were replaced by dynamic/generic checks. The parent independently confirmed OpenDeck reload and message CLI commands return before asynchronous completion, requiring bounded new-instance/readiness and manual Start acknowledgment rather than assuming command success means readiness.

The independent reviewer subsequently passed 16 focused contracts, including three interrupted-removal stages, ownership/recovery-path validation, test discovery, endpoint behavior, and the optional GNOME executable binding. Binding tests cover absent, unsafe, symlinked, wrong-owner/mode and malformed configuration plus fail-closed canonical executable matching. Native off-host worker tests remain invocation/result contracts only, not actual Windows/macOS execution. Final build/archive/Start tests and frozen review are still pending.

## Correction rounds and final verdict

Further adversarial checks reproduced a tampered receipt identifier escaping its archive path; the packaging writer added anchored validation before mutation, and the reproduction passed. Documentation was corrected to distinguish source-checkout commands from extracted-release/installed Pi paths and to place the Herdr terminal requirement beside the Pi command. All temporary test state moved under ignored `.work/` after the first combined run exposed a concurrent privacy-scan race; the public scanner was not weakened.

The next frozen candidate passed all 69 tests and independent reproducibility checks. Before handoff, the packaging writer identified one final cross-host contract error: Unix default paths used the host path implementation when simulated from Windows. Two Unix branches were changed to `path.posix.join`. The reviewer checked the exact small diff, two relevant tests and four Windows-host path simulations. The complete public suite then passed again and the OS archives were rebuilt. Native plugin/helper payloads were unchanged.

**Final verdict: PASS, no blocking implementation findings.** The public `npm test` command passed **69/69 with zero skips**: 42 runtime, eight packaging and 19 independent tests. This includes an actual-plugin 31-session synthetic IPC fixture, measured Linux rendering, remote identity/offline behavior, activation contracts, ownership/tamper checks, asynchronous Start acknowledgment and interrupted installation/removal recovery. Host tests used Node 25 on Linux. A scoped offline-test execution was needed for process/Unix-socket fixtures under the execution environment's sandbox; no security check was relaxed and no live application control was used.

The reviewer independently rebuilt the frozen source and matched all five final artifact hashes. The parent separately verified archive CRCs, unique/safe relative paths, expected root layouts, public source/archive privacy scans and checksums. The extracted Linux shell bootstrap also completed a read-only doctor smoke against a deliberately absent fixture configuration, reporting no mutations. JavaScript syntax and Python source compilation passed. CI is supplied for future Node 22 and platform-contract validation but was not run remotely.

| Final artifact | SHA256 |
|---|---|
| `herdr-m18-integration-0.1.0-linux.zip` | `555dcfb61e3a5acaf92d5fbff8bcee02fa8c745a482ee4e67e599d13168c50d0` |
| `herdr-m18-integration-0.1.0-macos.zip` | `c01f287c42ab3db6a245b91d5903ab2344689efddfc14754afb9fff5a9fde22e` |
| `herdr-m18-integration-0.1.0-windows.zip` | `4afb73deeece6b10d4ff1d61f658f78adffb1d26588ad48dbebbb1115bedf141` |
| `herdr-m18-integration-0.1.0.streamDeckPlugin` | `84b7c30507cc16cf5d293fe690270707304347609274772c8a7c66b1f9ce2de2` |
| `herdr-m18-integration-focus@local.shell-extension.zip` | `e4f9f8b4246f5fcd985698de549aff0d7f576a2f176a11c671ef19156b5f2114` |

The final packaging preservation check found all 379 original prototype/installed baseline files and modes unchanged. At that handoff, Git was initialized on `main` with no remote or commits. Generated packages are available under ignored `dist/`; test scratch is ignored and removed before handoff. No personal runtime data, backups, credentials or third-party binaries are included in the public source/packages. License choice remains with the owner; no new redistribution grant was invented.

## Validation boundaries

- Linux: builds, synthetic IPC/runtime, native text rendering, installer/rollback fixtures and extracted-bootstrap doctor smoke passed. This new installation and GNOME namespace were not installed or enabled live.
- Windows/macOS: archives, path/package contracts and native-worker invocation/result contracts exist; actual native rendering, foreground behavior and M18 operation remain **UNTESTED**. The upstream M18 driver's separate off-Linux caveats still apply.
- Node 22 is the declared minimum and CI target; actual Node 22 execution was not available on the Node 25 host. The incompatible test-runner flag was removed.
- Native foreground requests can be denied by OS policy; no input injection, accessibility/security policy changes or claimed guaranteed foregrounding are used.
- GNOME helper compatibility remains Shell 50 only, with explicit separate consent and artifact verification. Same-user authorization is not process isolation.
- Packages are unsigned and project licensing is pending. No publishing occurred. The existing physical Linux sleep-on-lock failure remains unresolved and is not claimed fixed by packaging.

## 0.1.1 navigation correction — reviewed packages; prototype deployment

An observed outage or repeated manual Start can leave a quiet online remote shell behind the status-evidence barrier. Version 0.1.1 separates navigation from task-status evidence: the shell may remain UNKNOWN while its existing local app pane is selectable after fresh machine ownership, app membership and live mirror identity checks. Pending selection is canceled if the machine generation, visible watch object, watch generation or terminal creation identity changes. Offline/stale metadata and removed/replaced/disconnected watches remain blocked. No direct remote polling or remote command is added, and successful selection does not prove task success or remote end-to-end freshness.

Strictly separate writer/reviewer cycles found and corrected stale-watch and same-object reconnect races before freeze. The final public portable suite passed **80/80**, the paired prototype/portable independent navigation suite passed **16/16**, and six isolated deployment transaction fixtures passed. Current Herdr app 0.1.12 source confirmed the existing `agent.focus` API supports plain live terminals; expected tab/focused-pane identity is the navigation check, not the separate displayed-agent field. The renderer, core/pager policies, native activation workers and GNOME security files are unchanged. Portable plugin SHA256 is `6d48c1e02a630bb1d3a288c20eced95926e1323fab3dfd48f70bef3bac456fe4`.

Final 0.1.1 artifact pins:

| Artifact | SHA256 |
|---|---|
| `herdr-m18-integration-0.1.1-linux.zip` | `998019ed20c1ce0d00487a46fb41ba21c5ca8d71251634a5eb1c4e4c4fb9fd77` |
| `herdr-m18-integration-0.1.1-macos.zip` | `f6ee78ef0cc71385687683adef5c04f3a0ccfa9e881cfc839921716f32b08e80` |
| `herdr-m18-integration-0.1.1-windows.zip` | `a67cec99aa1c512bb1c1040f465700c5a62a07e8d47221aa100ab8477d277105` |
| `herdr-m18-integration-0.1.1.streamDeckPlugin` | `1f4ffc7b2324137fba149a811738531662c25255e4f783ce692a4032cca238fc` |
| Optional GNOME helper, unchanged | `e4f9f8b4246f5fcd985698de549aff0d7f576a2f176a11c671ef19156b5f2114` |

The reviewer verified exact packaged source and both the 0.1.1 and preserved 0.1.0 checksums. The orchestrator verified all five artifacts in each versioned checksum manifest again after prototype deployment; no rebuild or artifact change occurred. A diagnostic manual Start on the old installed prototype activated its existing remote evidence gate and temporarily blocked more remote M18 tiles. Deployment was paused while the parent recovered by reloading the unchanged original bridge, then verified the existing remote shell and agent routes with synthetic local OpenDeck events. No candidate source caused that incident, no remote connection was reset and no remote command ran. The user subsequently authorized continuation and observation only until task completion.

The parent deployed the reviewed one-file prototype fix at 00:06:45 UTC on 2026-11-03, verified its loaded hash and successful transaction, and retained a rollback backup. At 00:08:46 UTC, repeated manual Start followed by supported synthetic OpenDeck presses selected the expected tab and pane for remote plain, remote agent, local plain and local agent terminals. At 00:10:57 UTC, 131.0 seconds later, the quiet remote shell remained live and unreported with an UNKNOWN tile, yet selected its exact expected tab and pane again. The independent preservation check found that only the installed prototype plugin and its managed hash in the activation receipt changed; all other 44 baseline files and modes, including profiles, settings, security files and frozen artifacts, were unchanged.

Bounded observation finished at 00:12:26 UTC after 268.07 seconds and 134 samples, with a stable bridge process, zero observer/runtime issues and no errors in the postdeployment log review. The observer stopped cleanly; normal bridge monitoring remains enabled and no recurring monitoring was created. No rollback was needed. These portable packages have not been installed; native Windows/macOS and physical M18 button validation remain unperformed. This incident/deployment record is documentation only and does not alter or rebuild the reviewed artifacts.

### Subsequent user acceptance and source checkpoint

On 2026-11-03, the user subsequently confirmed the deployed remote-terminal navigation fix works with the physical M18, then requested a local Git commit of the latest maintained source. That physical confirmation applies to the existing Linux prototype installation; the portable installation and native Windows/macOS validation remain outstanding. The source checkpoint includes the reviewed 0.1.1 fix, documentation, tests and build/install scripts. Generated packages, temporary test state, installed configuration, credentials, logs and backups remain excluded. No remote or publication was requested.
