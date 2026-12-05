# Patrol

![Patrol cover art](previews/publishing/01-cover-patrol-key-art.png)

Patrol is a native Clay flying game set over autumn lake country at sunset. This is the editable source for version 1.6.9.

## Run and edit

Open the project folder in your editor. With Clay 0.3.2 installed, run these commands from the folder containing `clay.json`.

```sh
clay check
clay run --size 1280x720
```

Clay supplies the TypeScript types and engine docs in `.clay/` on first use. Save a source change while `clay run` is open to reload the game. Press **Enter** to fly and **Esc** for the controls and sound toggle.

The game loads precomputed terrain from `assets/terrain/`. After changing a terrain recipe in `src/maps/terrain/` or the lighting and forest bake, run `node tools/bake-maps.mjs` with Node 22.18 or newer. The generated files ship with the game.

## LAN multiplayer

On Windows, extract the release ZIP and open **Patrol.exe**. Both players can use the same LAN, Tailscale network, or Radmin VPN network. Choose **Multiplayer → Create Room** on the host PC. The guest chooses **Multiplayer → Join Room** and enters the host's LAN or VPN IPv4 address. The host selects **Start Match** once everyone is in the lobby.

Patrol uses TCP port **47100** on the host. Allow inbound TCP on the host's private or VPN interface if Windows Firewall blocks the connection. Do not forward the port on your router. Guests can join before a match or between rounds.

## Find the code

| To change | Start here |
| --- | --- |
| Input and the frame loop | `main.ts` |
| Flight handling and camera motion | `src/flight.ts`, `src/cameras.ts` |
| Aircraft models and flight effects | `src/airframe.ts`, `src/aircraft.ts` |
| Terrain generation, lakes and lighting | `src/maps/terrain/`, `tools/bake-maps.mjs`, `src/world.ts`, `src/landscape/lake.frag` |
| HUD and menus | `src/deck.tsx`, `index.css` |
| Visual effects, weapons and impacts | `src/effects/`, `src/gun.ts`, `src/bomb.ts`, `src/impact.ts` |
| Sound design and mixing | `src/sound.ts`, `assets/sound/` |

To share your own playable build, run `clay build --package`. Clay writes `dist/Patrol.claypkg`, which another player can open with `clay play dist/Patrol.claypkg`.

## Edit the artwork and sound

The PNG sprites and PCM sound clips are ready to use in `assets/`. Their editable Python generators live in `tools/`. Each generator writes its files directly into `assets/`. The graphics generator reads the bundled fonts and uses Pillow. The audio generators use the Python standard library.

For example, run `python tools/generate_graphics.py` after changing the sprite art, or `python tools/generate_whistle.py` after changing the whistle tone. Its pitch during flight is controlled in `src/sound.ts`.

## Play

Choose **Singleplayer**, drag the scenery to orbit the preview, browse the four aircraft with the arrows, then select **Fly patrol**. Enter on the opening screen still quick-starts a solo flight. **Multiplayer** opens local match settings for mode, player slots, team, and time limit. The top-center compass reads the aircraft's heading. Press **Esc** or select the pause icon to see the controls, toggle Clay audio, and resume.

The mouse is captured in flight. Move it to place the aim circle on a new heading and pitch. When you stop moving the mouse, the circle keeps that course and the gunsight turns toward it. Keyboard inputs take over their own axes until released. Hold **C** to look around while the jet continues following the selected course.

Each aircraft has its own synthesized turbine and afterburner loops. Engine pitch follows throttle and speed, and extended brakes add airflow noise. The air behind each engine ripples the scenery even at idle. Advance the throttle past 100% for afterburner (WEP), which strengthens the heat shimmer.

In flight, the jet can hit terrain or water, including with a wingtip during a bank. On impact the camera follows the explosion. A three-second countdown returns you to the opening flight path with four fresh missiles and the chase camera. Each missile drops from its own underwing pylon before its motor lights.

Missile impacts use the angle of arrival and the local surface. Rock faces throw chips and dust outward and retain a scorch along the slope. Lake hits throw spray and leave widening foam rings. The shape, timing and spread vary with each strike.

