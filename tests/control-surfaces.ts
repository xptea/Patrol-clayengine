import "../main";
import type { Page } from "clay/render";
import { scene } from "clay";
import { flight } from "../src/flight";

export default async function run(page: Page): Promise<void> {
    await page.waitForFunction(() => flight.elapsed > .2);
    const size = page.viewportSize();
    await page.mouse.move(size.width/2,size.height/2);
    await page.keyboard.press("Enter");
    flight.y = 800;
    const port = scene.getObjectByName("Port aileron")!;
    const starboard = scene.getObjectByName("Starboard aileron")!;
    const tail = scene.getObjectByName("Port tailplane")!;
    const rudder = scene.getObjectByName("Port rudder")!;
    const flap = scene.getObjectByName("Starboard flap")!;
    await page.keyboard.down("KeyD"); await page.step(10);
    if (port.quaternion.x < .12 || starboard.quaternion.x > -.12) throw new Error("Roll did not move opposing ailerons");
    await page.keyboard.up("KeyD");
    await page.keyboard.down("KeyS"); await page.keyboard.down("KeyE"); await page.step(10);
    if (tail.quaternion.x > -.14 || rudder.quaternion.y < .12) throw new Error("Elevator or rudder failed to deflect");
    await page.keyboard.up("KeyS"); await page.keyboard.up("KeyE");
    await page.keyboard.press("KeyF"); await page.step(35);
    if (flap.quaternion.x < .1) throw new Error("Flap deployment failed");
    await page.step(150);
    await page.mouse.move(size.width*.85,size.height*.25); await page.step(12);
    if (Math.abs(port.quaternion.x) < .05 || Math.abs(tail.quaternion.x) < .02)
        throw new Error(`Mouse surface deflections: aileron ${port.quaternion.x}, tail ${tail.quaternion.x}`);
    await page.screenshot({path:"patrol-surfaces.png"});
}
