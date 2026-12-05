import "../main";
import type { Page } from "clay/render";
import { advanceFlight, angleDifference, flight } from "../src/flight";
import { camera, positionCamera } from "../src/cameras";
import { pilot } from "../src/pilot";
import { Vector3 } from "three";
import { groundHeight, readStandingTree } from "../src/world";

export default async function run(page:Page):Promise<void> {
    await page.waitForFunction(()=>flight.elapsed>.2);
    const tree={x:0,y:0,z:0,kind:0};
    let count=0;
    for(let j=0;j<384;j++)for(let i=0;i<384;i++){
        if(!readStandingTree(i,j,tree))continue;
        count++;
        if(tree.y>300)throw new Error("Tree above rocky treeline");
        const dx=(groundHeight(tree.x+12,tree.z)-groundHeight(tree.x-12,tree.z))/24;
        const dz=(groundHeight(tree.x,tree.z+12)-groundHeight(tree.x,tree.z-12))/24;
        if(tree.y>85 && dx*dx+dz*dz>.39)throw new Error("Tree planted on a steep rock face");
    }
    if(count<2000)throw new Error("Lowland forest disappeared");
    const opening = flight.heading;
    await page.waitForTimeout(8000);
    if (Math.abs(angleDifference(flight.heading, opening)) > .09)
        throw new Error("Title flight turns too sharply in its opening eight seconds");
    await page.screenshot({path:"title-lake-route.png"});

    // Follow an entire circuit with the same pilot and chase camera as the title screen.
    const direction = new Vector3();
    camera.getWorldDirection(direction);
    let cameraYaw = Math.atan2(direction.x, -direction.z);
    let left = false, right = false, peakTurn = 0, peakPan = 0, peakBank = 0;
    const dt = 1 / 30;
    for (let i = 0; i < 240 * 30; i++) {
        const yaw = flight.heading;
        advanceFlight(dt, pilot);
        positionCamera(dt);
        camera.getWorldDirection(direction);
        const pan = Math.atan2(direction.x, -direction.z);
        peakPan = Math.max(peakPan, Math.abs(angleDifference(pan, cameraYaw)) / dt);
        peakTurn = Math.max(peakTurn, Math.abs(angleDifference(flight.heading, yaw)) / dt);
        peakBank = Math.max(peakBank, Math.abs(flight.bank));
        cameraYaw = pan;
        left = left || flight.bank < -.10;
        right = right || flight.bank > .10;
        if (flight.y < groundHeight(flight.x, flight.z)) throw new Error("Title flight crossed the terrain");
    }
    const degrees = 180 / Math.PI;
    console.log("Peak flyover turn and camera pan (deg/s), bank (deg)", peakTurn * degrees, peakPan * degrees, peakBank * degrees);
    if (!left || !right || peakTurn * degrees > 6.5 || peakPan * degrees > 6.5 || peakBank * degrees > 12.5)
        throw new Error("Title bank or camera pan outside the gentle flyover range");
}
