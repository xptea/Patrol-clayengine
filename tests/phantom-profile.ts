import type { Page } from "clay/render";
import { scene } from "clay";
import { Vector3 } from "three";
import { fleetLayout, phantomFlameInset } from "../src/fleet-layout";
import { makeAirframe, makePlume } from "../src/airframe";
import { camera } from "../src/cameras";
import { presentFrame } from "../src/display";
import { buildWorldStep, paintWorld } from "../src/world";

const phantom = makeAirframe();
phantom.position.set(0,245,0);
phantom.rotation.set(-.06,2.12,.25,"YXZ");
scene.add(phantom);
camera.fov=26;
camera.position.set(0,249.7,27);
camera.lookAt(-.4,245.8,0);
camera.updateProjectionMatrix();

let ready=false;
export function update(dt:number):void {
    if (!ready) ready=buildWorldStep()>=1;
    paintWorld(1,0,245,0,0);
    presentFrame(dt,ready);
}
export default async function photograph(page:Page):Promise<void> {
    await page.waitForFunction(()=>ready);
    await page.screenshot({path:"phantom-profile.png"});
    async function detail(eye:Vector3,target:Vector3,path:string):Promise<void>{
        phantom.localToWorld(eye);phantom.localToWorld(target);
        camera.position.copy(eye);camera.lookAt(target);camera.fov=31;camera.updateProjectionMatrix();
        await page.step(2);
        await page.screenshot({path});
    }
    await detail(new Vector3(-6.2,6.5,-9.1),new Vector3(0,1.25,-3.9),"phantom-canopy.png");
    await detail(new Vector3(-6.2,2.6,-8.1),new Vector3(-1.54,.02,-3.66),"phantom-inlet.png");
    const layout=fleetLayout[0];
    for(const side of [-1,1]){
        const plume=makePlume();
        plume.position.set(side*layout.engineX,layout.engineY,layout.engineZ-phantomFlameInset);
        plume.scale.set(.80,.80,.36);
        phantom.add(plume);
    }
    await detail(new Vector3(-5.9,2.65,12.65),new Vector3(-.24,.02,6.75),"phantom-exhaust.png");
}
