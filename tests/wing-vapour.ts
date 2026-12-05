import "../main";
import type { Page } from "clay/render";
import { scene, Trail } from "clay";
import { flight } from "../src/flight";

export default async function checkCleanWingtips(page:Page):Promise<void>{
    await page.waitForFunction(()=>flight.elapsed>.2);
    await page.keyboard.press("Enter");
    await page.keyboard.down("ShiftLeft");
    await page.waitForFunction(()=>flight.boost>.95);
    const jet=scene.getObjectByName("Patrol | Kestrel 07")!;
    for(const node of scene.children){
        if(node instanceof Trail && node.attachment0?.parent===jet)
            throw new Error("An aircraft-mounted white ribbon remains");
    }
    await page.keyboard.up("ShiftLeft");
}
