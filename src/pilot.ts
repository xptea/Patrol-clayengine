import { steerCourse } from "./mouse-aim";
import { seeker } from "./practice-plane";
import { input } from "clay";
import type { KeyboardCode } from "clay";
import { angleDifference, clamp, flight, manualPitchRate, MAX_PITCH, startRoll } from "./flight";
import type { FlightControls } from "./flight";
import { camera, orbitHeld, setOrbitInput, setZoom } from "./cameras";
import { controls, releaseTouchControls, useMouse, useTouch } from "./interface";

export const pilot: FlightControls = {
    active: false, aimYaw: 0, aimPitch: 0, mouseCourse: false, mouseYawDelta: 0, mousePitchDelta: 0, roll: 0, elevator: 0, rudder: 0,
    throttle: 1, flaps: 0, gear: false, airbrake: false, boost: false
};
export const weapons = { gun: false, flare: false, missile: false, manualLaunch: false, bomb: false };
let touchMode = false;
let touchId = -1;
let touchX = 0, touchY = 0;
let mouseTrigger = false;
let fullThrottleHold = 0;
let keyboardZoom = false;
let lookRequested = false;

function held(code: KeyboardCode): boolean {
    return input.keyboard.isDown(code) || input.keyboard.justPressed(code);
}
function axis(positive: boolean, negative: boolean): number {
    return Number(positive) - Number(negative);
}

export function centerAim(): void {
    pilot.mouseCourse = false;
    pilot.aimYaw = flight.heading;
    pilot.aimPitch = flight.pitch;
}

// Clay grants capture only to the focused game window and releases it on blur.
export function captureFlightMouse(): void {
    if (pilot.active && !touchMode && !input.pointer.locked) input.pointer.lock();
}

export function releasePilot(): void {
    if (input.pointer.locked) input.pointer.unlock();
    setOrbitInput(false);
    lookRequested = false;
    fullThrottleHold = 0;
    touchId = -1;
    pilot.roll = 0; pilot.elevator = 0; pilot.rudder = 0; pilot.boost = false;
    weapons.gun = false; weapons.flare = false; weapons.missile = false; weapons.manualLaunch = false; weapons.bomb = false;
    mouseTrigger = false;
    controls.start = false; controls.roll = false; controls.fire = false;
    releaseTouchControls();
}

export function resetPilot(): void {
    centerAim();
    pilot.throttle = 1; pilot.flaps = 0; pilot.gear = false; pilot.airbrake = false;
    keyboardZoom = false;
    setZoom(false);
}

function moveAim(dx: number, dy: number): void {
    pilot.mouseCourse = true;
    const sensitivity = camera.fov * Math.PI / (180 * Math.max(1, window.innerHeight));
    const yawError = angleDifference(pilot.aimYaw, flight.heading);
    pilot.aimYaw = flight.heading + clamp(yawError + dx * sensitivity, -2.5, 2.5);
    pilot.aimPitch = clamp(pilot.aimPitch - dy * sensitivity, -MAX_PITCH, MAX_PITCH);
}

