import "../main";
import { scene } from "clay";
import type { Page } from "clay/render";
import { InstancedMesh } from "three";
import { presentFrame } from "../src/display";
import { crash, flight } from "../src/flight";
import { gun } from "../src/gun";
import { showPause } from "../src/interface";
import { centerAim } from "../src/pilot";
import { groundHeight } from "../src/world";

export default async function run(page: Page): Promise<void> {
    await page.waitForFunction(() => flight.elapsed > .25);
    await page.keyboard.press("Enter");
    flight.x = 610; flight.y = 175; flight.z = 260;
    flight.heading = 0; flight.pitch = -.23; flight.bank = 0;
    centerAim();
    await page.step(30);
    await page.mouse.down({button:"left"});
    await page.step(10);
    await page.mouse.move(page.viewportSize().width * .12, 0);
    await page.step(14);
    await page.screenshot({path:"tracer-flying-burst.png"});
    await page.keyboard.press("Escape");
    const tracers = scene.getObjectByName("Gatling tracers");
    if (!(tracers instanceof InstancedMesh) || !tracers.visible || tracers.count < 3 || crash.active || gun.hits < 1)
        throw new Error("The banked lake burst needs live rounds and water contacts in the same frame");
    showPause(false);
    presentFrame(0,true);
    await page.screenshot({path:"tracer-flight.png"});
    tracers.visible = false;
    presentFrame(0,true);
    await page.screenshot({path:"tracer-flight-reference.png"});
    await page.mouse.up({button:"left"});
    await page.keyboard.press("Escape");
    flight.x=1150; flight.z=0; flight.y=Math.max(groundHeight(1150,0)+155,groundHeight(1450,0)+65);
    flight.heading=Math.PI/2; flight.pitch=-.37; flight.bank=0;
    centerAim();
    await page.step(40);
    await page.mouse.down({button:"left"});
    await page.screenshot({path:"tracer-first-frame.png"});
    await page.mouse.up({button:"left"});
    await page.screenshot({path:"tracer-single-round.png"});
    await page.mouse.down({button:"left"});
    await page.step(14);
    await page.screenshot({path:"tracer-hillside-burst.png"});
}
