import "../main";
import type { Page } from "clay/render";
import { scene } from "clay";
import { flight, crash, outsideSeconds } from "../src/flight";
import { centerAim, pilot } from "../src/pilot";
import { outsidePatrol, lakePatrolBounds, setPatrolCourse } from "../src/world";
import { hitPracticePlane, resetPracticePlane, seeker, targetExists } from "../src/practice-plane";
import { missileThreat } from "../src/aircraft";

export default async function run(page: Page): Promise<void> {
    await page.waitForFunction(() => flight.elapsed > .2);
    flight.y = 1050;
    flight.pitch = 0;
    centerAim();
    await page.keyboard.press("Enter");
    if(document.getElementById("patrol-mission")!.textContent!=="")
        throw new Error("Intercept navigation readout appeared during flight");
    const startX=flight.x, startZ=flight.z;
    if(outsidePatrol(startX,startZ))throw new Error("Flight started outside Lake Country");
    await page.waitForFunction(() => missileThreat.incoming);
    const before = missileThreat.position.clone();
    hitPracticePlane(seeker.generation);
    await page.step(3);
    if (!missileThreat.incoming || before.distanceTo(missileThreat.position)<1)
        throw new Error("Killing the launcher interrupted the airborne missile");
    if (document.getElementById("patrol-mission")!.textContent!=="")
        throw new Error("Return navigation readout appeared after intercept");
    await page.waitForFunction(() => !missileThreat.incoming || crash.active);
    await page.step(2);
    if (crash.active) {
        await page.waitForFunction(() => !crash.active);
        await page.waitForFunction(() => targetExists(seeker.generation) && !missileThreat.incoming);
        hitPracticePlane(seeker.generation);
    }
    flight.x = 0; flight.z = 0; flight.y=1050;
    await page.step(2);
    if(document.getElementById("patrol-mission")!.textContent!=="PATROL COMPLETE")
        throw new Error(`Returning home did not complete the patrol. Hits ${seeker.hits}, crash ${crash.active}, incoming ${missileThreat.incoming}`);
    const warning = document.getElementById("area-warning")!;
    resetPracticePlane();
    const {east,north}=lakePatrolBounds;
    setPatrolCourse(1700,1900,Math.PI/2);
    if(outsidePatrol(0,-north+1) || outsidePatrol(0,north-1) ||
        outsidePatrol(east-1,0) || outsidePatrol(-east+1,0) ||
        !outsidePatrol(0,-north-1) || !outsidePatrol(0,north+1) ||
        !outsidePatrol(east+1,0) || !outsidePatrol(-east-1,0) ||
        !outsidePatrol(6144,0) || !outsidePatrol(-6144,0))
        throw new Error("Lake boundary did not stay on the original map tile");
    flight.z=0;
    flight.y = 1200; flight.pitch = 0; centerAim();
    flight.x = lakePatrolBounds.east + 50;
    await page.step(5);
    if (!warning.textContent.includes("10s")) throw new Error(`Missing boundary warning: ${warning.textContent}, outside ${outsideSeconds}, crashed ${crash.active}`);
    flight.x = 0;
    await page.step(1);
    if (warning.textContent !== "" || outsideSeconds > 0) throw new Error("Boundary warning failed to reset");
    flight.x = -lakePatrolBounds.east - 450;
    flight.y = 1200; flight.heading=0; flight.pitch=0; centerAim();
    await page.waitForFunction(() => outsideSeconds > 9.8);
    if (crash.active || !warning.textContent.includes("1s")) throw new Error("Early boundary expiry");
    await page.waitForFunction(() => crash.active);
    if (!crash.falling || !scene.getObjectByName("Falling player wreck")!.visible)
        throw new Error("Expired patrol timer did not destroy the aircraft");
    await page.waitForFunction(()=>!crash.active);
    if (outsidePatrol(flight.x,flight.z) || Math.hypot(flight.x-startX,flight.z-startZ)>10)
        throw new Error("Respawn did not return to the original Lake Country departure");
}
