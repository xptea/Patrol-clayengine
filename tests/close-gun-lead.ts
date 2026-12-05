import "../main";
import { scene } from "clay";
import type { Page } from "clay/render";
import { Vector3 } from "three";
import { updateAircraft } from "../src/aircraft";
import { camera } from "../src/cameras";
import { presentFrame } from "../src/display";
import { flight } from "../src/flight";
import { updateGun } from "../src/gun";
import { showPause, updateAim } from "../src/interface";
import { pilot } from "../src/pilot";
import { opponentRotation, seeker, targetPosition, targetVelocity, updatePracticePlane } from "../src/practice-plane";

export default async function run(page: Page): Promise<void> {
    await page.waitForFunction(() => flight.elapsed > .2);
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => seeker.generation > 0);
    await page.waitForTimeout(1200);
    await page.keyboard.press("Escape");
    showPause(false);
    flight.x=0; flight.y=800; flight.z=0; flight.heading=0; flight.pitch=0; flight.bank=0;
    camera.position.set(-.55,807.6,32);
    camera.lookAt(0,800,-280);
    const rook=scene.getObjectByName("Practice aircraft")!;
    const marker=document.getElementById("gun-lead")!;
    const label=document.getElementById("aircraft-label")!;
    targetPosition.set(-18,800,-209);
    seeker.enabled=true;
    for(let i=0;i<25;i++)updatePracticePlane(1/60,0,800,0);
    targetPosition.set(-18,800,-209);
    rook.position.copy(targetPosition);
    updateGun(0,false,true);
    for(const side of [-1,1]){
        rook.rotation.set(0,-side*1.05,0,"YXZ");
        opponentRotation.setFromEuler(rook.rotation);
        targetVelocity.set(0,0,-140).applyQuaternion(opponentRotation);
        updateAircraft(0,flight.x,flight.y,flight.z,flight.heading,flight.pitch,flight.bank,0,true);
        updateAim(pilot);
        if (!seeker.locked || !label.textContent.includes("0.21 km") || marker.style.display!=="block" ||
            parseFloat(marker.style.width)>parseFloat(marker.style.fontSize)*1.4)
            throw new Error(`Close crossing should show the short-gap cue: ${side}, ${label.textContent}, ${marker.style.display}, length ${marker.style.width}`);
        if(side===1){
            presentFrame(0,true);
            await page.screenshot({path:"close-crossing-cue.png"});
        }
    }
    targetVelocity.copy(new Vector3().subVectors(targetPosition, camera.position)).normalize().multiplyScalar(140);
    updateAim(pilot);
    if(marker.style.display!=="none")throw new Error("A cue overlapping the aircraft stayed visible");
}
