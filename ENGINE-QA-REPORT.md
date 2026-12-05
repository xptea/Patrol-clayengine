# Clay engine QA report · Patrol multiplayer on Windows

**Test scope** — Clay 0.3.1 stable on Windows x64. Patrol builds 1.5.5 and 1.5.6, with earlier lobby tests included where they explain a failure. Tests used a native Windows player, a 30 Hz Clay server, up to two concurrent human clients in the verified scenarios, and a Linux VPS running an frp UDP relay. The automated flight tests used loopback. The public relay smoke tests used two client processes on one Windows PC. No machine-specific path, relay secret, or personal account is required to reproduce the engine issues below.

**Release blocker for the requested UX** — Patrol 1.5.6 still exits its menu process and displays a second native window for multiplayer. The user explicitly requires the original window to stay open. The package connects successfully in the tested setup, but the transition fails that requirement. The most impactful engine change is an API to join and leave a multiplayer session from a running native game.

## What went well

| Check | Result and evidence |
| --- | --- |
| Native lobby on loopback | Two clients joined one server as distinct pilots. Host map and aircraft selections reached the appropriate clients. The host could start and end the shared round. Guest restrictions were exercised in the lobby button test. |
| Native lobby through a public relay | The host and guest both reached the packaged lobby through the tested topology. The host opened a local Clay server and forwarded its UDP endpoint through frp. The guest connected to the VPS endpoint and appeared as a separate pilot. This tested public routing from the same PC as the host. |
| Reliable and unreliable remotes | Reliable remotes carried room state, combat events, and hit results. Unreliable remotes carried successive aircraft poses and guided-missile motion. Fixed-field record arrays worked for the data exchanged by two clients. |
| Shared combat | The two-client probe observed remote gun flashes, falling bombs, fired missiles, missile motion, flare release and authoritative impact events. Each client acquired a lock and registered the incoming lock from the other. The probe checked game state and scene objects. It did not measure audio output or compare rendered frames pixel by pixel. |
| Remote wreck | In the 1.5.6 probe, the observer saw a wingless wreck with smoke enabled. A gun sweep through that falling wreck did not select it again. The engine rendered the replicated gameplay state once Patrol supplied the missing model and effect logic. |
| Offline regression checks | The room menu, local match settings and local bot combat checks passed earlier in this series. The packaged offline player also completed a 240-frame headless smoke test. These checks cover selected paths rather than an exhaustive regression suite for 1.5.6. |
| Packaging and diagnostics | The Windows player and multiplayer package built successfully. The packaged client joined the public test room, first headless and then in a visible window. The 1.5.6 ZIP passed a full ZIP integrity check. Clay's compile, headless run and render tools made targeted verification possible. |

## P0 · Multiplayer session changes require a second native window

**Expected** — One executable opens the title screen. Create Room or Join Room changes the contents of the original window. Connection progress, cancellation and errors remain available there. Leaving the room returns to the title screen in the same process and window.

**Observed** — The documented client entry points select the connection at process startup: `clay run --connect …` or `clay play PACKAGE --connect …`. The shipped API did not expose a session transition for an already-running offline player in the workflow tested. Patrol starts a separate client for the lobby. Version 1.5.6 waits for the new client to log a joined message and then calls Windows `CloseMainWindow()` on the menu process. This confirms a handoff between windows and reproduces the user complaint. Closing one window once the other exists does not meet the intended experience.

**Reproduce without Patrol or the VPS**

1. Generate a multiplayer sample with `clay new --multiplayer qa-room`. Run it in a terminal and inspect the generated multiplayer API declarations and the installed CLI guide.
2. From that project, start a server with `clay serve`. In another terminal, run `clay run --connect 127.0.0.1:47100 --name Guest`. Use the port from the generated manifest if it differs.
3. In a separate ordinary project, launch a title screen in its normal native window. From a button handler, attempt to join the server while retaining the running client and its scene. Compare the available script API with the documented startup flags.
4. Implement the current launcher workaround by running the client command from an external process. Observe that the connected client owns a different window handle and PID. Closing the original window after the connection does not change that.

**Requested API** — A runtime session API with explicit states such as idle, connecting, connected and disconnected. Support joining with an address and player identity, cancellation, disconnect, and structured failure or kick reasons. Provide a supported path for local listen-server hosting or starting a packaged dedicated server in the background. Keep the game window, render context, input focus and menu alive across connect, failed connect, disconnect and reconnect. Let the game control when it switches from its menu to the lobby.

**Acceptance check** — On Windows, record the game PID and window handle. Host a room, leave, join a different room, attempt an unreachable address, cancel and reconnect. The player window and PID stay constant. A separate headless server process is acceptable.

## P1 · Connection startup can look like a frozen or blank game

