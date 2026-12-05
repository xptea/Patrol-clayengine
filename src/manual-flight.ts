import { Euler, Quaternion, Vector3 } from "three";
import { angleDifference, crash, flight } from "./flight-state";
import type { FlightControls } from "./flight-state";
const attitude = new Quaternion();
const pitchStep = new Quaternion();
const pitchAxis = new Vector3(1, 0, 0);
const rudderAxis = new Vector3(0, 1, 0);
const angles = new Euler(0, 0, 0, "YXZ");
export let rollTime = -1;
export let manualPitchRate = 0;
let rollDirection = 1;

export function startRoll(): void {
    if (crash.active || rollTime >= 0) return;
    rollTime = 0;
    rollDirection = flight.bank < -0.1 ? -1 : 1;
}

export function resetManualFlight(): void {
    rollTime = -1;
    manualPitchRate = 0;
}

export function updateElevator(dt: number, pilot: FlightControls): void {
    const f = flight;
    const elevatorRate = pilot.elevator * (1.43 + 0.26 * f.flaps);
    manualPitchRate += (elevatorRate - manualPitchRate) * (1 - Math.exp(-(pilot.elevator ? 29 : 12) * dt));
    if (Math.abs(manualPitchRate) < .028) manualPitchRate = 0;
}

export function rotateAircraft(dt: number, pilot: FlightControls, authority: number, oldHeading: number): void {
    const f = flight;
    if (manualPitchRate !== 0 || pilot.rudder !== 0) {
        angles.set(f.pitch, -f.heading, -f.bank, "YXZ");
        attitude.setFromEuler(angles);
        attitude.multiply(pitchStep.setFromAxisAngle(pitchAxis, manualPitchRate * dt));
        attitude.multiply(pitchStep.setFromAxisAngle(rudderAxis, -pilot.rudder * .74 * authority * dt));
        angles.setFromQuaternion(attitude, "YXZ");
        f.pitch = angles.x;
        f.heading = (-angles.y + 2 * Math.PI) % (2 * Math.PI);
        f.bank = -angles.z;
        f.turnRate = angleDifference(f.heading,oldHeading)/dt;
    }
    if (rollTime >= 0) {
        // The touch roll button supplies a single full roll.
        const progress = Math.min(1, rollTime + dt / 0.92);
        const before = rollTime * rollTime * (3 - 2 * rollTime);
        const after = progress * progress * (3 - 2 * progress);
        f.bank = angleDifference(f.bank + rollDirection * Math.PI * 2 * (after - before), 0);
        rollTime = progress >= 1 ? -1 : progress;
    }
}
