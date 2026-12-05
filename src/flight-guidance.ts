import { angleDifference, clamp, flight, lakeRoute, MAX_PITCH } from "./flight-state";
import type { FlightControls } from "./flight-state";
import { groundHeight, terrainHeight } from "./world";
import { manualPitchRate, rollTime } from "./manual-flight";
let rollRate = 0;
let mouseTurnRate = 0;
let lakePhase = 0;
export function placePreviewRoute(x:number,z:number):void {
    lakeRoute.x=x;lakeRoute.z=z;lakePhase=0;
}
let heldBank: number | undefined;
let turnPitch: number | undefined;
export let elevatorLoop = false;
let elevatorHeld = false;
let loopSteering = 0;

export function resetGuidance(): void {
    rollRate = 0;
    mouseTurnRate = 0;
    heldBank = undefined;
    turnPitch = undefined;
    elevatorLoop = false;
    elevatorHeld = false;
    loopSteering = 0;
}

export function finishBank(pilot: FlightControls, deliberateRoll: boolean, previousBank: number): void {
    const f = flight;
    const limit = 1.54;
    if (!elevatorLoop && !deliberateRoll && pilot.mouseCourse && Math.abs(previousBank) <= limit + .0001 && Math.abs(f.bank) > limit) {
        f.bank = clamp(f.bank, -limit, limit);
        if (f.bank * rollRate > 0) rollRate = 0;
    }
}

export function updateBank(dt: number, pilot: FlightControls, yawError: number): void {
    const f = flight;
    // A straight keyboard loop owns the aircraft's pitch plane through both verticals.
    // Euler heading and bank exchange half a turn there, without a physical roll.
    const pitching = pilot.active && pilot.elevator !== 0;
    if (pitching && !elevatorHeld) {
        elevatorLoop = Math.abs(Math.sin(f.bank)) < .33 && Math.abs(yawError) < .12;
        loopSteering = 0;
    }
    elevatorHeld = pitching;
    if (elevatorLoop) {
        loopSteering += pilot.mouseYawDelta;
        if (!pilot.active || (!pitching && manualPitchRate === 0) || pilot.roll || pilot.rudder ||
            rollTime >= 0 || Math.abs(loopSteering) > .12) elevatorLoop = false;
    }
    if (elevatorLoop) {
        heldBank = undefined;
        turnPitch = undefined;
        rollRate = 0;
        return;
    }
    if (!pilot.active) {
        const bank = clamp(f.turnRate * .4, -.21, .21);
        f.bank += (bank - f.bank) * (1 - Math.exp(-2 * dt));
        return;
    }
    // Lead the roll-out by the time the wings need to respond as the nose
    // closes on the course. A reversal still gets full bank authority.
    const closing = clamp(mouseTurnRate * .13, Math.min(0, yawError), Math.max(0, yawError));
    const automaticBank = clamp((yawError - closing) * 3.85, -1.49, 1.49);
    const manualAxes = pilot.elevator !== 0 || pilot.rudder !== 0;
    const inverted = manualAxes && Math.cos(f.bank) < -.18;
    const levelBank = inverted ? Math.PI : 0;
    const mouseBank = levelBank === 0 ? automaticBank : levelBank - automaticBank;
    const relativeBank = angleDifference(f.bank, levelBank);
    const requestedBank = angleDifference(mouseBank, levelBank);
    if (!manualAxes || pilot.roll !== 0 || rollTime >= 0) {
        heldBank = undefined;
        turnPitch = undefined;
    } else if (pilot.mouseCourse) {
        const trim = (inverted ? -1 : 1) * pilot.mouseYawDelta * 3.85;
        if (heldBank === undefined) {
            heldBank = Math.abs(relativeBank) > Math.abs(requestedBank)
                ? clamp(relativeBank + trim, -1.49, 1.49) : requestedBank;
        } else {
            // An incremental mouse correction trims the established turn.
            // The shrinking gap between the two sights is not a bank command.
            heldBank = clamp(heldBank + trim, -1.49, 1.49);
        }
        if (pilot.elevator === 0 || pilot.rudder !== 0) turnPitch = undefined;
        else if (turnPitch !== undefined || (Math.abs(heldBank) > .4 && Math.abs(relativeBank) > Math.min(1, .85 * Math.abs(heldBank)))) {
            turnPitch = clamp((turnPitch ?? f.pitch) + pilot.mousePitchDelta, -MAX_PITCH, MAX_PITCH);
        }
    }
    const wantedBank = heldBank === undefined ? mouseBank : levelBank + heldBank;
    const bank = f.bank;
    if (pilot.roll !== 0) {
        rollRate += (pilot.roll * 4.35 - rollRate) * (1 - Math.exp(-26 * dt));
    } else if (rollTime < 0 && (heldBank !== undefined || (!manualAxes && (pilot.mouseCourse || manualPitchRate === 0)))) {
        const recoveryRate = Math.abs(bank) > 1.54 && !manualAxes ? 1.7 : 4.4;
        const correction = clamp(angleDifference(wantedBank, bank) * 6.8, -recoveryRate, recoveryRate);
        rollRate += (correction - rollRate) * (1 - Math.exp(-21 * dt));
    } else {
        rollRate *= Math.exp(-9 * dt);
    }
    f.bank = angleDifference(bank + rollRate * dt, 0);
}

