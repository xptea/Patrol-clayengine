import "../main";
import type { Page } from "clay/render";
import { audio, scene, ParticleEmitter } from "clay";
import { InstancedMesh, Matrix4, PositionalAudio, Vector3 } from "three";
import { gun, projectGunLead, resetGun, updateGun } from "../src/gun";
import { damage } from "../src/aircraft-damage";
import { crash, flight } from "../src/flight";
import { centerAim, pilot } from "../src/pilot";
import { updateAim } from "../src/interface";
import { opponent, opponentRotation, resetPracticePlane, seeker, targetPosition, targetVelocity, targetExists } from "../src/practice-plane";

export default async function run(page: Page): Promise<void> {
    await page.waitForFunction(()=>flight.elapsed>.25);
    flight.y=800; flight.pitch=0;
    centerAim();
    await page.keyboard.press("Enter");
    await page.waitForTimeout(1420);
    const marker=document.getElementById("gun-lead")!;
    const engine=scene.getObjectByName("Rook engine")!;
    if (marker.style.display!=="none" || !(engine instanceof PositionalAudio) || !engine.isPlaying ||
        engine.position.distanceTo(targetPosition)>1 || scene.getObjectByName("Rook exhaust smoke"))
        throw new Error("Healthy Rook should have spatial engine audio and fly smoke-free");
    await page.waitForFunction(() => audio.info.activePositionalVoices > 0);
    const storedVelocity=targetVelocity.clone();
    const lead=new Vector3();
    targetVelocity.set(140*Math.cos(flight.heading),0,140*Math.sin(flight.heading));
    projectGunLead(lead);
    updateAim(pilot);
    if (String(marker.style.display)!=="block" || marker.querySelectorAll(".lead-dashes i").length!==5)
        throw new Error(`Crossing target lead ring ${marker.style.display}, dashes ${marker.querySelectorAll(".lead-dashes i").length}`);
    if (lead.distanceTo(targetPosition) < 10 || lead.y <= targetPosition.y) throw new Error("Crossing target has no visible lead offset");
    targetVelocity.copy(storedVelocity);
    updateAim(pilot);
    if (String(marker.style.display)!=="none") throw new Error("Returning to straight pursuit left the ring on Rook");
    const voices=audio.info.activeVoices;
    await page.keyboard.press("KeyX");
    if (audio.info.activeVoices <= voices) throw new Error("Flare release had no audible pop");
    await page.keyboard.press("Escape");
    if (engine.isPlaying) throw new Error("Paused opponent engine still playing");
    await page.keyboard.press("Escape");
    await page.step(2);
    if (!engine.isPlaying) throw new Error("Opponent engine did not resume");
    await page.screenshot({path:"close-contact.png"});
    const rook=scene.getObjectByName("Practice aircraft")!;
    let bank=rook.rotation.z, yaw=opponent.yaw, previousRate=0, maxBank=0;
    let capturedCrossing=false;
    const started=flight.elapsed;
    while(flight.elapsed-started<6.8) {
        const before=flight.elapsed;
        if (!capturedCrossing && String(marker.style.display)==="block" &&
            parseFloat(marker.style.width)>window.innerHeight*.035) {
            const ring=marker.querySelector(".lead-ring")!.getBoundingClientRect();
            if (ring.width<5 || ring.width>18) throw new Error("Lead ring did not keep its compact screen size");
            await page.screenshot({path:"crossing-lead.png"});
            capturedCrossing=true;
        } else await page.step(1);
        const dt=flight.elapsed-before;
        if (dt<=0) continue;
        const rate=(opponent.yaw-yaw)/dt;
        if (Math.abs(rook.rotation.z-bank)>3*dt || Math.abs(rate-previousRate)>1.4*dt)
            throw new Error("Rook snapped into its pursuit turn");
        previousRate=rate; bank=rook.rotation.z; yaw=opponent.yaw;
        maxBank=Math.max(maxBank,Math.abs(bank));
    }
    if (maxBank<.2) throw new Error("No pursuit bank was exercised");
    if (!capturedCrossing) throw new Error("No lead ring during the crossing pass");
    flight.y+=1500;
    await page.step(1);
    if (String(marker.style.display)!=="none") throw new Error("Gun lead visible outside one kilometre");
    flight.x=0; flight.y=1000; flight.z=0; flight.heading=0; flight.pitch=0; flight.bank=0;
    centerAim(); resetGun();
    opponentRotation.identity(); targetVelocity.set(0,0,0);
    targetPosition.set(4,1000,-30);
    updateGun(1/60,true,true); updateGun(1/60,false,true);
    if (!targetExists(seeker.generation) || damage.hits[0]!==1 || gun.hits<1)
        throw new Error("Single outer-wing hit failed to register as survivable damage");
    const wingSmoke=scene.getObjectByName("Port wing damage smoke")!;
    const bodyFire=scene.getObjectByName("Fuselage damage flame")!;
    if(!(wingSmoke instanceof ParticleEmitter) || !wingSmoke.enabled ||
        !(bodyFire instanceof ParticleEmitter) || bodyFire.enabled)
        throw new Error("A wing strike did not leave a localized wing trail");
    updateAim(pilot);
    const result=document.getElementById("combat-result")!;
    if (!result.textContent.includes("Hit · port wing") || document.getElementById("aircraft-label")!.textContent.includes("Hit"))
        throw new Error("Hit feedback was missing from the HUD or printed on the target");
    targetPosition.x=-.94; resetGun();
    updateGun(1/60,true,true);updateGun(1/60,false,true);
    if(!bodyFire.enabled || bodyFire.position.distanceTo(wingSmoke.position)<2)
        throw new Error("An aft-body hit did not ignite separately from the damaged wing");
    const port=scene.getObjectByName("Rook port wing")!, starboard=scene.getObjectByName("Rook starboard wing")!;
    targetPosition.x=4;
    for(let n=0;n<25;n++) updateGun(1/60,true,true);
    if(targetExists(seeker.generation) || damage.wingsLost!==1 || port.parent===rook || starboard.parent!==rook)
        throw new Error("Concentrated wing hits must detach only the struck wing and immediately down Rook");
    const afterSeparation=damage.total;
    resetGun();
    for(let n=0;n<15;n++)updateGun(1/60,true,true);
    if(damage.total!==afterSeparation)throw new Error("The absent wing still caught rounds");
    targetPosition.x=-.94; resetGun();
    for(let n=0;n<25;n++)updateGun(1/60,true,true);
    if (targetExists(seeker.generation) || scene.getObjectByName("Airborne fireball")!.visible)
        throw new Error("Sustained structural damage should down Rook without an airborne fireball");
    const kills=seeker.hits, wreckHits=damage.total;
    resetGun();
    targetPosition.set(-.94,1000,-30);
    updateGun(1/60,true,true); updateGun(1/60,false,true);
    const traces=scene.getObjectByName("Gatling tracers")!;
    if (!(traces instanceof InstancedMesh) || traces.count!==1) throw new Error("Missing last segment of the shot into the wreck");
    const pose=new Matrix4(), end=new Vector3();
    traces.getMatrixAt(0,pose);end.setFromMatrixPosition(pose);
    if (seeker.hits!==kills || damage.total!==wreckHits+1 || end.z<targetPosition.z || end.z>=-6)
        throw new Error("Shot passed through a falling wreck or awarded a second kill");
    for(let i=0;i<7;i++)updateGun(1/60,false,true);
    if(traces.visible) throw new Error("Contact left a permanent trail");
    targetPosition.x=-6; resetGun();
    for(let n=0;n<25;n++)updateGun(1/60,true,true);
    if(Number(damage.wingsLost)!==3 || starboard.parent===rook || seeker.hits!==kills)
        throw new Error("The falling wreck kept its repeatedly hit starboard wing or granted a second kill");
    await page.step(1);
    if (String(result.textContent)!=="Aircraft destroyed") throw new Error("Missing kill confirmation");
    if (engine.isPlaying || crash.active) throw new Error("Unexpected engine or crash state after Rook was lost");
    const generation=seeker.generation;
    const debrisPosition=starboard.position.clone();
    await page.step(3);
    if (!starboard.visible || starboard.position.distanceTo(debrisPosition)<.03)
        throw new Error("A detached wing froze in mid-air");
    resetPracticePlane();
    await page.step(2);
    if(seeker.generation===generation || damage.total!==0 || Number(damage.wingsLost)!==0 ||
        port.parent!==rook || starboard.parent!==rook || !port.visible || !starboard.visible)
        throw new Error("The replacement aircraft inherited wreck damage");
}