**Observed** — The user reported and captured a blank native online window when launching the earlier direct-connect package. The image proves the symptom. It does not establish whether the cause was handshake delay, a closed or unreachable room, or another startup failure on that machine. Separately, the original helper reused the host's launch ticket for a join on the same PC. The Join Room view then showed the host's success message even though it had not launched a guest. That ticket bug was in Patrol, and distinct per-launch tickets fixed it.

**Repro matrix for the engine** — Build a small multiplayer package. Run `clay play PACKAGE --connect 127.0.0.1:47100 --name Guest` against a live sample server, then repeat with that server stopped. Repeat with a mismatched client package and with the server declining the join after connection. Run each case with a visible window and with `--headless`. For each, record time to first frame, time to result, the exit code and which diagnostic reaches the user. This is a proposed controlled repro for the blank-window report, not a claim that those failure cases were already reproduced.

**Workaround used** — The Windows launcher starts a loopback HTTP helper and supervises the native processes. The game polls a distinct ticket for each host or guest attempt. The helper watches a game-specific stdout marker, exposes progress and errors to the menu, and applies a 35-second connection deadline for the packaged player. A successful machine-local relay test did not establish what happened on the user's friend's PC.

**Requested API and CLI** — Report transport-connected, script-loaded, lobby-ready and disconnected as distinct states. Provide a cancellable connection timeout and a machine-readable event stream with stable codes for unreachable server, protocol incompatibility, rejection, package load failure and timeout. Include the reason in visible startup UI when game rendering has not begun. Keep game-defined readiness separate from the network handshake so tooling can wait for either.

## P1 · Custom vehicle replication needs an interpolation and test framework

**Observed** — Aircraft positions reached remote clients. During close formation, the user saw choppy forward motion and a jumping gun lead. Patrol originally smoothed each render frame toward the latest position, then calculated lead velocity from those rendered frame-to-frame movements. A packet changed the target position, which changed apparent velocity and caused the aim cue to jitter. This was Patrol's custom pose handling. It does not establish that Clay's built-in character replication has the same issue.

**Reproduce** — Make a test object driven by a remote client. Broadcast timestamped position and orientation through `UnreliableRemoteEvent` at 20 Hz. Render the second client at 60 FPS, display a velocity-based lead point and hold constant forward speed. Compare the latest-snapshot approach against interpolation between buffered snapshots. Add a turn, irregular delivery, a packet loss burst, respawn and late arrival. Measure frame-to-frame pose deltas and estimated lead velocity.

**Workaround used** — Patrol sends timestamped snapshots around 20 Hz, keeps a bounded sample buffer, targets about 100 ms behind the latest sample, interpolates position and quaternion orientation, and uses a smoothed velocity estimate for gun lead. Extrapolation is capped at 100 ms. A new aircraft life or a sufficiently large sample gap resets the buffer. The automated two-client probe exercised the pose path and stability check on loopback. Sustained close formation and tracking over controlled jitter and loss remain unverified.

**Requested engine support** — Expose simulation tick, synchronized server time, packet age and sequence information. Offer optional interpolation for custom replicated entities with position, rotation, velocity, reset semantics and capped extrapolation. A sample covering a client-driven vehicle, prediction and viewer-side interpolation would establish a reference for games that do not use the built-in humanoid.

**Requested CLI support** — A deterministic multiplayer harness with per-client input replay, simulated latency, jitter, packet loss and reordering, distinct logs and screenshots, and a test failure when a required probe never fires. Include the actual effective impairment profile in the report. Compare receiver motion and aim-cue behavior at 0, 50, 100 and 150 ms RTT with and without loss.

## P1 · One-command Windows export for a host-and-join game

**Observed** — The first download contained separate CMD entry points and the direct-join client, while the host path still lived in the source project. This was a Patrol packaging omission. The next ZIP introduced a single user-facing executable backed by PowerShell. Full host support required the compiled multiplayer package, `clay.exe`, matching `clay_engine.dll`, graphics DLLs, notices and the offline native player. Copying the CLI alone reproduced the specific error `could not load the Clay engine … clay_engine.dll: LoadLibraryExW failed`. Adding the matching engine DLL resolved that startup failure. A bad Windows argument string also briefly produced `package is missing +` and was corrected in Patrol's launcher.

**Reproduce** — On Windows, build the same sample with `clay build` and `clay build --package`. Copy the package and only the CLI to a fresh directory and run `clay.exe serve "PATH TO GAME.claypkg"`. Repeat with the matching DLL and required sidecars. Test from a directory containing spaces. Verify exported online play and dedicated hosting with no Clay editor installation.

**Requested CLI** — Export a complete desktop multiplayer distribution in one command, with a manifest of file dependencies and an option to include the headless server. Validate the portable output by starting a server and connecting a packaged client. Include launch examples covering quoted Windows paths. When a sidecar is missing, print the missing filename, expected runtime version and remediation before launching a blank or unusable player.

