import "../main";
import { centerAim } from "../src/pilot";
import type { Page } from "clay/render";
import { flight } from "../src/flight";

async function checkBearing(page: Page, degrees: number, label: string): Promise<void> {
    flight.heading = degrees * Math.PI / 180;
    centerAim();
    // Let the normal flight and deck loops publish the new reading.
    await page.step(1);
    const bearing = document.getElementById("bearing-line");
    if (bearing === undefined || bearing.textContent !== label) {
        const actual = bearing?.textContent ?? "(missing)";
        throw new Error("Expected " + label + ", got " + actual);
    }
    const box = await page.locator("#bearing-line").boundingBox();
    if (box === null || box.width < 1 || box.height < 1) throw new Error("Compass is hidden");
    const viewport = page.viewportSize();
    if (Math.abs(box.x + box.width / 2 - viewport.width / 2) > viewport.width * 0.03 ||
            box.y + box.height > viewport.height * 0.25) throw new Error("Compass is outside the top-center area");
}

export default async function verifyCompass(page: Page): Promise<void> {
    await page.waitForFunction(() => flight.elapsed > 0.1);
    await page.keyboard.press("Enter");
    await page.step(100);
    await checkBearing(page, 0, "N 000°");
    await checkBearing(page, 90, "E 090°");
    await checkBearing(page, 180, "S 180°");
    await checkBearing(page, 270, "W 270°");
    await checkBearing(page, 345, "NNW 345°");
    await checkBearing(page, 359, "N 359°");
    await checkBearing(page, 359.8, "N 000°");
    await checkBearing(page, 360, "N 000°");

    await page.keyboard.down("KeyD");
    await page.waitForFunction(() => Math.abs(flight.bank) >= 2.9);
    await page.keyboard.up("KeyD");
    flight.bank = Math.PI;
    await checkBearing(page, 345, "NNW 345°");
    if (Math.abs(flight.bank) < 2) throw new Error("Roll ended before the bearing check");
    await page.screenshot({ path: "compass-roll.png" });


}
