import "../main";
import type { Page } from "clay/render";
import { input } from "clay";
import { angleDifference, crash, flight } from "../src/flight";
import { pilot } from "../src/pilot";
import { resetPracticePlane } from "../src/practice-plane";

export default async function checkTurnAndPull(page: Page): Promise<void> {
    await page.waitForFunction(() => flight.elapsed > .15);
    const size = page.viewportSize();
    const x = size.width / 2, y = size.height / 2;
    await page.mouse.move(x, y);
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => input.pointer.locked);
    await page.waitForTimeout(1100);
    for (const side of [-1, 1]) {
        resetPracticePlane();
        const edge = x + side * x * .92;
        await page.mouse.move(edge, y);
        await page.waitForFunction(() => side * flight.bank > 1.12);
        const startPitch = flight.pitch;
        await page.keyboard.down("KeyS");
        let travel = 0, peakPitch = 0, minBank = Math.PI, maxBank = 0;
        let heading = flight.heading;
        const start = flight.elapsed;
        for (let i = 0; flight.elapsed - start < 4; i++) {
            // Fine horizontal corrections after the aim ring catches the nose.
            if (flight.elapsed - start > .6 && i % 6 === 0)
                await page.mouse.move(edge + (i % 12 === 0 ? 3 : -3), y);
            await page.step(1);
            travel += side * angleDifference(flight.heading, heading);
            heading = flight.heading;
            const bank = side * flight.bank;
            minBank = Math.min(minBank, bank);
            maxBank = Math.max(maxBank, bank);
            peakPitch = Math.max(peakPitch, Math.abs(flight.pitch - startPitch));
            if (crash.active) throw new Error("Aircraft crashed during the banked pull");
        }
        console.log("Side, bank range, peak pitch change, turn traveled (radians)", side, minBank, maxBank, peakPitch, travel);
        if (minBank < 1 || maxBank >= Math.PI / 2 || peakPitch > .28 || travel < 4)
            throw new Error("A fine mouse correction during S lost the bank or pitched the nose vertically");
        if (side === 1) {
            const beforeReverse = flight.pitch;
            await page.mouse.move(x * .05, y * .80);
            const commandedPitch = pilot.aimPitch;
            await page.waitForFunction(() => flight.bank < -1.05);
            await page.waitForTimeout(700);
            if (crash.active || flight.pitch < beforeReverse + .04 || Math.abs(flight.pitch - commandedPitch) > .08)
                throw new Error("A diagonal mouse reversal with S held failed to change bank and inclination");
        }
        await page.screenshot({ path: side < 0 ? "sustained-left-turn.png" : "reversed-turn.png" });
        const releaseHeading = flight.heading;
        await page.keyboard.up("KeyS");
        await page.waitForTimeout(1100);
        if (Math.abs(angleDifference(flight.heading, releaseHeading)) > .3)
            throw new Error("Releasing S reversed the established turn");
    }

    // Start the keyboard pull later, while the wings are already rolling
    // out and the heading target has nearly been reached.
    resetPracticePlane();
    await page.keyboard.down("ShiftLeft");
    await page.waitForFunction(() => flight.boost > .9);
    await page.mouse.move(x, y);
    await page.waitForFunction(() => flight.bank > 1);
    await page.waitForFunction(() => flight.bank < .85);
    const latePitch = flight.pitch;
    await page.keyboard.down("KeyS");
    await page.mouse.move(x + 2, y);
    const lateHeading = flight.heading;
    await page.waitForTimeout(1300);
    if (crash.active || flight.bank < .55 || flight.bank > 1.25 ||
        Math.abs(flight.pitch - latePitch) > .15 || angleDifference(flight.heading, lateHeading) < .85)
        throw new Error("Late S press during WEP roll-out lost the existing turn angle");
    await page.keyboard.up("KeyS");
    await page.keyboard.up("ShiftLeft");
}
