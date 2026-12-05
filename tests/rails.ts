import "../main";
import { scene } from "clay";
import type { Page } from "clay/render";
import { Vector3 } from "three";
import { fireMissile, missileCount } from "../src/aircraft";
import { flight } from "../src/flight";

export default async function releaseUnderWing(page: Page): Promise<void> {
    await page.waitForFunction(() => flight.elapsed > .1);
    await page.keyboard.press("Enter");
    await page.keyboard.down("KeyD");
    await page.step(14);
    await page.keyboard.up("KeyD");
    const rail = scene.getObjectByName("Port outer store")!;
    const projectile = scene.getObjectByName("Fired missile")!;
    const origin = new Vector3(), down = new Vector3(0,-1,0);
    rail.getWorldPosition(origin);
    rail.localToWorld(down).sub(origin).normalize();
    if (rail.position.y >= -.5 || flight.bank < .42) throw new Error("Invalid underwing fixture");
    if (!fireMissile() || rail.visible || missileCount() !== 3) throw new Error("Loaded rail failed to release");
    const position = new Vector3();
    projectile.getWorldPosition(position);
    if (position.distanceTo(origin) > .001) throw new Error("Release origin differs from mounted store");
    const forward = new Vector3(Math.sin(flight.heading)*Math.cos(flight.pitch), Math.sin(flight.pitch),
        -Math.cos(flight.heading)*Math.cos(flight.pitch));
    const speed = flight.speed, releasedAt = flight.elapsed;
    await page.waitForFunction(() => flight.elapsed - releasedAt >= .10);
    projectile.getWorldPosition(position);
    position.sub(origin).addScaledVector(forward, -speed*(flight.elapsed-releasedAt));
    if (position.dot(down) < 1.15 || projectile.children[1].visible) throw new Error("Missile failed to drop clear before ignition");
    await page.waitForFunction(() => flight.elapsed - releasedAt >= .22);
    if (!projectile.children[1].visible) throw new Error("Motor failed to light");
    await page.screenshot({path:"underwing-launch.png"});
    await page.waitForFunction(() => missileCount() === 4);
}
