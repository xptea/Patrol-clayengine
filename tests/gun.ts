import "../main";
import { centerAim } from "../src/pilot";
import type { Page } from "clay/render";
import { audio, scene } from "clay";
import { InstancedMesh, Matrix4, Vector3 } from "three";
import { gun, resetGun, updateGun } from "../src/gun";
import { muzzle } from "../src/gun-feedback";
import { missileCount } from "../src/aircraft";
import { crash, flight } from "../src/flight";
import { firstTreeHit } from "../src/tree-contact";
import { groundHeight, readStandingTree } from "../src/world";
import { soundOn } from "../src/sound";

function place(x:number,y:number,z:number,pitch:number):void {
    flight.x=x; flight.y=y; flight.z=z; flight.heading=0;
    flight.pitch=pitch; flight.bank=0; flight.boost=0; flight.speed=82;
    flight.clearance=y-groundHeight(x,z);
    centerAim();
}

function meter():void {
    const indicator=document.getElementById("gun-meter")!;
    const box=indicator.getBoundingClientRect();
    const value=Number(indicator.getAttribute("aria-valuenow"));
    const label=document.getElementById("gun-status")!.textContent;
    const expected=gun.locked?"GUN LOCKED":"GUN HEAT";
    const bars=indicator.querySelectorAll(".heat-bars i");
    const active=indicator.querySelectorAll(".heat-bars i.active");
    if(box.width<10 || box.height<3 || Math.abs(value-gun.heat*100)>2 || label!==expected ||
        bars.length===0 || active.length!==Math.ceil(gun.heat*bars.length))
        throw new Error("Gun heat readout differs from the live weapon state");
}

function checkCadence():void {
    place(0,1000,0,0);
    const traces=scene.getObjectByName("Gatling tracers");
    if(!(traces instanceof InstancedMesh))throw new Error("Missing batched Gatling tracers");
    const pose=new Matrix4(), start=new Vector3(), end=new Vector3();
    for(const dt of [1/144,1/60,1/30,.08]){
        resetGun();
        const beforeBurst=gun.serial;
        updateGun(dt,true,true);
        traces.getMatrixAt(0,pose);start.setFromMatrixPosition(pose);
        if(start.distanceTo(muzzle.position)<1800*dt)
            throw new Error("The first trigger frame left the round hidden inside the muzzle");
        const first=gun.serial;
        updateGun(dt,true,true);
        traces.getMatrixAt(0,pose);end.setFromMatrixPosition(pose);
        const relativeSpeed=end.distanceTo(start)/dt-flight.speed;
        if(relativeSpeed<1890 || relativeSpeed>2010)throw new Error("Tracer travel speed drifted");
        const steps=Math.round(1/dt);
        for(let i=1;i<steps;i++)updateGun(dt,true,true);
        if(Math.abs(gun.serial-first-steps*dt*36)>1)throw new Error("Gatling cadence changes with frame rate");
        let elapsed=steps*dt;
        while(!gun.locked && elapsed<3.7){updateGun(dt,true,true);elapsed+=dt;}
        if(!gun.locked || Math.abs(elapsed-3.14)>dt+.01 || gun.serial-beforeBurst!==114)
            throw new Error("A sustained burst failed to heat consistently");
    }
}

function findTree():{x:number,y:number,z:number,ix:number,iz:number} {
    const tree={x:0,y:0,z:0,kind:0};
    for(let iz=-48;iz<0;iz++) for(let ix=0;ix<40;ix++) {
        if(!readStandingTree(ix,iz,tree) || tree.kind>1.5) continue;
        const x=tree.x, y=tree.y+9.3, z=tree.z;
        if(firstTreeHit(x,y,z,x,y,z)!==0 || firstTreeHit(x,y,z+102,x,y,z+12)<=1) continue;
        let clear=true;
        for(let d=10;d<=104;d+=6) {
            if(groundHeight(x,z+d)>y-4 || groundHeight(x+8,z+d)>y-4 ||
                groundHeight(x-8,z+d)>y-4) clear=false;
        }
        if(clear)return{x,y,z,ix,iz};
    }
    throw new Error("No accessible crown in the test grove");
}

