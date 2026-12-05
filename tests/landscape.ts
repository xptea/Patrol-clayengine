import type { Page } from "clay/render";
import { camera } from "../src/cameras";
import { presentFrame } from "../src/display";
import { buildWorldStep, paintWorld } from "../src/world";

let ready = false;
export function update(dt: number): void {
    if (!ready) ready = buildWorldStep() >= 1;
    paintWorld(0, 0, 283, 0, 0, false);
    presentFrame(dt, ready);
}

async function photograph(page: Page, x: number, y: number, z: number,
                          atX: number, atY: number, atZ: number, path: string): Promise<void> {
    camera.position.set(x, y, z);
    camera.lookAt(atX, atY, atZ);
    await page.step(2);
    await page.screenshot({ path });
}

export default async function landscape(page: Page): Promise<void> {
    await page.waitForFunction(() => ready);
    camera.fov = 52;
    camera.updateProjectionMatrix();
    await photograph(page, 1170, 465, 65, 2260, 565, 0, "lake-country-alpine-slope.png");
    // Individual treetops cross the sky at the summit and the farther lake at the shore.
    await photograph(page, 0, 110, 0, 0, 110, 800, "south-from-spawn.png");
    await photograph(page, 48, 16, -490, 304, 95, -471, "forest-crest.png");
    await photograph(page, 92.45, 119.3, -192.53, 98.5, 36, -692.5, "forest-shore.png");
    await photograph(page, 0, 295, 37, 0, 245, -243, "clouds-from-cruise.png");
    await photograph(page, 720, 1300, -850, -530, 830, -2600, "clouds-from-above.png");
}
