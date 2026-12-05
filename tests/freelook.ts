import "../main";
import type { Page } from "clay/render";
import { Euler, Quaternion, Vector3 } from "three";
import { input } from "clay";
import { camera, orbitHeld } from "../src/cameras";
import { angleDifference, flight, crash, manualPitchRate } from "../src/flight";
import { centerAim, pilot } from "../src/pilot";
import { gun } from "../src/gun";
import { bomb } from "../src/bomb";
import { missileCount } from "../src/aircraft";
import { resetPracticePlane } from "../src/practice-plane";
import { groundHeight } from "../src/world";

function aimDistance(): number {
    const box = document.getElementById("aim-point")!.getBoundingClientRect();
    const dot = document.getElementById("gun-dot")!.getBoundingClientRect();
    return Math.hypot(box.left + box.width / 2 - dot.left - dot.width / 2,
        box.top + box.height / 2 - dot.top - dot.height / 2);
}

async function checkMouseAim(page: Page, x: number, y: number): Promise<void> {
    const startYaw = flight.heading;
    await page.mouse.move(x, y);
    await page.step(16);
    const target = pilot.aimYaw;
    const elevation = pilot.aimPitch;
    if (angleDifference(target, startYaw) < .10 || elevation < .06 || aimDistance() < 24)
        throw new Error("A relative mouse sweep failed to set a visible heading and pitch target");
    await page.screenshot({ path: "mouse-aim-offset.png" });
    await page.waitForFunction(() => aimDistance() < 3);
    if (pilot.aimYaw !== target || pilot.aimPitch !== elevation)
        throw new Error("Mouse course changed without any input");
    if (Math.abs(angleDifference(flight.heading, target)) > .014 || Math.abs(flight.pitch - elevation) > .014)
        throw new Error("The aim ring returned to center before the jet followed the course");
    await page.screenshot({ path: "mouse-aim-centered.png" });
}