async function checkContacts(page:Page):Promise<void> {
    place(610,40,162,-0.365);
    const waterHits=gun.hits, oldTrees=gun.treeHits;
    await page.mouse.down({button:"left"});
    await page.waitForFunction(()=>gun.hits>waterHits || crash.active);
    await page.mouse.up({button:"left"});
    if(crash.active || gun.treeHits!==oldTrees || groundHeight(flight.x,flight.z)>0)
        throw new Error("Cannon rounds failed to contact open water");
    place(0,820,340,0);
    await page.waitForTimeout(2800);
    const t=findTree();
    place(t.x+0.94,t.y,t.z+105,0);
    await page.mouse.down({button:"left"});
    await page.waitForFunction(()=>gun.treeHits>oldTrees || crash.active);
    await page.mouse.up({button:"left"});
    if(crash.active || readStandingTree(t.ix,t.iz,{x:0,y:0,z:0,kind:0}))
        throw new Error("A direct gun hit failed to fell the intersected crown");
}

export default async function checkGun(page:Page):Promise<void> {
    await page.waitForFunction(()=>flight.elapsed>0.22);
    await page.keyboard.press("Enter");
    if(!soundOn || audio.muted) throw new Error("Gun and vent cues were muted during the test");
    const stolen=audio.info.stolenVoices;
    place(0,265,220,0);
    await page.step(64);

    const initialShots=gun.serial;
    await page.mouse.down({button:"left"});
    await page.mouse.up({button:"left"});
    await page.step(22);
    if(gun.serial!==initialShots+1 || Math.abs(flight.bank)>0.32 || flight.boost>0.07)
        throw new Error("A left tap must fire once and leave the aircraft level");

    await page.mouse.down({button:"left"});
    await page.step(30);
    if(gun.serial<initialShots+6 || gun.heat<0.09 || flight.boost>0.08 || Math.abs(flight.bank)>0.32)
        throw new Error("Holding left must sustain gunfire without roll or boost");
    meter();
    await page.screenshot({path:"gun-firing.png"});

    const rails=missileCount(), simultaneous=gun.serial;
    await page.keyboard.press("Digit1");
    await page.keyboard.down("ShiftLeft");
    await page.step(26);
    if(missileCount()!==rails-1 || gun.serial<=simultaneous || flight.boost<0.55)
        throw new Error("Gun, missile and afterburner did not work together");
    await page.keyboard.down("KeyD");
    await page.step(23);
    if(Math.abs(flight.bank)<1.15) throw new Error("D did not command a manual roll");
    await page.keyboard.up("KeyD");
    await page.keyboard.up("ShiftLeft");
    await page.keyboard.down("ControlLeft");
    await page.step(13);
    await page.keyboard.up("ControlLeft");

    await page.waitForFunction(()=>gun.locked || crash.active);
    if(crash.active || gun.heat<0.90 || gun.ventSerial<1) throw new Error("Continuous fire failed to overheat");
    meter();
    await page.screenshot({path:"gun-overheat.png"});
    const lockedShots=gun.serial;

    await page.keyboard.press("Escape");
    const frozenHeat=gun.heat, frozenTime=flight.elapsed;
    await page.step(35);
    if(gun.heat!==frozenHeat || gun.serial!==lockedShots || flight.elapsed!==frozenTime)
        throw new Error("Heat or gunfire advanced behind the pause menu");
    await page.mouse.up({button:"left"});
    await page.keyboard.press("Escape");
    await page.mouse.down({button:"left"});
    await page.step(35);
    if(!gun.locked || gun.heat>=frozenHeat || gun.serial!==lockedShots)
        throw new Error("The gun fired during forced cooling");
    await page.waitForFunction(()=>gun.serial>lockedShots || crash.active);
    await page.mouse.up({button:"left"});
    if(crash.active || gun.locked || gun.heat>0.25) throw new Error("Held gun failed to resume after venting");
    meter();
    place(0,800,300,0);
    await page.waitForTimeout(2800);
    await checkContacts(page);
    if(audio.info.stolenVoices!==stolen) throw new Error("Gun effects exhausted native audio voices");
    checkCadence();
    console.log("Passed gun tap/hold, independent missiles, afterburner and manual roll, heat, pause, vent, recovery, water and live tree contacts");
}