**Networking clarification** — Clay's tested server/client commands worked with the configured numeric endpoint. UDP availability was a deployment issue, not an engine protocol failure. A local bind or firewall rule did not prove end-to-end UDP reachability. The working deployment forwarded UDP through frp using an existing VPS rule. A first-party diagnostics command for bind, handshake and relay reachability would reduce guesswork. Hostnames and an explicit scoped endpoint policy for a runtime join field would also reduce hardcoded relay IPs in packaged clients.

## P2 · Type checking and native compilation disagree on transform views

**Observed cases**

- Passing `object.position` to a user function accepting `Vector3` was rejected as a live engine view. The local language guide documents this restriction. Passing scalar coordinates or copying to a reusable vector works and avoids per-frame allocation.
- A conditional expression combining a live position view and a `Vector3` produced an internal compiler error in the native build: `expected @clay/math/Vector3.ts::Vector3, found PositionView | @clay/math/Vector3.ts::Vector3`. Copying the live view into a reusable `Vector3` before selecting it resolved the build failure. This is the engine bug to fix. The documented live-view restriction explains the types involved.
- `Number.isSafeInteger` was rejected by the Clay standard library. Patrol used supported `Number.isInteger` for bounded protocol counters. A clear supported-API diagnostic is appropriate here.

**Minimal repro candidate** — Put the following in a fresh project and run both `clay check` and `clay build`. This reduces the exact expression that failed in Patrol. The reduced file has not been run separately.

```ts
import { Group, Vector3 } from "three";

const origin = new Vector3();
function distanceFromOrigin(craft: Group | undefined): number {
    const position = craft?.position ?? origin;
    return position.length();
}
console.log(distanceFromOrigin(new Group()));
```

If the candidate lowers differently, use the original expression shape `enemyLock?.root.position ?? targetPosition` inside a ternary whose other branch is a regular `Vector3`. Let the result flow into the HUD position read. **Expected** — compile the expression correctly or emit a normal actionable diagnostic with a source location. **Observed in Patrol** — native compilation stopped with internal IR output. Consider supporting a read-only structural vector interface for helper parameters to preserve zero-copy reads where the value is not stored.

## Game-side failures fixed or still open

| Issue | Disposition |
| --- | --- |
| Missing Start Match and same-PC Join Room presenting host success | Added an owner-only start action, tracked separate host and guest launch tickets, and verified distinct clients. |
| Movement and death visible while combat effects stayed local | Implemented shared weapon launch and impact events, missile pose updates, and lock state. Kept local rendering and positional sound. The two-client probe confirmed effects and state. The game still uses client-originated projectile contacts with server-side damage acceptance. A fully authoritative projectile simulation and frame-identical playback were outside this verification. |
| Falling aircraft continued to take apparent hits and looked intact | Added a separate wreck model and smoke, applied falling rotation, and excluded already-down online aircraft from projectile sweeps. Verified with a probe on the observer. |
| Multiple windows during multiplayer entry | 1.5.6 closes the menu after the second client connects. True same-window entry remains open. |
| Capacity and network conditions | Tested up to two human clients in the scenarios reported here. The installed multiplayer guide documents an eight-human limit. Patrol has ten spawn stations with available stations also used for bots. Eight-client soak, ten human clients, network impairment, reconnect after packet disruption, and a second household remain unverified. |

## Evidence and source map

- Session start and package commands are in the installed [CLI guide](.clay/docs/tools/cli.md). The remote limits and replication model are in the installed [multiplayer guide](.clay/docs/gameplay/multiplayer.md).
- The window handoff, package launch and progress marker are in [Start-PatrolMenu.ps1](platform/Start-PatrolMenu.ps1), [Start-PatrolLobby.ps1](platform/Start-PatrolLobby.ps1), and [lobby.client.ts](src/client/lobby.client.ts).
- The game-level network protocol, interpolation and wreck behavior are in [room.ts](src/shared/room.ts), [lobby.server.ts](src/server/lobby.server.ts), and [match-flight.ts](src/match-flight.ts).
- The two-client 1.5.6 smoke run produced `Multiplayer server listening at 30 Hz`, `Patrol room connected` from both clients, and `ROUND TEST PASSED Owner` and `ROUND TEST PASSED Guest`. The PowerShell harness inherited a generic success banner that mentions returning to the lobby. The 1.5.6 probe's actual pass criteria were combat reception, lock, pose stability and wreck checks. The earlier lobby probe separately exercised the shared return flow.
- Existing render checks can be repeated from the project root using `clay render tests/lobby-permissions.ts --size 720x720 --timeout 90` and `clay render tests/match-combat.ts --size 1280x720 --timeout 100`.
