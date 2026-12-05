# Patrol multiplayer plan

One player hosts the match on their PC. Friends connect through a mandatory public UDP relay. Use the owner’s VPS as the UDP relay for the first two-household test. Count the creator as one pilot. Target eight pilots for the Clay-native prototype and ten for the eventual 5v5 match. Keep solo available offline.

## Player experience

1. **Create room.** Choose map, aircraft, mode, seats and round length. The service creates a private room and returns a short invite code. Only the creator changes the shared map and match settings. Every pilot chooses their own aircraft. Player removal and invite codes are planned.
2. **Join room.** Enter the code, choose a callsign and aircraft, and see the roster, team, readiness and ping. Explain expired invitations, full rooms and incompatible builds on this screen.
3. **Fly.** Start with a countdown and separated spawn points. Formation flight is the first playable mode. Add timed free-for-all next, then Blue versus Gold team patrol with balanced spawns and a team scoreboard.
4. **Finish or reconnect.** Return the room to its lobby for a rematch. Give a disconnected pilot a brief reconnect window with the same aircraft state and score. End the session cleanly if the hosting PC disconnects. Close empty rooms after a grace period.

## Hosting and privacy

| Design | Who can see a pilot’s connection IP? | Tradeoff |
| --- | --- | --- |
| Dedicated cloud server | The hosting infrastructure and authorized operators. Other pilots receive the service endpoint and opaque player IDs. | Optional later for always-on rooms. Rental keeps a match running when the creator leaves. |
| Player-hosted with a mandatory relay | The relay service sees each connection. Peers see relay endpoints. Signaling must also omit peer addresses and direct fallback must be disabled. | Selected design. The hosting PC connects out to frps on the owner’s VPS. Friends use the VPS game port. [Patrol relay setup](README.md#online-lobby) |
| Direct home hosting or a mesh VPN permitting direct peer connections | A connecting peer can learn the host’s public endpoint. | Poor fit for the requested privacy, even if the menu displays an invite code. |

Scope the privacy promise to other players. Keep IPs out of rosters, discovery responses, diagnostic exports and replicated events. Use encrypted, authenticated transport, expiring admission tickets, throttled code lookups and access-controlled infrastructure logs with short retention. Include future voice traffic in the same privacy requirement.

## First engineering decision

The installed Clay guide documents a maximum of eight native players and local/LAN connectivity. Patrol’s multiplayer setup runs a local flight with a configurable round timer, team, and bot count. It reserves 1, 2, 4, 6, or 8 human seats. Bots take the remaining stations from the same shuffled ten-start deal. The native lobby supports joining by relay address, a server-owned map and individual aircraft selection. The host can start and end a shared round. Aircraft positions and confirmed hits are replicated. Invite codes and server-side projectile simulation are still planned. The launcher can pass flags to the packaged game, and Clay documents connecting at launch using a numeric IP and port. Public internet play and ten-player rooms each need their own proof. [Clay multiplayer guide](.clay/docs/gameplay/multiplayer.md) · [Clay connection flags](.clay/docs/tools/cli.md) · [Current menu](src/interface.ts) · [Windows launcher](platform/WindowsLauncher.cs)

- **Native UDP prototype.** A local Windows test of the installed Clay multiplayer template showed the server process listening on UDP at the configured test port (48719). Run the lobby server and frpc on the hosting PC. frps on the VPS forwards its public UDP port 8882 to local UDP 47100 through a QUIC tunnel on UDP 3479. The launcher accepts the relay IPv4 address. Test from a second household with direct fallback disabled. A native host and guest on one PC synchronized the lobby through the public VPS. A two-household flight test is still pending.
- **If all ten must fly together from day one**, first establish whether a supported Clay runtime can host ten. Otherwise prototype an independent authoritative game server with a supported realtime client transport or native adapter. Prove ten packaged clients can exchange flight updates before porting combat. A tunnel or Steam relay changes routing only. It cannot raise Clay’s native room limit.
- **Room entry.** Use HTTPS for room creation, code redemption and short-lived connection tickets. Prototype the launch-time join through the Windows launcher first. Test whether Clay supports switching sessions from a running game before promising a seamless in-menu join. Keep the existing solo entry and offline assets usable during service outages.

## Who simulates what

| System | Match server | Each player’s game |
| --- | --- | --- |
| Flight | Advances one aircraft state per pilot from sequenced controls. Enforces aircraft limits, terrain, boundaries and collisions. | Applies local input immediately. Uses the last acknowledged input to reconcile corrections. Interpolates remote aircraft position and orientation. |
| Combat | Owns ammunition, heat, cooldowns, locks, projectiles, flares, hit regions, wrecks and kill credit. Keeps an in-flight missile alive independently of its owner. | Plays immediate firing feedback. Uses server events for confirmed hits, wing loss and kills. Renders tracers, smoke, heat blur and positional audio locally. |
| World and rules | Chooses map/version, match clock, spawn points, teams, scores and respawn state. Owns AI when enabled. | Loads the same map locally. Builds HUD and cosmetics from shared state. Escape opens the pilot’s menu while the match clock continues. |

Refactor the current single flight state and single practice target into aircraft indexed by stable entity IDs. Extract the simulation step from camera, UI, sound and particle effects. Use the same flight step for offline play, server simulation and local prediction. Send resolved control inputs so mouse guidance and keyboard pitch retain their current feel.

Start with 30 server ticks per second and measure 20–30 state updates per second. Stamp snapshots with the server tick and last processed input. Send replaceable motion over an unreliable channel and discrete events such as spawns, wing loss, destruction and round results reliably with unique IDs. A late joiner receives a full room snapshot, then incremental updates. Keep a bounded history for arcade hit validation under latency. Never let a client award itself a hit or a kill.

## Delivery and acceptance

| Milestone | What must work before proceeding |
| --- | --- |
| 1. Internet and privacy proof | Two packaged clients join from different networks with ordinary home routers. Inspect client traffic, room responses and logs for peer IP disclosure. Verify that a failed tunnel or relay fails closed. Record latency, bandwidth, host CPU and memory. |
| 2. Formation flight | Two pilots complete loops, banked turns, flybys and land/crash sequences. Local controls respond immediately. Remote jets move smoothly. Verify at 50, 100 and 150 ms round-trip latency with jitter and 1–3% simulated packet loss. |
| 3. Shared combat | Both pilots see the same wing break and wreck fall. Repeated hits on the wreck produce further damage and exactly one kill. Missiles, flares and collision outcomes agree across clients. |
| 4. Private rooms and modes | Create, join, ready up, switch teams, play a timed round and rematch. Verify a mid-round join, reconnect, simultaneous last-seat requests, creator departure and a rejected build mismatch. |
| 5. Capacity and release | Run a full 20-minute match at eight, then ten only on a transport proven to support ten. Include simultaneous aircraft, smoke, tracers, flares and wrecks. At 30 Hz target a 95th-percentile server step below 33 ms and check for growing queues, memory or bandwidth. Repeat the privacy check on the packaged release. |

The first deliverable is a two-household formation flight using an invite code, with each player seeing the other bank smoothly and neither household appearing in the other client’s network endpoints.
