import type { Page } from "clay/render";
import { camera } from "../src/cameras";
import { presentFrame } from "../src/display";
import { buildWorldStep, paintWorld } from "../src/world";

let ready = false;

export function update(dt: number): void {
    if (!ready) ready = buildWorldStep() >= 1;
    paintWorld(14, 92.45, 119.3, -192.53, 0, false);
    presentFrame(dt, ready);
}

export default async function lakeMotion(page: Page): Promise<void> {
    await page.waitForFunction(() => ready);
    camera.position.set(92.45, 119.3, -192.53);
    camera.fov = 52;
    camera.updateProjectionMatrix();
    // Freeze the waves and pan about one logical pixel per frame at 640×360.
    // Moving through the same crests isolates shimmer caused by sampling.
    const pitch = -0.165;
    for (let frame = 0; frame < 8; frame++) {
        const yaw = 0.012 + frame * 0.00255;
        camera.lookAt(camera.position.x + Math.sin(yaw) * Math.cos(pitch),
            camera.position.y + Math.sin(pitch), camera.position.z - Math.cos(yaw) * Math.cos(pitch));
        await page.screenshot({ path: "lake-motion/frame-" + frame + ".png" });
    }
}
