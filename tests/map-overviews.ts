import {railX,railZ,railHeight,westEnd,eastEnd} from "../src/maps/terrain/redmesa";
import type { Page } from "clay/render";
import { camera } from "../src/cameras";
import { presentFrame } from "../src/display";
import { buildWorldStep, loadPatrolMap, paintWorld, readStandingTree, terrainHeight } from "../src/world";

let ready=false;
export function update(dt:number):void {
    if(!ready) ready=buildWorldStep()>=1;
    paintWorld(0,camera.position.x,camera.position.y,camera.position.z,0,false);
    presentFrame(dt,ready);
}

function checkGroves(map:number):void {
    const tree={x:0,y:0,z:0,kind:0};
    let count=0;
    for(let z=-192;z<192;z+=2) for(let x=-192;x<192;x+=2) {
        if(!readStandingTree(x,z,tree)) continue;
        count++;
        if(tree.y<4.3) throw new Error("Tree rooted at the waterline");
        if(map===1 && tree.x>1350 && tree.x<1660 && tree.z>450 && tree.z<1110)
            throw new Error("Tree inside the port or airstrip");
        if(map===2 && (Math.abs(tree.z-1580)<120 && Math.abs(tree.x)<365 ||
            Math.abs(tree.z+1800)<23 && Math.abs(tree.x)<450))
            throw new Error("Tree in the arch or rail crossing");
        if(map===3 && Math.abs(tree.x-960)<55 && Math.abs(tree.z-1930)<270)
            throw new Error("Tree on the island runway");
    }
    if(count<10) throw new Error("Map has too little surviving woodland");
}

export default async function overviews(page:Page):Promise<void> {
    const shots=[
        {map:1, name:"frosthook-fjord",x:-530,y:1430,z:2800, atX:120,atZ:-500},
        {map:2, name:"red-mesa",x:-580,y:1440,z:2820, atX:60,atZ:-350},
        {map:3, name:"cinder-strait",x:560,y:1640,z:2820, atX:0,atZ:-390}
    ];
    for(const shot of shots){
        ready=false;
        loadPatrolMap(shot.map);
        camera.fov=57;
        camera.updateProjectionMatrix();
        camera.position.set(shot.x,shot.y,shot.z);
        camera.lookAt(shot.atX,90,shot.atZ);
        await page.waitForFunction(()=>ready);
        // Let the adaptive renderer settle at the requested frame rate.
        await page.step(60);
        checkGroves(shot.map);
        await page.screenshot({path:shot.name+"-overview.png"});
        if(shot.map===1 || shot.map===3){
            const x=shot.map===1?1630:960,z=shot.map===1?782:1930;
            camera.position.set(x-305,240,z+425);
            camera.lookAt(x,24,z);
            await page.step(2);
            await page.screenshot({path:shot.name+"-airfield.png"});
        }
        if(shot.map===2) {
            for(const end of [westEnd,eastEnd]) for(const dist of [0,12,36]) for(const dz of [-12,0,12]){
                const x=end+(end<0?-dist:dist);
                if(Math.abs(terrainHeight(railX+x,railZ+dz)-railHeight(x)-3.5)>.2) throw new Error("Rail approach misses grade at "+x);
            }
            camera.position.set(425,635,-1070);
            camera.lookAt(145,310,-1800);
            await page.step(2);
            await page.screenshot({path:"red-mesa-rail-bridge.png"});
            camera.position.set(160,200,2160);
            camera.lookAt(0,110,1580);
            await page.step(2);
            await page.screenshot({path:"red-mesa-arch.png"});
        }
    }
}
