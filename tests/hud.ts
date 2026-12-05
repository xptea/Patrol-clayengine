import "../main";
import type { Page } from "clay/render";
import { flight, resetPatrolSpawn } from "../src/flight";
import { chooseAircraft, settleAircraft } from "../src/aircraft";
import { aircraftNames, fleetState } from "../src/fleet-layout";
import { activeMap, mapNames, loadPatrolMap } from "../src/world";

function box(id: string): DOMRect { return document.getElementById(id)!.getBoundingClientRect(); }

export default async function checkScale(page: Page): Promise<void> {
    await page.waitForFunction(() => flight.elapsed > .1);
    await page.locator("#single-mode").click();
    await page.locator("#launch").click();
    await page.step(64);
    if(document.getElementById("patrol-mission")!.textContent!=="")
        throw new Error("Untimed free-for-all should have no match label");
    const viewport = page.viewportSize();
    const w = viewport.width, h = viewport.height;
    const spd = box("spd"), left = box("telemetry"), stores = box("stores");
    const pause = box("pause-button"), heading = box("bearing-line");
    const gun = box("gun-meter"), ammo = box("missile-stock"), bomb = box("bomb-status");
    if (spd.height < Math.min(.022*h, .014*w) || heading.height < Math.min(.02*h, .014*w)) throw new Error("HUD text is undersized");
    if (left.left < w*.04 || h-left.bottom < h*.04 || h-stores.bottom < h*.04 ||
        w-stores.right < w*.04 || pause.top < h*.03)
        throw new Error("HUD margin failed");
    if (Math.abs(heading.left+heading.width*.5-w*.5) > w*.015 || stores.top <= heading.bottom) throw new Error("Compass overlap or alignment failed");
    if (stores.left <= left.right ||
        stores.top < h*.5 || gun.width <= 0 || ammo.width <= 0 || gun.bottom > ammo.top ||
        ammo.bottom > bomb.top || document.getElementById("bomb-state")!.textContent !== "READY")
        throw new Error("Bottom-right weapon readouts are missing or overlapping");
    await page.screenshot({path:"hud-"+w+"x"+h+".png"});
    for (let map = 0; map < mapNames.length; map++) {
        loadPatrolMap(map);
        resetPatrolSpawn();
        for (let plane = 0; plane < aircraftNames.length; plane++) {
            if (fleetState.index !== plane) { chooseAircraft(1); settleAircraft(); }
            await page.step(2);
            if (activeMap !== map || fleetState.index !== plane) throw new Error("Selection did not take effect");
            for (const id of ["gun-meter","flare-status","missile-stock","bomb-status"]) {
                const row = box(id);
                if (row.width <= 0 || row.left < w*.5 || row.top < h*.5 ||
                    row.right > w*.96 || row.bottom > h*.96)
                    throw new Error(id + " moved outside the bottom right on " + aircraftNames[plane] + " / " + mapNames[map]);
            }
            if (document.querySelectorAll(".stores").length !== 1 || box("touch-pad").width > 0)
                throw new Error("Unexpected additional weapon display during mouse flight");
        }
    }
    console.log("HUD size and insets passed",w,h,spd.height,left.left,h-left.bottom);
}