async function checkManualAxes(page: Page): Promise<void> {
    resetPracticePlane();
    const initialPitch = flight.pitch;
    await page.keyboard.down("KeyW");
    await page.step(19);
    await page.keyboard.up("KeyW");
    if (flight.pitch > initialPitch - .2) throw new Error("W failed to push the nose down");
    await page.keyboard.down("KeyS");
    await page.step(24);
    await page.keyboard.up("KeyS");
    if (flight.pitch < initialPitch) throw new Error("S failed to pull the nose up");

    for (const key of ["KeyW", "KeyS"] as const) {
        resetPracticePlane();
        flight.y = 820; flight.bank = 0; flight.pitch = 0;
        centerAim();
        const heading = flight.heading;
        await page.keyboard.down(key);
        await page.waitForFunction(() => Math.abs(angleDifference(flight.heading, heading)) > 2.7 &&
            Math.abs(flight.pitch) < .18 && Math.abs(flight.bank) > 2.7);
        if (key === "KeyS") {
            await page.keyboard.up(key);
            await page.step(2);
            if (Math.abs(flight.bank) < 2.5) throw new Error("Releasing S snapped the jet upright");
            await page.waitForFunction(() => Math.abs(flight.bank) < .07);
            break;
        }
        await page.waitForFunction(() => Math.abs(angleDifference(flight.heading, heading)) < .25 &&
            Math.abs(flight.bank) < .3 && Math.abs(flight.pitch) < .25);
        await page.keyboard.up(key);
    }
    resetPracticePlane();
    await page.keyboard.down("KeyA");
    await page.keyboard.down("KeyS");
    const startPitch = flight.pitch;
    await page.step(13);
    if (flight.bank > -.5 || flight.pitch <= startPitch + .12) throw new Error("A and S failed to combine");
    await page.keyboard.up("KeyS");
    await page.keyboard.up("KeyA");
    await page.waitForFunction(() => manualPitchRate === 0 && Math.abs(flight.bank) < .07);
    flight.pitch = 0;
    centerAim();
    const rollHeading = flight.heading, rollPitch = flight.pitch;
    const rollX = flight.x, rollZ = flight.z;
    await page.keyboard.down("KeyD");
    await page.waitForFunction(() => flight.bank > 2.4);
    await page.screenshot({ path: "inverted-flight.png" });
    await page.keyboard.up("KeyD");
    await page.step(48);
    if (Math.abs(flight.bank) > 1.8) throw new Error("Releasing a hard roll did not start upright recovery");
    const crossTrack = (flight.x-rollX)*Math.cos(rollHeading) + (flight.z-rollZ)*Math.sin(rollHeading);
    if (Math.abs(angleDifference(flight.heading,rollHeading)) > .012 ||
        Math.abs(flight.pitch-rollPitch) > .015 || Math.abs(crossTrack) > 1)
        throw new Error("Rolling alone must preserve heading, pitch and line of flight");
    await page.waitForFunction(() => Math.abs(flight.bank) < .07);
    await page.keyboard.down("KeyA");
    await page.step(13);
    if (flight.bank > -.6) throw new Error("A failed to roll left");
    await page.keyboard.up("KeyA");
    await page.waitForFunction(() => Math.abs(flight.bank) < .07);

    // A steep bank puts the rudder's local right direction mostly above the horizon.
    flight.bank = -1.22; flight.pitch = 0;
    centerAim();
    const initial = new Quaternion().setFromEuler(new Euler(flight.pitch,-flight.heading,-flight.bank,"YXZ")).invert();
    await page.keyboard.down("KeyE");
    await page.step(12);
    const after = new Quaternion().setFromEuler(new Euler(flight.pitch,-flight.heading,-flight.bank,"YXZ"));
    const localNose = new Vector3(0,0,-1).applyQuaternion(after).applyQuaternion(initial);
    if (localNose.x < .08 || Math.abs(localNose.y) > .025 || flight.pitch < .07)
        throw new Error("Banked rudder must steer along the jet's own yaw axis");
    await page.keyboard.up("KeyE");
    await page.waitForFunction(() => Math.abs(flight.bank) < .07);
    flight.pitch = 0;
    centerAim();
    const heading = flight.heading;
    await page.keyboard.down("KeyE");
    await page.step(20);
    await page.keyboard.up("KeyE");
    const right = flight.heading;
    if (angleDifference(right, heading) < .2 || Math.abs(flight.bank) > .12)
        throw new Error("Right rudder must yaw the jet without rolling it");
    await page.keyboard.down("KeyQ");
    await page.step(20);
    await page.keyboard.up("KeyQ");
    if (angleDifference(flight.heading, right) > -.2) throw new Error("Q failed to yaw left");
    if (!input.pointer.locked) throw new Error("Keyboard flight released the mouse");
}

async function checkSystems(page: Page): Promise<void> {
    await page.keyboard.down("ShiftLeft");
    await page.waitForFunction(() => flight.boost > .65);
    await page.keyboard.up("ShiftLeft");
    const releasedAt = flight.elapsed;
    await page.keyboard.down("ControlLeft");
    await page.step(42);
    await page.keyboard.up("ControlLeft");
    const throttle = pilot.throttle;
    const expected = 1 - .48 * (flight.elapsed - releasedAt);
    await page.step(20);
    if (Math.abs(throttle - expected) > .025 || pilot.throttle !== throttle || flight.boost > .08)
        throw new Error("Throttle failed to leave WEP and hold the selected setting");
    const before = flight.speed;
    await page.keyboard.press("KeyH");
    await page.keyboard.press("KeyG");
    await page.keyboard.press("KeyF");
    await page.waitForFunction(() => flight.gear > .9 && flight.airbrake > .9 && flight.flaps > 2.85);
    if (flight.speed >= before - 8) throw new Error("Deployed systems failed to bleed airspeed");
    await page.keyboard.press("BracketLeft");
    await page.waitForFunction(() => flight.flaps < 2.2);
    await page.keyboard.press("KeyF");
    await page.keyboard.press("KeyG");
    await page.keyboard.press("KeyH");
}

