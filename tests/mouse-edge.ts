import "../main";
import type { Page } from "clay/render";
import { input } from "clay";
import { angleDifference, flight } from "../src/flight";
import { resetPracticePlane } from "../src/practice-plane";
import { centerAim, pilot } from "../src/pilot";

export default async function checkMouseEdge(page: Page): Promise<void> {
    await page.waitForFunction(() => flight.elapsed > .15);
    const viewport = page.viewportSize();
    const x = viewport.width / 2, y = viewport.height / 2;
    await page.mouse.move(x, y);
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => input.pointer.locked);
    await page.step(65);
    flight.y = 800;
    centerAim();
    await page.mouse.move(x * .04, y);
    await page.step(1);
    const target = pilot.aimYaw;
    const initialError = Math.abs(angleDifference(target,flight.heading));
    await page.step(20);
    const box = document.getElementById("aim-point")!.getBoundingClientRect();
    const remainingOffset = (x - box.left - box.width / 2) / x;
    console.log("Left sweep heading change", initialError, "remaining screen offset", remainingOffset);
    if (remainingOffset < .6 || initialError < 1 || pilot.aimYaw !== target)
        throw new Error("A full left sweep lost its target or returned to center too quickly");
    await page.waitForFunction(() => Math.abs(angleDifference(target,flight.heading)) < .015);

    await page.step(40);
    for (const destination of [x * .98, x * .04]) {
        resetPracticePlane();
        await page.keyboard.down("KeyS");
        await page.mouse.move(destination, y);
        await page.step(100);
        const ring = document.getElementById("aim-point")!;
        const box = ring.getBoundingClientRect();
        const radius = Math.hypot((box.left + box.width / 2 - x) / x,
            (box.top + box.height / 2 - y) / y);
        const heading = flight.heading, pitch = flight.pitch;
        const separation = Math.hypot(angleDifference(pilot.aimYaw,heading), pilot.aimPitch-pitch);
        console.log("Held S ring offset and course error", radius, separation);
        if (radius > .15 || separation > .06)
            throw new Error("Ring failed to settle back to the center during the keyboard pull");
        await page.keyboard.up("KeyS");
        await page.step(1);
        const released = ring.getBoundingClientRect();
        if (Math.hypot(released.left - box.left, released.top - box.top) > .05 * y)
            throw new Error("Ring jumped on elevator release");
        await page.step(64);
        if (Math.abs(angleDifference(flight.heading,heading)) > .28 || Math.abs(flight.pitch-pitch) > .18)
            throw new Error("S release steered the nose back toward the old mouse course");
    }
}