export function readPilot(dt: number, startFlight: () => void): void {
    const previousYaw = pilot.aimYaw, previousPitch = pilot.aimPitch;
    pilot.mouseYawDelta = 0;
    pilot.mousePitchDelta = 0;
    input.pointer.drainEvents((ev) => {
        if (ev.kind === "down" && touchId < 0) {
            touchId = ev.pointerId;
            touchMode = true;
            useTouch();
            if (input.pointer.locked) input.pointer.unlock();
            touchX = ev.clientX;
            touchY = ev.clientY;
            startFlight();
        }
        if (ev.pointerId !== touchId) return;
        if (ev.kind === "move") {
            moveAim(ev.clientX - touchX, ev.clientY - touchY);
            touchX = ev.clientX;
            touchY = ev.clientY;
        }
        if (ev.kind === "up" || ev.kind === "cancel") touchId = -1;
    });

    const dx = input.pointer.movementX, dy = input.pointer.movementY;
    const leftPress = input.pointer.justPressed(0);
    const lookDown = input.keyboard.isDown("KeyC") || input.keyboard.isDown("Delete");
    const lookStart = input.keyboard.justPressed("KeyC") || input.keyboard.justPressed("Delete");
    lookRequested = lookDown && (lookRequested || lookStart);
    const look = lookRequested;

    pilot.roll = axis(held("KeyD") || held("ArrowRight"), held("KeyA") || held("ArrowLeft"));
    pilot.elevator = axis(held("KeyS") || held("PageUp"), held("KeyW") || held("PageDown"));
    pilot.rudder = axis(held("KeyE"), held("KeyQ"));
    if (pilot.active && (held("AltLeft") || held("AltRight")) && input.keyboard.justPressed("KeyX")) {
        seeker.enabled = !seeker.enabled;
    }
    if (controls.fire && !seeker.enabled) seeker.enabled = true;
    weapons.flare = controls.flare || (input.keyboard.justPressed("KeyX") && !held("AltLeft") && !held("AltRight"));
    const space = input.keyboard.justPressed("Space");
    weapons.manualLaunch = input.keyboard.justPressed("Digit1");
    weapons.missile = (pilot.active && seeker.enabled && space) || weapons.manualLaunch ||
        input.keyboard.justPressed("Digit4") || input.pointer.justPressed(4) || controls.fire;
    weapons.bomb = (!seeker.enabled && space) ||
        input.keyboard.justPressed("Digit2") || input.keyboard.justPressed("Digit3") || input.pointer.justPressed(3) || controls.bomb;
    const launch = controls.start || input.keyboard.justPressed("Enter") ||
        (!pilot.active && input.keyboard.justPressed("Space"));
    if (launch || look || leftPress ||
        weapons.missile || weapons.bomb || pilot.roll !== 0 || pilot.elevator !== 0 || pilot.rudder !== 0) {
        const wasActive = pilot.active;
        startFlight();
        if (!wasActive && (launch || leftPress)) weapons.bomb = false;
    }
    if (!pilot.active) return;

    if (controls.roll) startRoll();

    const mouseMoved = Math.abs(dx) + Math.abs(dy) > 0.01;
    if (touchId < 0 && (mouseMoved || leftPress || look) && !controls.boost && !controls.gun) {
        touchMode = false;
        useMouse();
    }

    // Ignore the position change across lock and camera transitions.
    const wasLooking = orbitHeld;
    if (look && input.pointer.locked) setOrbitInput(true, wasLooking ? dx : 0, wasLooking ? dy : 0);
    else if (wasLooking) setOrbitInput(false);
    captureFlightMouse();
    if (mouseMoved && !touchMode && input.pointer.locked && !look && !wasLooking) {
        steerCourse(pilot,dx,dy);
        pilot.mouseCourse = true;
    }

    if (pilot.mouseCourse && (mouseMoved || touchMode)) {
        pilot.mouseYawDelta = angleDifference(pilot.aimYaw, previousYaw);
        pilot.mousePitchDelta = pilot.aimPitch - previousPitch;
    }

    const shiftHeld = held("ShiftLeft") || held("ShiftRight");
    if (!shiftHeld) pilot.throttle = Math.min(1, pilot.throttle);
    const throttleKeys = axis(shiftHeld, held("ControlLeft") || held("ControlRight"));
    const nextThrottle = clamp(pilot.throttle + .48 * throttleKeys * dt, 0, 1.1);
    if (pilot.throttle < 1 && nextThrottle >= 1) {
        pilot.throttle = 1;
        fullThrottleHold = .30;
    } else if (throttleKeys > 0 && fullThrottleHold > 0) {
        fullThrottleHold -= dt;
    } else {
        pilot.throttle = nextThrottle;
        fullThrottleHold = 0;
    }
    pilot.boost = controls.boost;
    if (input.keyboard.justPressed("KeyG")) pilot.gear = !pilot.gear;
    if (controls.brake || input.keyboard.justPressed("KeyH")) pilot.airbrake = !pilot.airbrake;
    if (input.keyboard.justPressed("KeyF")) {
        pilot.flaps = pilot.flaps > 0 ? 0 : pilot.gear ? 3 : 1;
    }
    if (input.keyboard.justPressed("BracketLeft")) pilot.flaps = Math.max(0, pilot.flaps - 1);
    if (input.keyboard.justPressed("BracketRight")) pilot.flaps = Math.min(3, pilot.flaps + 1);
    if (input.keyboard.justPressed("KeyZ")) keyboardZoom = !keyboardZoom;
    setZoom(keyboardZoom || input.pointer.isDown(2));

    if (leftPress) mouseTrigger = true;
    const mouseDown = input.pointer.isDown(0);
    weapons.gun = (leftPress || (mouseTrigger && mouseDown)) ||
        controls.gun || controls.gunPressed;
    if (!mouseDown) mouseTrigger = false;
}

// Spend the existing mouse offset as the nose turns toward it. Moving past
// the target consumes the offset, so a held turn cannot leave it behind.
function remainingOffset(offset: number, travel: number): number {
    return clamp(offset - travel, Math.min(0, offset), Math.max(0, offset));
}

export function followManualAxes(previousHeading: number, previousPitch: number, dt: number): void {
    const pulling = pilot.elevator !== 0 || pilot.rudder !== 0 || manualPitchRate !== 0;
    if (pulling) {
        const decay = Math.exp(-2.7 * dt);
        const headingOffset = pilot.mouseCourse ? angleDifference(pilot.aimYaw, previousHeading) : 0;
        const pitchOffset = pilot.mouseCourse ? pilot.aimPitch - previousPitch : 0;
        const travel = angleDifference(flight.heading, previousHeading);
        pilot.aimYaw = flight.heading + remainingOffset(headingOffset, travel) * decay;
        pilot.aimPitch = clamp(flight.pitch + remainingOffset(pitchOffset, flight.pitch - previousPitch) * decay,
            -MAX_PITCH, MAX_PITCH);
    } else if (pilot.mouseCourse) {
        if (Math.abs(angleDifference(pilot.aimYaw,flight.heading)) < .003 &&
            Math.abs(pilot.aimPitch-flight.pitch) < .003) pilot.mouseCourse = false;
    } else if (pilot.roll !== 0) {
        pilot.aimYaw += angleDifference(flight.heading, previousHeading);
    }
}
