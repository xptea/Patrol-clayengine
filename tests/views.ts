import "../main";
import { centerAim } from "../src/pilot";
import type { Page } from "clay/render";
import { flight } from "../src/flight";
import { fireMissile, impactSerial, missileCount } from "../src/aircraft";
import { camera } from "../src/cameras";
import { soundOn } from "../src/sound";

export default async function captureViews(page: Page): Promise<void> {
    await page.step(12);
    await page.screenshot({ path: "loading.png" });
    await page.waitForFunction(() => flight.elapsed >= 0.24);
    await page.screenshot({ path: "title.png" });
    await page.keyboard.press("Enter");
    await page.step(64);
    await page.screenshot({ path: "chase.png" });
    await page.keyboard.press("Escape");
    await page.locator("#sound").click();
    if (soundOn) throw new Error("The sound toggle did not mute");
    await page.locator("#sound").click();
    if (!soundOn) throw new Error("The sound toggle did not restore audio");
    await page.locator("#resume").click();
    for (const key of ["KeyV", "F2", "F3", "F5"] as const) {
        await page.keyboard.press(key);
        await page.step(70);
        const dx = camera.position.x - flight.x, dz = camera.position.z - flight.z;
        const aft = dz * Math.cos(flight.heading) - dx * Math.sin(flight.heading);
        if (aft < 15) throw new Error(key + " moved the camera out of chase view");
    }
    if (document.getElementById("view-button")) throw new Error("Camera selector is present");
    flight.pitch = -.075;
    centerAim();
    await page.step(42);
    fireMissile(false);
    if (missileCount() !== 3) throw new Error("Missile rail did not empty");
    await page.waitForFunction(() => impactSerial() > 0);
    await page.step(27);
    await page.screenshot({ path:"strike.png" });
    await page.waitForFunction(() => missileCount() === 4);
}
