import "../main";
import { scene } from "clay";
import { camera } from "../src/cameras";
import { PositionalAudio } from "three";
import type { Page } from "clay/render";
import { flight } from "../src/flight";
import { pilot } from "../src/pilot";
import { aircraftNames, fleetState } from "../src/fleet-layout";
import { chooseAircraft, settleAircraft } from "../src/aircraft";

function label(id:string):string{return document.getElementById(id)!.textContent;}
export default async function chooseFlight(page:Page):Promise<void>{
    await page.waitForFunction(()=>flight.elapsed>.1);
    const size=page.viewportSize(),suffix=String(size.width);
    await page.screenshot({path:"mode-menu-"+suffix+".png"});
    async function orbit(direction:number):Promise<void>{
        const yaw=camera.quaternion.clone();
        const x=size.width*.60,y=size.height*.28;
        await page.mouse.move(x,y);
        await page.mouse.down({button:"left"});
        await page.mouse.move(x+direction*size.width*.22,y+size.height*.08);
        await page.mouse.up({button:"left"});await page.step(20);
        if(yaw.angleTo(camera.quaternion)<.20 || pilot.active)throw new Error("Menu drag did not orbit the aircraft");
    }
    await orbit(1);
    await page.locator("#multi-mode").click();
    await page.locator("#rule-team").click();
    await page.locator("#rule-slots").click();
    await page.locator("#rule-time").click();
    await page.locator("#rule-mode").click();
    if(label("rule-mode-value")!=="Free-for-all" || label("rule-time-value")!=="20 min" ||
        label("rule-slots-value")!=="6" || document.getElementById("rule-team")!.style.display!=="none")
        throw new Error("Multiplayer settings did not update");
    await page.keyboard.press("Enter");
    if(pilot.active)throw new Error("Multiplayer setup launched a solo flight");
    await page.locator("#back-to-modes").click();
    await page.locator("#multi-mode").click();
    if(label("rule-time-value")!=="20 min" || label("rule-team-value")!=="Gold")throw new Error("Match setup was lost");
    await page.step(40);
    await orbit(-1);
    await page.screenshot({path:"multiplayer-setup-"+suffix+".png"});
    await page.keyboard.press("Escape");
    await page.locator("#single-mode").click();
    await page.step(45);
    await page.screenshot({path:"solo-briefing-"+suffix+".png"});
    const start=camera.quaternion.clone();
    await page.step(180);
    const turn=start.angleTo(camera.quaternion);
    if(turn<.18 || turn>.24)throw new Error("Briefing preview should orbit about 12 degrees in three seconds");
    await page.mouse.move(size.width*.72,size.height*.35);
    await page.mouse.down({button:"left"});
    await page.step(25);
    const held=camera.quaternion.clone();
    await page.step(60);
    if(held.angleTo(camera.quaternion)>.004)throw new Error("Preview drifted while held");
    await page.mouse.up({button:"left"});
    await page.step(60);
    const resumed=held.angleTo(camera.quaternion);
    if(resumed<.05 || resumed>.085)throw new Error("Preview did not resume its slow orbit from the held angle");
    await orbit(1);
    await page.locator("#aircraft-prev").click();
    await page.step(96);
    if(Number(fleetState.index)!==3)throw new Error("Previous arrow did not wrap");
    for(let i=0;i<4;i++){
        await page.locator("#aircraft-next").click();
        await page.locator("#map-choice").click();await page.step(65);
        if(fleetState.index!==i || pilot.active || label("selected-aircraft")!==aircraftNames[i])throw new Error("Aircraft selection mismatch");
        const motor=scene.getObjectByName(aircraftNames[i]+" engine");
        if(!(motor instanceof PositionalAudio) || !motor.isPlaying)throw new Error("Missing selected engine loop");
        if(motor.getVolume()<.15 || motor.position.distanceTo(camera.position)>100)
            throw new Error("Selected engine is inaudible or left on the previous map");
        motor.stop();await page.step(2);
        if(!motor.isPlaying)throw new Error("Interrupted engine loop failed to recover");
        const right=scene.getObjectByName("Starboard exhaust shimmer")!;
        if(right.visible===(i===1))throw new Error("Incorrect nozzle count");
    }
    await page.locator("#launch").click();await page.step(3);
    if(!pilot.active)throw new Error("Failed to launch selection");
    flight.speed=188;await page.step(2);
    const wing=scene.getObjectByName("Starboard swing wing")!;
    if(wing.rotation.y>-.25)throw new Error("Interceptor failed to sweep");
    flight.speed=85;await page.step(2);
    if(Math.abs(wing.rotation.y)>.01)throw new Error("Interceptor failed to extend");
    const names=["Port underwing airbrake","Ventral airbrake","Port upper split brake","Port dorsal airbrake"];
    for(let i=0;i<4;i++){
        chooseAircraft(1);settleAircraft();
        flight.speed=82;flight.y=800;
        await page.keyboard.press("KeyH");await page.step(38);
        const door=scene.getObjectByName(names[i])!;
        const wind=scene.getObjectByName("Airbrake airflow");
        if(Math.abs(door.rotation.x)<.60 || flight.speed>=78 || !(wind instanceof PositionalAudio) || !wind.isPlaying)
            throw new Error("Deployment, braking or airflow failed for "+aircraftNames[i]);
        await page.keyboard.press("KeyH");await page.step(45);
        if(Math.abs(door.rotation.x)>.03 || wind.isPlaying)throw new Error("Brake did not stow");
    }
}
