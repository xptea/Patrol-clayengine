import "../main";
import { scene } from "clay";
import type { Page } from "clay/render";
import { camera } from "../src/cameras";
import { updateAircraft } from "../src/aircraft";
import { presentFrame } from "../src/display";
import { flight } from "../src/flight";
import { showPause } from "../src/interface";
import { centerAim } from "../src/pilot";

export default async function run(page: Page): Promise<void> {
    await page.waitForFunction(()=>flight.elapsed>.25);
    await page.keyboard.press("Enter");
    flight.x=0; flight.y=750; flight.z=650; flight.heading=0; flight.pitch=0; flight.bank=0;
    centerAim();
    await page.step(300);
    await page.keyboard.press("Escape");
    showPause(false);
    camera.position.set(flight.x+275,flight.y+45,flight.z-90);
    camera.lookAt(flight.x,flight.y,flight.z+165);
    updateAircraft(0,flight.x,flight.y,flight.z,flight.heading,flight.pitch,flight.bank,flight.boost,true);
    if (scene.getObjectByName("Port exhaust smoke") || scene.getObjectByName("Starboard exhaust smoke"))
        throw new Error("Healthy aircraft still has a smoke plume");
    presentFrame(0,true);
    await page.screenshot({path:"rear-smoke.png"});
}