Rockets can hit a treetop directly. Blasts scatter nearby trees into branches and leaves, leaving broken stumps behind. Flying into a standing tree can bring down the jet. Clearings stay open when you circle back or respawn during the same play session.

Click for a Gatling shot or hold to fire 36 rounds per second. The heat meter sits beside the missile count in the lower right. Release the trigger to shed heat between bursts. About three seconds of sustained fire locks the gun until it cools. A held trigger resumes fire automatically when the meter empties.

Press **2** to drop the large bomb mounted under the fuselage. It carries your forward motion as it falls. With sound enabled, the whistle starts high as the bomb leaves the rack and slides into a low note before impact. A forest hit opens a clearing, and a lake hit throws up a column of spray. The lower-right weapons display counts down 30 seconds from release and shows **BOMB READY** when the rack reloads. Pausing freezes the timer.

| Input | Action |
| --- | --- |
| Mouse | Set the flight direction with relative movement |
| S / W or Page Up / Page Down | Pull the nose up / push the nose down |
| A / D or Left / Right | Roll left / right |
| Q / E | Apply left / right rudder |
| Hold Shift / Ctrl | Raise / lower throttle. 0% is idle, 100% is full dry throttle, and 110% gives full afterburner while Shift is held. Releasing Shift returns WEP to 100% |
| F | Toggle flaps |
| [ / ] | Retract / extend flaps one position |
| G / H | Toggle landing gear / airbrake. Each aircraft deploys its own hinged brake panels. Touch players can tap BRK |
| Left click or hold | Fire the Gatling gun |
| 1 | Launch immediately. A confirmed lock guides the missile |
| X | Release one flare. The five-flare rack reloads for 30 seconds when empty |
| 4 | Launch with a confirmed lock |
| Alt+X | Toggle the seeker. Keep the practice aircraft inside the large search circle and in range until IR LOCK appears |
| Space | Launch a missile with the seeker on. Space requires a confirmed lock. With the seeker off, drop a bomb |
| 2 or 3 | Drop the belly-mounted bomb |
| Hold C (or Delete) and move the mouse | Look around the aircraft |
| Hold right mouse button | Zoom while held |
| Z | Toggle zoom |
| Esc or P | Pause to release the mouse. Resume to capture it again. |
| Touch | Drag to aim. Hold GUN or BOOST, tap ROLL, MSL, or BOMB. |

The desktop mapping follows the relevant bindings in War Thunder's Mouse Aim shooter preset. Patrol uses W/S for pitch and moves throttle to Shift and Ctrl.

## Render checks

```powershell
clay render tests/views.ts --size 1280x720 --timeout 90
clay render tests/impacts.ts --size 1280x720 --timeout 60
clay render tests/compass.ts --size 1280x720 --timeout 60
clay render tests/pause.ts --size 1280x720 --timeout 60
clay render tests/crash.ts --size 1280x720 --timeout 80
clay render tests/hud.ts --size 2542x1332 --timeout 60
clay render tests/landscape.ts --size 1280x720 --timeout 60
clay render tests/rails.ts --size 1280x720 --timeout 60
clay render tests/bursts.ts --size 1280x720 --timeout 60
clay render tests/tree-damage.ts --size 1280x720 --timeout 60
clay render tests/tree-contact.ts --size 1280x720 --timeout 60
clay render tests/gun.ts --size 1280x720 --timeout 100
clay render tests/bomb.ts --size 1280x720 --timeout 120
clay render tests/bomb-whistle.ts --size 1280x720 --timeout 100
clay render tests/wing-vapour.ts --size 1280x720 --timeout 90
clay render tests/bomb-hud.ts --size 390x844 --timeout 120
clay render tests/freelook.ts --size 1280x720 --timeout 120
clay run --headless --size 720x405 --fixed-fps 30 --frames 6900 --input-replay tests/random-flight.json
```

Clay writes the screenshots and state dumps to `.agents/render/`. The checks exercise the normal game input, camera, sound, weapon, and rearming paths.

With Python and Pillow installed, run `python tests/check-lake-motion.py` to check for flickering lake reflections during a slow camera pan.

Silkscreen and IBM Plex Mono are bundled with their licenses in `assets/type/`. The terrain, aircraft, interface art, and sounds are local game assets.
