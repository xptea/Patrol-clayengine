import type { Page } from "clay/render";
import { scene } from "clay";
import { Vector3 } from "three";
import { buildMissile, makeAirframe, makePlume } from "../src/airframe";
import { Airbrakes } from "../src/airbrakes";
import { FleetModel } from "../src/fleet";
import { camera } from "../src/cameras";
import { presentFrame } from "../src/display";
import { buildWorldStep, paintWorld } from "../src/world";

let ready=false;
export function update(dt:number):void {
    if(!ready)ready=buildWorldStep()>=1;
    paintWorld(1,0,245,0,0);
    presentFrame(dt,ready);
}
function checkSwingFlaps(model:FleetModel):void {
    for(const side of [-1,1]){
        const hinge=model.root.getObjectByName(side<0?"Port swing-wing flap":"Starboard swing-wing flap")!;
        // Positions on the fixed wing skin at the inner and outer ends of the upper seam.
        const inner=new Vector3(side*2.36,.1504,1.4316),outer=new Vector3(side*8.67,.0544,4.1164);
        for(const sweep of [0,.32,.63]){
            model.pose(sweep,0,0,0);
            const expected=[hinge.parent!.localToWorld(inner.clone()),hinge.parent!.localToWorld(outer.clone())];
            const probes=expected.map(v=>hinge.worldToLocal(v.clone()));
            const rear=hinge.parent!.localToWorld(new Vector3(side*2.36,.08,2.37));
            const rearProbe=hinge.worldToLocal(rear.clone());
            for(const direction of [-1,1]){
                model.pose(sweep,side*direction,direction,direction<0?3:0);
                for(let j=0;j<probes.length;j++){
                    if(hinge.localToWorld(probes[j].clone()).distanceTo(expected[j])>.002)
                        throw new Error("Interceptor flap left the wing at "+sweep+" radians of sweep");
                }
                if(direction*(hinge.localToWorld(rearProbe.clone()).y-rear.y)<.2)
                    throw new Error("Interceptor trailing edge failed to deflect");
            }
        }
    }
    model.pose(0,0,0,0);
}
export default async function photograph(page:Page):Promise<void>{
    await page.waitForFunction(()=>ready);
    const files=["phantom","crusader","manta","interceptor"];
    const eyes=[[16,-11,17],[-11,-8,-21],[-11.5,6,21],[21,14,17]];
    const details=[[5.5,-5.2,7.5],[5.6,-4.7,-2.6],[2.7,.9,6.3],[4.2,3.25,9]];
    const targets=[[2.4,-.5,1.5],[0,-1.7,-5.7],[5.95,0,3.45],[1.1,1.2,3.1]];
    const doorNames=["Port underwing airbrake","Ventral airbrake","Port upper split brake","Port dorsal airbrake"];
    async function frame(eye:number[],target:number[],fov:number,file:string):Promise<void>{
        camera.position.set(eye[0],245+eye[1],eye[2]);
        camera.lookAt(target[0],245+target[1],target[2]);
        camera.fov=fov;camera.updateProjectionMatrix();
        await page.step(2);await page.screenshot({path:file+".png"});
    }
    for(let i=0;i<4;i++){
        const model=i===0?undefined:new FleetModel(i,true);
        const root=model?model.root:makeAirframe();
        if(i===2 && model){
            for(const side of [-1,1]){
                const flame=makePlume();
                flame.position.set(side*1.17,.07,5.09);
                flame.scale.set(.88,.88,.83);
                root.add(flame);
            }
            for(const mount of model.mounts){
                const store=buildMissile();
                store.position.set(mount[0],mount[1],mount[2]);
                root.add(store);
            }
        }
        root.position.set(0,245,0);scene.add(root);
        if(i>0){
            root.rotation.set(-.045,i===2?2.65:2.13,i===2?.10:.22,"YXZ");
            await frame([0,i===2?10:4.2,28],[-.25,.7,0],i===2?25:i===3?29:27,files[i]+"-profile");
        }
        root.rotation.set(0,0,0);
        if(i===0){
            await frame([-13,2.1,-4.5],[0,.9,-3.9],28,"phantom-canopy-side");
            await frame([-8,4,-13],[0,.9,-4.5],30,"phantom-canopy-quarter");
        }
        if(i===1 && model){
            await frame([12,1.6,-5.2],[0,1,-5.2],23,"crusader-canopy-side");
            await frame([-2,10,-4],[0,1,-5],28,"crusader-canopy-overhead");
            for(const side of [-1,1]){
                const flap=root.getObjectByName(side<0?"Port Crusader flap":"Starboard Crusader flap")!;
                const tip=new Vector3(side*7.78,.41+.038*.32,4.23-.67*.24);
                const hingeTip=root.localToWorld(tip);
                const hingeProbe=flap.worldToLocal(hingeTip.clone());
                const rear=root.localToWorld(new Vector3(side*3, .86,2.57));
                const rearProbe=flap.worldToLocal(rear.clone());
                let previousY=rear.y;
                for(const setting of [1,2,3]){
                    model.pose(0,0,0,setting);
                    const y=flap.localToWorld(rearProbe.clone()).y;
                    if(y>=previousY || flap.localToWorld(hingeProbe.clone()).distanceTo(hingeTip)>.002)
                        throw new Error("Crusader flap detached or failed to lower at setting "+setting);
                    previousY=y;
                }
                model.pose(0,0,0,0);
            }
            model.pose(0,0,0,3);
            await frame([1,12,17],[0,.5,.4],48,"crusader-flaps-down");
            model.pose(0,0,0,0);
            for(const pitch of [-1,0,1]){
                model.pose(0,0,pitch,0);
                for(const tail of model.tails){
                    // Pitch rotates about X. The innermost point is always outside the widest exhaust ring.
                    const clearance=Math.abs(root.worldToLocal(tail.localToWorld(new Vector3())).x)-.94*1.08;
                    if(clearance<.06 || Math.abs(tail.rotation.x+.40*pitch)>.001)
                        throw new Error("Stabilator failed its exhaust clearance or pitch check");
                }
                if(pitch!==0)await frame([pitch*10,2.2,7.7],[0,.1,5.4],30,pitch>0?"crusader-starboard-tail":"crusader-port-tail");
            }
            model.pose(0,0,0,0);
            await frame([5.8,3.4,-10],[0,1,-5.7],31,"crusader-canopy");
            await frame([0,-.12,-18],[0,-.12,-7.5],24,"crusader-intake-front");
            await frame([-6.8,-1.4,-16],[0,.05,-6.8],24,"crusader-intake-quarter");
        }
        if(i===3 && model){
            checkSwingFlaps(model);
            await frame([11,1.7,-4.5],[0,.85,-4.5],28,"interceptor-canopy-side");
            await frame([8,3.6,-11],[.7,.55,-4],32,"interceptor-canopy-intake");
            model.pose(0,0,0,3);
            await frame([3.3,7.4,10],[4.9,.1,2.1],38,"interceptor-flap-down");
            model.pose(.63,1,1,0);
            await frame([2.1,7.7,11],[2.8,.1,3.9],40,"interceptor-flap-up-swept");
            model.pose(0,0,0,0);
        }
        const rig=new Airbrakes(i);root.add(rig.root);
        if(i===2 && model){
            await frame(eyes[i],[0,.4,0],27,"manta-rear-stowed");
            await frame([4,2.8,3.5],[0,.8,-2.8],30,"manta-canopy-aft");
            // At full opening, the lower leaf must still clear the aft fins on both outer stores.
            const outer=model.mounts[1],door=root.getObjectByName("Starboard lower split brake")!;
            const hinge=root.worldToLocal(door.getWorldPosition(new Vector3()));
            if(outer[0]+.52>=hinge.x || outer[2]+1.67>=hinge.z)throw new Error("Manta brake overlaps its outer store");
        }
        if(i===3){
            for(const amount of [0,.5,1,0]){
                rig.pose(amount);
                for(const name of ["Port dorsal airbrake","Starboard dorsal airbrake"]){
                    const door=root.getObjectByName(name)!;
                    if(door.parent!.visible!==(amount>0) || Math.abs(door.rotation.x+.95*amount)>.001)
                        throw new Error("Interceptor brake failed to deploy or stow");
                }
            }
            await frame([4,10,12],[0,.4,2.8],37,"interceptor-brakes-stowed");
        }
        rig.pose(1);model?.pose(0,0,0,0,1);
        const door=root.getObjectByName(doorNames[i])!;
        if(Math.abs(door.rotation.x)<.65)throw new Error(files[i]+" airbrake failed to deploy");
        const focus=i===0?[0,1.2,.4]:i===1?[0,.2,-.9]:i===3?[0,-.25,-1]:[0,.4,0];
        await frame(eyes[i],focus,i===0?32:30,files[i]+"-airbrakes");
        await frame(details[i],targets[i],34,files[i]+"-airbrake-detail");
        if(i===2 && model){
            model.pose(0,.85,-.4,.25,1);
            await frame(eyes[i],[0,.4,0],30,"manta-rear-turn");
            model.pose(0,0,0,0,0);
            const flap=root.getObjectByName("Starboard elevon")!;
            if(Math.abs(door.rotation.x)>.001 || Math.abs(flap.rotation.x)>.001)throw new Error("Manta panels failed to stow");
        }
        root.visible=false;
    }
}
