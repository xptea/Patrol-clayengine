import "../main";
import { scene } from "clay";
import type { Page } from "clay/render";
import { missileThreat } from "../src/aircraft";
import { crash, flight } from "../src/flight";
import { centerAim } from "../src/pilot";

export default async function run(page:Page):Promise<void>{
    await page.waitForFunction(()=>flight.elapsed>.2);
    flight.y=1050; flight.pitch=0; centerAim();
    await page.keyboard.press("Enter");
    await page.waitForFunction(()=>missileThreat.incoming);
    await page.waitForFunction(()=>crash.active);
    const wreck=scene.getObjectByName("Falling player wreck")!;
    if(crash.collision || !crash.falling || !wreck.visible || Math.hypot(crash.vx,crash.vz)<45)
        throw new Error("The missile hit did not leave a moving player wreck");
    const startX=crash.x,startZ=crash.z,startVy=crash.vy;
    await page.step(45);
    if(Math.hypot(crash.x-startX,crash.z-startZ)<30 || crash.vy>=startVy-15 || Math.abs(crash.age-.75)>.04)
        throw new Error("The wreck lost its momentum or failed to count down in the air");
    await page.screenshot({path:"missile-wreck-falling.png"});
    await page.waitForFunction(()=>!crash.active);
    if(wreck.visible || crash.falling) throw new Error("Player wreck survived respawn");
}
