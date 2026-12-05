import type { Page } from "clay/render";
import { camera } from "../src/cameras";
import { presentFrame } from "../src/display";
import { strike, clearStrikes, explodeAirframe, explodeBomb, updateStrikes, impactSerial } from "../src/impact";
import { buildWorldStep, groundHeight, paintWorld, terrainHeight } from "../src/world";

let ready = false;
export function update(dt: number): void {
    if (!ready) ready = buildWorldStep() >= 1;
    // Keep the water, sunlight and camera identical between repetitions.
    paintWorld(4, 0, 0, 0, 0, false);
    presentFrame(dt, ready);
}

function ageBy(frames: number): void {
    for (let i=0; i<frames; i++) updateStrikes(1/60);
}

async function compare(page: Page, name: string, x: number, z: number,
                       offsetX: number, offsetY: number, offsetZ: number,
                       vx: number, vy: number, vz: number, repeat: boolean): Promise<void> {
    const y = groundHeight(x,z);
    const water = terrainHeight(x,z) < 0;
    camera.position.set(x+offsetX, y+offsetY, z+offsetZ);
    camera.lookAt(x,y+9,z);
    clearStrikes();
    await page.screenshot({path:name+"-clear.png"});
    const count = impactSerial();
    const variants = repeat ? ["a","b"] : ["a"];
    for (const variant of variants) {
        clearStrikes();
        strike(x,z,water,vx,vy,vz);
        ageBy(31);
        await page.screenshot({path:name+"-burst-"+variant+".png"});
    }
    if (impactSerial() !== count+variants.length) throw new Error("Wrong number of impacts");
    ageBy(water ? 73 : 149);
    await page.screenshot({path:name+"-aftermath.png"});
}

export default async function captureBursts(page: Page): Promise<void> {
    await page.waitForFunction(() => ready);
    camera.fov = 50;
    camera.updateProjectionMatrix();
    await compare(page,"mountain",2025,1555,130,31,-100,-346,-120,-130,true);
    await compare(page,"water",610,72,94,58,153,-246,-193,-209,true);
    await compare(page,"sunlit-slope",1475,-1845,-145,31,-90,105,-112,348,false);
    // View the cooled marks at a shallow angle, then move the camera across the slope.
    clearStrikes();
    const x=1475,z=-1845,y=groundHeight(x,z);
    camera.position.set(x-240,y+45,z-120);
    camera.lookAt(x,y,z);
    await page.screenshot({path:"scorch-slope-clear.png"});
    explodeAirframe(x,y,z,0,false,105,-112,348);
    const bx=x+46,bz=z-23;
    explodeBomb(bx,groundHeight(bx,bz),bz,false,92,-145,55);
    ageBy(720);
    await page.screenshot({path:"scorch-slope.png"});
    for(let i=0;i<12;i++){
        camera.position.x+=.32;
        camera.lookAt(x,y,z);
        await page.step(1);
    }
    await page.screenshot({path:"scorch-slope-moving.png"});
    camera.position.set(x-880,y+165,z-440);
    camera.lookAt(x,y,z);
    await page.screenshot({path:"scorch-distant.png"});
    ageBy(1200);
    await page.screenshot({path:"scorch-distant-expired.png"});
}
