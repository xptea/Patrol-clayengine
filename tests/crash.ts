import "../main";
import { centerAim } from "../src/pilot";
import type { Page } from "clay/render";
import { crash, flight, spawnSlot, stationPosition } from "../src/flight";
import { missileCount } from "../src/aircraft";
import { groundHeight, terrainHeight } from "../src/world";

function checkCount(expected: number): void {
    const label = document.getElementById("respawn-count")!;
    if (!crash.active || label.textContent !== String(expected)) throw new Error("Incorrect crash countdown");
}

async function approach(page: Page, water: boolean): Promise<void> {
    const prior = crash.serial;
    const previousStation=spawnSlot;
    // Use a real, locally continuous patch of the requested surface.
    let x = 0;
    for (; x < 4000; x += 14) {
        const a = terrainHeight(x, 0), b = terrainHeight(x, -20);
        if (water ? a < -8 && b < -8 : a > 20 && b > 20) break;
    }
    if (x >= 4000) throw new Error("No suitable crash approach");
    flight.x = x; flight.z = 0; flight.heading = 0;
    flight.y = groundHeight(x, 0) + 8; flight.pitch = -.55;
    flight.bank = 0;
    centerAim();
    await page.waitForFunction(() => crash.active);
    if (crash.serial !== prior + 1 || crash.water !== water) throw new Error("Wrong contact surface");
    const impactTime = flight.elapsed - crash.age;
    const ammo = missileCount();
    checkCount(5);
    await page.keyboard.press("Digit1");
    if (missileCount() !== ammo) throw new Error("Gameplay input affected the wreck");
    await page.waitForFunction(() => crash.age > .38);
    await page.screenshot({path: water ? "lake-crash.png" : "ridge-crash.png"});
    await page.keyboard.press("Escape");
    const stopped = crash.age;
    await page.step(20);
    if (crash.age !== stopped) throw new Error("Respawn advanced behind the pause menu");
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => crash.age > 1.03);
    checkCount(4);
    await page.waitForFunction(() => crash.age > 4.05);
    checkCount(1);
    await page.waitForFunction(() => !crash.active);
    const start=stationPosition(spawnSlot);
    if (Math.abs(flight.elapsed - impactTime - 5) > .018 || spawnSlot===previousStation || Math.hypot(flight.x-start.x,flight.z-start.z)>2 ||
        flight.clearance < 200 || flight.boost !== 0 || missileCount() !== 4)
        throw new Error("Respawn timing, position, camera or loadout incorrect");
    if (document.getElementById("crash-notice")!.style.display !== "none") throw new Error("Crash notice persisted");
}

export default async function checkCrashes(page: Page): Promise<void> {
    await page.waitForFunction(() => flight.elapsed > .1);
    await page.keyboard.press("Enter");
    await page.keyboard.press("Digit1");
    await approach(page, false);
    await page.keyboard.press("Digit1");
    await approach(page, true);
    console.log("Land and water crashes passed, including five-second countdown, pause, controls and safe restart");
}