export function guidePitch(dt: number, pilot: FlightControls): void {
    const f = flight;
    const north = -Math.cos(f.heading);
    const east = Math.sin(f.heading);
    const water = terrainHeight(f.x, f.z) < 0;
    const clearanceFloor = water ? 2.9 : 9.5;
    let desiredPitch = pilot.active
        ? pilot.aimPitch
        : clamp((283 + 3 * Math.sin(f.elapsed * 0.045) - f.y) * 0.012, -0.16, 0.22);
    // The hands-off pilot follows the terrain. Manual flight follows stick input.
    let safePitch = -0.78;
    if(!pilot.active){
        for (let i = 1; i <= 6; i++) {
            const ahead = f.speed * i * 0.30;
            const aheadHeight = groundHeight(f.x + east * ahead, f.z + north * ahead);
            const margin = aheadHeight > 0 ? 65 : clearanceFloor;
            safePitch = Math.max(safePitch, Math.atan2(aheadHeight + margin - f.y, ahead));
        }
        desiredPitch = Math.max(desiredPitch, safePitch);
    }
    const pullUp = safePitch > f.pitch;
    if (manualPitchRate === 0 && pilot.rudder === 0 && pilot.elevator === 0) {
        const pitchError = desiredPitch - f.pitch;
        const pitchResponse = 6.8 + 3.8 * Math.min(1,Math.abs(pitchError)*2) + .32*f.flaps;
        f.pitch += pitchError * (1 - Math.exp(-(pullUp ? 9 : pitchResponse)*(1-.8*f.stall)*dt));
    }
}

export function guideHeading(dt: number, pilot: FlightControls, yawError: number, authority: number): void {
    const f = flight;
    if (!pilot.active) {
        const bend=Math.sin(lakePhase);
        const halfWidth=lakeRoute.radiusZ*.85;
        const x=lakeRoute.x + halfWidth*bend*bend*bend;
        const z=lakeRoute.z - lakeRoute.radiusX*Math.sin(2*lakePhase);
        const dx=3*halfWidth*bend*bend*Math.cos(lakePhase);
        const dz=-2*lakeRoute.radiusX*Math.cos(2*lakePhase);
        const phaseRate = f.speed * Math.cos(f.pitch) / Math.hypot(dx, dz);
        const course = Math.atan2(dx * phaseRate + .65 * (x - f.x), -dz * phaseRate + .65 * (f.z - z));
        lakePhase = (lakePhase + phaseRate * dt) % (2 * Math.PI);
        f.turnRate = clamp(angleDifference(course, f.heading) * 3, -.54, .54);
        f.heading += f.turnRate * dt;
        return;
    }
    const bank = f.bank;
    // Mouse aim commands heading directly. Aileron input changes only bank,
    // so rolling can leave the jet on the same course or coexist with mouse aim.
    if (elevatorLoop) {
        mouseTurnRate = 0;
        f.turnRate = 0;
        return;
    }
    const steeringAuthority = clamp(f.speed / 82, .65, 1.2);
    const precision = Math.min(1,Math.abs(yawError)/.48);
    const pitchOverride = Math.min(1,Math.abs(manualPitchRate)/.65);
    const yawBlend = 1 - Math.sin(bank)**2 * pitchOverride;
    const requestedTurn = pilot.rudder === 0
        ? clamp(yawError * (4.8 - 1.0 * precision), -1.65, 1.65)*steeringAuthority*yawBlend
        : 0;
    mouseTurnRate += (requestedTurn - mouseTurnRate) * (1 - Math.exp(-19 * dt));
    const mouseTurn = clamp(mouseTurnRate, -Math.abs(yawError)/dt, Math.abs(yawError)/dt);
    f.turnRate = pilot.active ? (pilot.rudder === 0 ? mouseTurn : 0) : Math.sin(bank) * authority;
    f.heading = (f.heading + f.turnRate * dt + Math.PI * 2) % (Math.PI * 2);
}

export function maintainTurnPitch(dt: number, entryPitch: number): void {
    if (turnPitch === undefined) return;
    // In a steep mouse-assisted pull the elevator turns the nose through the
    // bank. Follow the selected inclination through the turn, including reversals.
    flight.pitch = entryPitch + (turnPitch - entryPitch) * (1 - Math.exp(-6 * dt));
}
