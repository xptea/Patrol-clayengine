import "../main";
import { scene } from "clay";
import type { Page } from "clay/render";
import { InstancedMesh, PositionalAudio, Vector3 } from "three";
import { strike, explodeAirframe, explodeBomb } from "../src/impact";
import { collisionSkin, opponentRotation, seeker, targetPosition, targetVelocity } from "../src/practice-plane";
import { struckPart, sweepAirframe } from "../src/aircraft-damage";
import { flight } from "../src/flight";
import { gun, resetGun, updateGun } from "../src/gun";

function playingAt(point: Vector3, tolerance: number): boolean {
    for (const source of scene.children) {
        if (source instanceof PositionalAudio && source.isPlaying && source.name.startsWith("World sound ") &&
            source.position.distanceTo(point) < tolerance) return true;
    }
    return false;
}

export default async function run(page: Page): Promise<void> {
    await page.waitForFunction(() => flight.elapsed > .2);
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => seeker.generation > 0);
    strike(-240,40,false,0,-1,0,22);
    explodeAirframe(180,85,-90,0,false,0,-1,0);
    explodeBomb(33,0,370,true,0,-1,0);
    if (!playingAt(new Vector3(-240,22,40),.1) ||
        !playingAt(new Vector3(180,85,-90),.1) ||
        !playingAt(new Vector3(33,0,370),.1))
        throw new Error("Simultaneous missile, crash and bomb sounds lost their separate positions");
    const skin = collisionSkin()!;
    opponentRotation.identity();
    // Rook's current Phantom mesh has a single centreline fin above the tail volume.
    sweepAirframe(.04,3.12,9,0,0,-15,opponentRotation,skin,false);
    if (struckPart.index !== 2 || struckPart.fraction >= 1) throw new Error("Shot passed through the fin above the old hit volumes");
    sweepAirframe(2.44,3.12,9,0,0,-15,opponentRotation,skin,false);
    if (struckPart.fraction <= 1) throw new Error("Clean miss outside the fin registered");
    flight.x=0; flight.y=1000; flight.z=0; flight.pitch=0; flight.heading=0; flight.bank=0;
    targetPosition.set(-.94,1000,-30); targetVelocity.set(0,0,0);
    resetGun();
    const hits=gun.hits;
    updateGun(1/60,true,true); updateGun(1/60,false,true);
    const tracers=scene.getObjectByName("Gatling tracers")!;
    if (gun.hits!==hits+1 || !(tracers instanceof InstancedMesh) ||
        !playingAt(targetPosition,12))
        throw new Error("Aircraft contact failed to consume the round or play the local metal impact");
    for(let i=0;i<7;i++)updateGun(1/60,false,true);
    if(tracers.visible || gun.hits!==hits+1)throw new Error("A spent round survived the impact trail");
}
