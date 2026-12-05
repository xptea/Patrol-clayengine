import "../main";
import type { Page } from "clay/render";
import { camera } from "../src/cameras";
import { lakeRoute } from "../src/flight-state";
import { flight } from "../src/flight";
import { activeMap, buildWorldStep, mapNames } from "../src/world";

export default async function measureStartup(page:Page):Promise<void> {
    const start = Date.now();
    await page.waitForFunction(()=>flight.elapsed>0);
    console.log("Time to interactive menu (ms)",Date.now()-start);
    const offsetX=camera.position.x-flight.x, offsetZ=camera.position.z-flight.z;
    await page.step(60);
    if(Math.hypot(camera.position.x-flight.x-offsetX,camera.position.z-flight.z-offsetZ)<1)
        throw new Error("Title camera did not orbit the aircraft");
    await page.locator("#single-mode").click();
    const starts:number[][]=[];
    for(let map=0;map<mapNames.length;map++)starts.push([]);
    for(let visit=0;visit<mapNames.length*10;visit++){
        const map=visit%mapNames.length;
        if(visit>0)await page.locator("#map-choice").click();
        if(activeMap!==map || buildWorldStep()!==1)throw new Error("Picker waited for terrain");
        if(starts[map].includes(lakeRoute.x))throw new Error("Preview reused a start early on "+mapNames[map]);
        starts[map].push(lakeRoute.x);
        const x=flight.x,z=flight.z;
        await page.step(12);
        if(Math.hypot(flight.x-x,flight.z-z)<2 || flight.clearance<=0)
            throw new Error("Preview stopped flying on "+mapNames[map]);
    }
    await page.locator("#map-choice").click();
    if(activeMap!==0 || lakeRoute.x!==starts[0][0])throw new Error("Preview deal failed to wrap");
}
