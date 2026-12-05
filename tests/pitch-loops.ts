import "../main";
import type { Page } from "clay/render";
import { Euler, Quaternion, Vector3 } from "three";
import { camera } from "../src/cameras";
import { crash, flight } from "../src/flight";
import { centerAim } from "../src/pilot";
import { targetPosition } from "../src/practice-plane";

export default async function run(page: Page): Promise<void> {
    await page.waitForFunction(() => flight.elapsed > .2);
    const size = page.viewportSize();
    await page.mouse.move(size.width / 2, size.height / 2);
    await page.keyboard.press("Enter");
    flight.y = 1800;
    const angles = new Euler(0, 0, 0, "YXZ"), attitude = new Quaternion();
    const wingAxis = new Vector3(), currentAxis = new Vector3();
    for (const key of ["KeyS", "KeyW"] as const) {
        flight.bank = 0; flight.pitch = 0;
        centerAim();
        targetPosition.y = flight.y + 4500;
        await page.waitForTimeout(1400);
        // Leave a small live mouse course, as during normal hand-flown straight flight.
        await page.mouse.move(size.width / 2 + (key === "KeyS" ? 4 : -4), size.height / 2);
        await page.keyboard.down(key);
        attitude.setFromEuler(angles.set(flight.pitch, -flight.heading, -flight.bank, "YXZ"));
        wingAxis.set(1,0,0).applyQuaternion(attitude);
        const previous = attitude.clone(), eye = camera.quaternion.clone();
        let travelled = 0, peakCameraRate = 0, worstRoll = 0;
        while (travelled < 4 * Math.PI) {
            const before = flight.elapsed;
            await page.step(1);
            const dt = flight.elapsed - before;
            if (dt <= 0 || crash.active) throw new Error("Interrupted pitch loop");
            attitude.setFromEuler(angles.set(flight.pitch, -flight.heading, -flight.bank, "YXZ"));
            const step = previous.angleTo(attitude);
            travelled += step;
            currentAxis.set(1,0,0).applyQuaternion(attitude);
            worstRoll = Math.max(worstRoll, currentAxis.distanceTo(wingAxis));
            peakCameraRate = Math.max(peakCameraRate, eye.angleTo(camera.quaternion) / dt);
            if (worstRoll > .045 || step > dt * 2 || peakCameraRate > 2.7 || Math.abs(flight.turnRate) > .15)
                throw new Error(`${key} left the pitch plane or spun the chase camera: wing drift ${worstRoll}, view rate ${peakCameraRate}, body step ${step}`);
            eye.copy(camera.quaternion); previous.copy(attitude);
        }
        await page.keyboard.up(key);
        console.log(key, "two loops, maximum wing-axis drift", worstRoll, "peak camera rad/s", peakCameraRate);
        await page.waitForTimeout(650);
    }
}
