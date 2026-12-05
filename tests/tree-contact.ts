import "../main";
import { centerAim } from "../src/pilot";
import { scene } from "clay";
import type { Page } from "clay/render";
import { crash, flight } from "../src/flight";
import { groundHeight, readStandingTree } from "../src/world";
import { firstTreeHit } from "../src/tree-contact";
import { fireMissile, impactSerial } from "../src/aircraft";

class Target {
    x=0; y=0; z=0; kind=0;
    i=0; j=0;
}

// Approach north over the downslope edge of an actual island grove.
function findTarget(rocket:boolean):Target {
    const target=new Target();
    for(let j=-48;j<0;j++) for(let i=0;i<40;i++) {
        if(!readStandingTree(i,j,target)) continue;
        const x=target.x, y=target.y+8, z=target.z;
        const far=rocket?100:26, near=rocket?13:-16;
        let open=true;
        for(let d=near;d<=far;d+=4) {
            const h=y+(rocket?d*.14:0);
            if(groundHeight(x,z+d)>h-4 || groundHeight(x+7,z+d)>h-3 ||
               groundHeight(x-7,z+d)>h-3) open=false;
        }
        if(!open || firstTreeHit(x,y,z,x,y,z)!==0)continue;
        if(rocket && firstTreeHit(x,y+far*.14,z+far,x,y+near*.14,z+near)<=1)continue;
        target.i=i; target.j=j;
        return target;
    }
    throw new Error("No clear forest approach in the fixture");
}
function planeAt(x:number,y:number,z:number,pitch:number):void {
    flight.x=x; flight.y=y; flight.z=z; flight.heading=0;
    flight.bank=0; flight.pitch=pitch; flight.speed=82; flight.boost=0;
    centerAim();
}

export default async function verifyCanopyContact(page:Page):Promise<void> {
    await page.waitForFunction(()=>flight.elapsed>.2);
    await page.keyboard.press("Enter");
    const a=findTarget(true);
    planeAt(a.x+5.72,a.y+26,a.z+100,-.14);
    // Let the mounted store follow the repositioned aircraft before release.
    await page.step(1);
    const serial=impactSerial();
    fireMissile(false);
    await page.waitForFunction(()=>impactSerial()>serial || crash.active);
    if(crash.active || readStandingTree(a.i,a.j,new Target()))throw new Error("Rocket missed the standing tree");
    let hitAboveGround=false;
    for(const obj of scene.children) {
        if(obj.name!=="Ejecta and smoke" || !obj.visible)continue;
        const p=obj.position;
        if(Math.hypot(p.x-a.x,p.z-a.z)<17 && p.y-groundHeight(p.x,p.z)>4)hitAboveGround=true;
    }
    if(!hitAboveGround)throw new Error("Direct rocket contact did not burst in the canopy");
    await page.screenshot({path:"treetop-hit.png"});

    const b=findTarget(false);
    planeAt(b.x,b.y+8,b.z+26,0);
    await page.waitForFunction(()=>crash.active);
    if(crash.y-groundHeight(crash.x,crash.z)<2 || readStandingTree(b.i,b.j,new Target()))
        throw new Error("Jet failed to strike and break the canopy");
    await page.waitForFunction(()=>!crash.active);
    planeAt(b.x,b.y+8,b.z+26,0);
    await page.waitForFunction(()=>flight.z<b.z-12 || crash.active);
    if(crash.active || firstTreeHit(b.x,b.y+8,b.z,b.x,b.y+8,b.z)<=1)
        throw new Error("Destroyed tree still blocked the jet after respawn");
    console.log("Passed direct underwing rocket contact, jet canopy crash and return through the clearing");
}
