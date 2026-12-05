import "../main";
import type { Page } from "clay/render";
import { flight, resetPatrolSpawn } from "../src/flight";
import { centerAim, pilot } from "../src/pilot";
import { activeMap, buildWorldStep, hitsLandmark, loadPatrolMap, terrainHeight } from "../src/world";

export default async function patrolMaps(page:Page):Promise<void> {
    await page.screenshot({path:"patrol-loading-screen.png"});
    await page.waitForFunction(()=>flight.elapsed>.1);
    await page.locator("#single-mode").click();
    await page.locator("#aircraft-next").click();
    await page.step(48);
    for(let choice=1;choice<=4;choice++) {
        await page.locator("#map-choice").click();
        await page.step(1);
        if(document.getElementById("flight-compass")!.getBoundingClientRect().width<1) throw new Error("Missing briefing compass");
        if(activeMap!==choice%4 || buildWorldStep()!==1)
            throw new Error("Map selection required another terrain build");
    }
    await page.locator("#map-choice").click();
    await page.locator("#map-choice").click();
    await page.waitForFunction(()=>activeMap===2 && terrainHeight(0,0)>400 && flight.clearance>0);
    await page.locator("#map-prev").click();
    await page.waitForFunction(()=>activeMap===1 && terrainHeight(-105,-970)>600 && flight.clearance>0);
    await page.step(80);
    if(pilot.active || document.getElementById("map-name")!.textContent!=="Frosthook Fjord")
        throw new Error("Map preview launched early or displayed the wrong map");
    await page.screenshot({path:"live-map-picker.png"});
    const previewX=flight.x,previewZ=flight.z;
    await page.locator("#launch").click();
    await page.waitForFunction(()=>pilot.active);
    if(activeMap!==1 || Math.hypot(flight.x-previewX,flight.z-previewZ)>15 || terrainHeight(-105,-970)<600)
        throw new Error("Frosthook briefing did not launch at the fjord entrance");
    async function checkCompass():Promise<void>{
        for(const degrees of [90,270]){
            flight.heading=degrees*Math.PI/180;centerAim();
            await page.step(1);
            const reading=document.getElementById("bearing-line")!;
            if(reading.getBoundingClientRect().width<1 || !reading.textContent.endsWith(String(degrees).padStart(3,"0")+"°"))
                throw new Error("Compass failed at "+degrees+" on map "+activeMap);
        }
    }
    await checkCompass();
    await page.step(80);
    await page.screenshot({path:"frosthook-flight.png"});

    loadPatrolMap(2);
    while(buildWorldStep()<1) await page.step();
    resetPatrolSpawn();
    if(!hitsLandmark(0,195,1593) || hitsLandmark(0,100,1593) || terrainHeight(0,0)<400)
        throw new Error("Red Mesa arch or central mesa missing");
    await checkCompass();
    await page.step(5);
    await page.screenshot({path:"red-mesa-flight.png"});

    loadPatrolMap(3);
    while(buildWorldStep()<1) await page.step();
    resetPatrolSpawn();
    if(terrainHeight(0,-590)>=0 || terrainHeight(0,700)>=0 || !hitsLandmark(2370,158,-495))
        throw new Error("Cinder Strait lagoon, passage or lighthouse missing");
    await checkCompass();
    await page.step(5);
    await page.screenshot({path:"cinder-strait-flight.png"});
}