export default async function checkHybridControls(page: Page): Promise<void> {
    await page.waitForFunction(() => flight.elapsed > .15);
    const viewport = page.viewportSize();
    const x = viewport.width / 2, y = viewport.height / 2;
    await page.mouse.move(x, y);
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => input.pointer.locked);
    flight.y = 610;
    flight.pitch = 0;
    centerAim();
    await page.step(65);
    await checkMouseAim(page, x + y * .55, y * .77);
    const nudgeStart = flight.elapsed, nudgeHeading = flight.heading;
    // Mouse sensitivity is angular per viewport height. Apply the same nudge at each size.
    await page.mouse.move(x + y * .55 + y * (22 / 300), y * .77);
    await page.step(9);
    if (angleDifference(pilot.aimYaw,nudgeHeading) < .047 ||
        angleDifference(flight.heading,nudgeHeading) < .018)
        throw new Error("Small mouse inputs should start turning the jet promptly");
    await page.waitForFunction(() => aimDistance() < 3);
    if (flight.elapsed-nudgeStart > .58) throw new Error("Small mouse input took too long to settle");
    flight.pitch = 0;
    flight.bank = 0;
    centerAim();
    await page.keyboard.down("KeyS");
    await page.mouse.move(x*.08, y*.77);
    await page.step(17);
    if (flight.bank > -.65 || flight.pitch < .12)
        throw new Error("A hard mouse turn must still bank while S pulls the nose up");
    await page.keyboard.up("KeyS");
    await page.waitForFunction(() => Math.abs(flight.bank) < .07);
    flight.pitch = 0;
    centerAim();
    await checkManualAxes(page);
    flight.pitch = 0;
    flight.y = 615;
    centerAim();
    await checkSystems(page);

    const target = pilot.aimYaw, elevation = pilot.aimPitch;
    const rounds = gun.serial, rails = missileCount(), drops = bomb.drops;
    await page.keyboard.down("KeyC");
    await page.step(42);
    const dx = camera.position.x - flight.x;
    await page.mouse.move(x - y * .34, y * 1.15);
    await page.step(23);
    if (!orbitHeld || !input.pointer.locked || Math.abs(camera.position.x - flight.x - dx) < 8 ||
        pilot.aimYaw !== target || pilot.aimPitch !== elevation)
        throw new Error("Free look failed to orbit without changing the aim direction");
    await page.keyboard.press("Digit1");
    await page.keyboard.press("Space");
    await page.mouse.down({ button: "left" });
    await page.step(14);
    await page.mouse.up({ button: "left" });
    if (gun.serial <= rounds + 3 || missileCount() !== rails - 1 || bomb.drops !== drops + 1)
        throw new Error("Free look interfered with weapon bindings");
    await page.screenshot({ path: "freelook.png" });

    await page.keyboard.up("KeyC");
    await page.step(45);
    if (orbitHeld || !input.pointer.locked) throw new Error("Free look did not return to chase flight");
    const fov = camera.fov;
    await page.mouse.down({ button: "right" });
    await page.step(42);
    if (camera.fov > fov - 6) throw new Error("Right mouse failed to zoom the camera");

    await page.mouse.up({ button: "right" });
    await page.step(42);
    if (Math.abs(camera.fov - fov) > .15) throw new Error("Releasing right mouse failed to restore the chase view");
    await page.keyboard.down("AltLeft");
    await page.step(3);
    if (!input.pointer.locked) throw new Error("Alt released the flight mouse");
    input.pointer.unlock();
    await page.step(4);
    if (!input.pointer.locked) throw new Error("Flight did not reacquire lost pointer capture");
    await page.keyboard.up("AltLeft");
    await page.waitForFunction(() => input.pointer.locked);
    await page.keyboard.down("KeyC");
    await page.step(8);
    await page.keyboard.press("Escape");
    const frozen = flight.elapsed;
    await page.step(12);
    if (orbitHeld || input.pointer.locked || flight.elapsed !== frozen)
        throw new Error("Pause failed to freeze the flight and release the cursor");
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => input.pointer.locked);
    if (orbitHeld) throw new Error("Resuming revived the old free-look gesture");
    await page.keyboard.up("KeyC");
    await page.keyboard.down("KeyC");
    await page.step(8);
    flight.y = groundHeight(flight.x, flight.z) - 2;
    await page.waitForFunction(() => crash.active && !input.pointer.locked);
    await page.waitForFunction(() => !crash.active && input.pointer.locked);
    if (orbitHeld || pilot.throttle !== 1) throw new Error("Respawn failed to restore flight controls");
    await page.keyboard.up("KeyC");
    console.log("Passed relative aim and recentering, WASD/QE, throttle, configuration, weapons, free look, zoom, pause and respawn");
}
