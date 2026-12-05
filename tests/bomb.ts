import "../main";
import { centerAim } from "../src/pilot";
import { audio, scene } from "clay";
import type { Page } from "clay/render";
import { Vector3 } from "three";
import { bomb, updateBomb } from "../src/bomb";
import { flight, crash } from "../src/flight";
import { groundHeight } from "../src/world";
import { chooseAircraft, missileCount, settleAircraft } from "../src/aircraft";
import { gun } from "../src/gun";
import { soundOn } from "../src/sound";

export default async function checkBomb(page:Page):Promise<void> {
    await page.waitForFunction(()=>flight.elapsed>.15);
    await page.keyboard.press("Enter");
    if(!soundOn || audio.muted)throw new Error("Test requires live Clay audio");
    const stolen=audio.info.stolenVoices;
    const viewport=page.viewportSize();
    flight.x=610; flight.y=88; flight.z=253;
    flight.heading=0; flight.pitch=0; flight.bank=0; flight.speed=82;
    centerAim();
    await page.step(2);
    const mounted=scene.getObjectByName("Mounted belly bomb")!;
    const cradle=scene.getObjectByName("Belly bomb cradle")!;
    const falling=scene.getObjectByName("Falling belly bomb")!;
    const point=new Vector3(), model=new Vector3();
    if(!mounted.visible || !cradle.visible || falling.visible || bomb.cooldown!==0) throw new Error("Bomb bay did not start loaded");
    const rockets=missileCount(),shots=gun.serial;
    await page.keyboard.down("Digit2");
    const releaseTime=flight.elapsed-(30-bomb.cooldown);
    mounted.getWorldPosition(point);falling.getWorldPosition(model);
    if(!bomb.airborne || bomb.drops!==1 || mounted.visible || cradle.visible || !falling.visible || bomb.cooldown<29.96 ||
        model.distanceTo(point)>.5 || flight.y-model.y<1.5 || missileCount()!==rockets || gun.serial!==shots)
        throw new Error("Digit 2 did not independently release the mounted bomb under the jet");
    const launchY=bomb.y,launchZ=bomb.z,launchVY=bomb.vy;
    await page.step(25);
    if(bomb.y>=launchY-2 || bomb.vy>=launchVY-8 || bomb.z>=launchZ-24)
        throw new Error("Released bomb failed to fall while carrying the jet's motion");
    await page.keyboard.press("Escape");
    const frozen=bomb.cooldown, altitude=bomb.y;
    await page.keyboard.up("Digit2");
    await page.keyboard.press("Digit3");
    await page.step(45);
    if(bomb.cooldown!==frozen || bomb.y!==altitude || bomb.drops!==1) throw new Error("Pause advanced the bomb");
    await page.keyboard.press("Escape");
    await page.keyboard.down("Digit2");
    await page.waitForFunction(()=>bomb.hits>0);
    if(bomb.airborne || falling.visible || !bomb.water || bomb.drops!==1)
        throw new Error("The released store failed to detonate on the lake");
    // A crash can occur during rearm. It must never refresh the bomb early.
    flight.y=groundHeight(flight.x,flight.z)+.4;flight.pitch=-.54;
    centerAim();
    await page.waitForFunction(()=>crash.active);
    await page.waitForFunction(()=>!crash.active);
    if(bomb.cooldown<12 || mounted.visible || cradle.visible)throw new Error("A respawn bypassed the bomb reload");
    await page.waitForFunction(()=>bomb.cooldown>0 && bomb.cooldown<.035);
    if(mounted.visible || cradle.visible || bomb.drops!==1)throw new Error("A bomb was available before 30 seconds");
    await page.waitForFunction(()=>bomb.cooldown===0);
    if(Math.abs(flight.elapsed-releaseTime-30)>.018 || !mounted.visible || !cradle.visible)
        throw new Error("The physical belly store did not rearm at 30 simulation seconds");
    await page.step(15);
    if(bomb.drops!==1)throw new Error("Holding 2 dropped another bomb without a fresh press");
    await page.keyboard.up("Digit2");
    await page.touchscreen.tap(viewport.width*.43,viewport.height*.48);
    const button=document.getElementById("bomb-btn")!.getBoundingClientRect();
    if(button.width<4)throw new Error("Touch bomb button unavailable");
    await page.touchscreen.tap(button.left+button.width/2,button.top+button.height/2);
    if(Number(bomb.drops)!==2 || !bomb.airborne || mounted.visible || cradle.visible || missileCount()!==rockets || gun.serial!==shots)
        throw new Error("Touch drop affected another weapon or failed to release");
    if(audio.info.stolenVoices!==stolen)throw new Error("The bomb cues exhausted native audio voices");
    for(let i=0;i<4;i++){
        const name=chooseAircraft(1);
        settleAircraft();
        flight.y=800;
        await page.step(2);
        if(mounted.visible || cradle.visible)throw new Error(name+" displayed an empty bomb holder after switching aircraft");
        for(let frame=0;frame<1801;frame++)updateBomb(1/60,true);
        if(!mounted.visible || !cradle.visible)throw new Error(name+" failed to restore the loaded bomb holder");
        await page.keyboard.press("Digit2");
        if(!bomb.airborne || mounted.visible || cradle.visible)throw new Error(name+" displayed its bomb holder after release");
    }
    console.log("Passed belly release, falling motion, water impact, frozen pause, 30-second reload through a crash, held key, and independent touch drop");
}
