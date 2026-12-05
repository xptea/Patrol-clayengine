import "../main";
import { centerAim } from "../src/pilot";
import type { Page } from "clay/render";
import { scene } from "clay";
import { flight } from "../src/flight";
import { fireMissile, impactSerial, missileCount } from "../src/aircraft";
import { groundHeight } from "../src/world";

// Reproducible approaches to a low island and an open channel. Guidance,
// release, contact tests and effects all run in the regular gameplay loop.
async function approach(page: Page, x: number, z: number, altitude: number, frame: string): Promise<void> {
    flight.x=x; flight.z=z; flight.y=altitude;
    flight.pitch=0; flight.heading=0; flight.bank=0;
    centerAim();
    const n=impactSerial();
    await page.step(35);
    fireMissile(false);
    await page.waitForFunction(()=>impactSerial()>n);
    await page.step(32);
    await page.screenshot({path:frame});
    await page.waitForFunction(()=>missileCount()===4);
}
export default async function captureImpacts(page: Page): Promise<void> {
    await page.waitForFunction(()=>flight.elapsed>0.24);
    await page.keyboard.press("Enter");
    await page.step(64);
    await approach(page,308,100,115,"island-impact.png");
    await approach(page,93,-25,108,"lake-impact.png");
    // Fire into the actual sunlit rock face from its downhill side.
    const targetX=1475, targetZ=-1845, height=groundHeight(targetX,targetZ);
    flight.x=targetX-217.5; flight.z=targetZ-135; flight.y=height+45;
    flight.heading=Math.atan2(145,-90); flight.pitch=-.16; flight.bank=0;
    centerAim();
    await page.step(28);
    const before=impactSerial();
    fireMissile(false);
    await page.waitForFunction(()=>impactSerial()>before);
    let onRock=false;
    for (const obj of scene.children) {
        if (obj.name !== "Ejecta and smoke" || !obj.visible) continue;
        const x=obj.position.x, z=obj.position.z;
        if (Math.hypot(x-targetX,z-targetZ) > 100) continue;
        const dx=(groundHeight(x+3,z)-groundHeight(x-3,z))/6;
        const dz=(groundHeight(x,z+3)-groundHeight(x,z-3))/6;
        if (groundHeight(x,z)>400 && Math.hypot(dx,dz)>.5) onRock=true;
    }
    if(!onRock)throw new Error("Missile did not register on the high rock slope");
    await page.step(24);
    await page.screenshot({path:"mountain-impact-in-flight.png"});
}
