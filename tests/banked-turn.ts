import { advanceFlight, angleDifference, crash, flight } from "../src/flight";
import type { FlightControls } from "../src/flight";

export default async function checkBankedTurns(): Promise<void> {
    for (const side of [-1, 1]) {
        for (const [elevator, rudder] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1]]) {
            flight.x = 0; flight.y = 900; flight.z = 0; flight.bank = 0;
            flight.pitch = .32; flight.heading = 0; flight.speed = 82;
            const pilot: FlightControls = {
                active: true, mouseCourse: true, mouseYawDelta: 0, mousePitchDelta: 0, aimYaw: side * 2.3, aimPitch: .32,
                roll: 0, elevator: 0, rudder: 0, throttle: 1, flaps: 0, gear: false, airbrake: false, boost: false
            };
            for (let frame = 0; frame < 300; frame++) {
                pilot.mouseYawDelta = frame === 56 ? -side * 2.3 : 0;
                if (frame === 26) { pilot.elevator = elevator; pilot.rudder = rudder; }
                if (frame === 56) pilot.aimYaw = flight.heading - side * 2.3;
                if (frame === 150) { pilot.elevator = 0; pilot.rudder = 0; }
                advanceFlight(1 / 60, pilot);
                if (Math.abs(flight.bank) >= Math.PI / 2 || crash.active)
                    throw new Error(`Mouse turn flipped or crashed at frame ${frame}, side ${side}, elevator ${elevator}, rudder ${rudder}, bank ${flight.bank}`);
            }
            if (Math.abs(flight.bank) > .07 || Math.abs(angleDifference(pilot.aimYaw, flight.heading)) > .02)
                throw new Error(`Failed to settle, side ${side}, elevator ${elevator}, rudder ${rudder}, bank ${flight.bank}, heading error ${angleDifference(pilot.aimYaw, flight.heading)}`);
        }
    }
    console.log("Passed hard left and right turn reversals with elevator and rudder");
}
