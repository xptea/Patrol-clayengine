import { fleetLayout, fleetState, sweptPoint } from "./fleet-layout";
import { groundHeight, terrainHeight, outsidePatrol, setPatrolCourse, activeMap, hitsLandmark } from "./world";
import { patrolStartDeals, stationCoordinates } from "./spawn-stations";
import { firstTreeHit } from "./tree-contact";

import { angleDifference, clamp, crash, flight, surfaceInput } from "./flight-state";
import type { FlightControls } from "./flight-state";
import { manualPitchRate, resetManualFlight, rollTime, rotateAircraft, updateElevator } from "./manual-flight";
import { elevatorLoop, finishBank, guideHeading, guidePitch, maintainTurnPitch, resetGuidance, placePreviewRoute, updateBank } from "./flight-guidance";
export { angleDifference, clamp, crash, CRASH_SECONDS, flight, MAX_PITCH } from "./flight-state";
export type { FlightControls, FlightState } from "./flight-state";
export { manualPitchRate, startRoll } from "./manual-flight";

// Contact probes lie on the tips, nose, tail and underside of the rendered airframe.
// Sweep the rotated hull across each segment, so a banked wing can touch first.
const contactPoints = [
    [-7.78,.41,3.7], [7.78,.41,3.7], [0,-.03,-10.47],
    [-1.17,-.86,2.4], [1.17,-.86,2.4], [0,-.60,6.7], [0,-.52,-4.2],
    [0,4.31,6.03], [0,4.31,7.48], [-4.05,-1.10,7.84], [4.05,-1.10,7.84],
];
let probeIndex=0, probeSweep=0;
const variantProbes=[[0,0,0],[0,0,0],[0,0,0],[0,0,0],[0,0,0],[0,0,0],[0,0,0]];
function currentProbes():number[][] {
    const index=fleetState.index;
    if(index===0)return contactPoints;
    const sweep=fleetState.sweep;
    if(probeIndex!==index || probeSweep!==sweep){
        const l=fleetLayout[index],q=sweptPoint(l.tipX,l.tipZ,sweep);
        variantProbes[0]=[-q[0],l.tipY,q[2]];variantProbes[1]=[q[0],l.tipY,q[2]];
        variantProbes[2]=[0,0,l.nose];variantProbes[3]=[0,index===1?-1.18:-.72,-2.7];
        variantProbes[4]=[0,-.74,l.engineZ];variantProbes[5]=[-l.finX,l.finY,l.finZ];
        variantProbes[6]=[l.finX,l.finY,l.finZ];
        probeIndex=index;probeSweep=sweep;
    }
    return variantProbes;
}
const contact = {x:0, y:0, z:0};
function touches(x:number,y:number,z:number,yaw:number,pitch:number,bank:number,probes:number[][]):boolean {
    const cy=Math.cos(yaw), sy=Math.sin(yaw), cp=Math.cos(pitch), sp=Math.sin(pitch), cb=Math.cos(bank), sb=Math.sin(bank);
    for(const pt of probes){
        const u=pt[0]*cb+pt[1]*sb, v=pt[1]*cb-pt[0]*sb, w=v*sp+pt[2]*cp;
        const px=x+cy*u-sy*w, pz=z+sy*u+cy*w, py=y+v*cp-pt[2]*sp;
        const surface=groundHeight(px,pz);
        const ground=py<=surface;
        if (ground || hitsLandmark(px,py,pz) || (py-surface<64 && firstTreeHit(px,py,pz,px,py,pz)===0)) {
            contact.x=px; contact.y=ground?surface:py; contact.z=pz;
            return true;
        }
    }
    return false;
}
export function opponentWorldContact(x:number,y:number,z:number,dx:number,dy:number,dz:number,yaw:number,pitch:number,bank:number):number {
    const steps=Math.max(1,Math.ceil(Math.hypot(dx,dy,dz)/1.5));
    for(let i=0;i<=steps;i++) {
        const t=i/steps;
        if(touches(x+dx*t,y+dy*t,z+dz*t,yaw,pitch,bank,contactPoints)) return t;
    }
    return 2;
}
export const worldContactPoint=contact;
function detectContact(x:number,y:number,z:number,oldYaw:number,oldPitch:number,oldBank:number):boolean {
    const f=flight;
    const dx=f.x-x,dy=f.y-y,dz=f.z-z;
    let da = angleDifference(f.heading, oldYaw);
    let dp = f.pitch - oldPitch;
    let db = angleDifference(f.bank, oldBank);
    // At a vertical crossing the same attitude has two Euler representations.
    // Sweep the nearby one to avoid swinging the wing probes around a half turn.
    const alternatePitch = angleDifference(Math.PI - f.pitch, oldPitch);
    const alternateYaw = angleDifference(f.heading + Math.PI, oldYaw);
    const alternateBank = angleDifference(f.bank + Math.PI, oldBank);
    if (Math.abs(alternateYaw) + Math.abs(alternatePitch) + Math.abs(alternateBank) <
        Math.abs(da) + Math.abs(dp) + Math.abs(db)) {
        da = alternateYaw;
        dp = alternatePitch;
        db = alternateBank;
    }
    const steps=Math.max(1,Math.ceil((Math.hypot(dx,dy,dz)+10*(Math.abs(db)+Math.abs(dp)+Math.abs(da)))/2.0));
    for(let i=0;i<=steps;i++){
        let high=i/steps;
        if(!touches(x+dx*high,y+dy*high,z+dz*high,oldYaw+da*high,oldPitch+dp*high,oldBank+db*high,currentProbes()))continue;
        let low=Math.max(0,(i-1)/steps);
        for(let j=0;j<7;j++){
            const mid=(low+high)*.5;
            if(touches(x+dx*mid,y+dy*mid,z+dz*mid,oldYaw+da*mid,oldPitch+dp*mid,oldBank+db*mid,currentProbes()))high=mid;
            else low=mid;
        }
        touches(x+dx*high,y+dy*high,z+dz*high,oldYaw+da*high,oldPitch+dp*high,oldBank+db*high,currentProbes());
        crash.active=true;crash.serial++;crash.age=0;
        crash.x=contact.x;crash.y=contact.y;crash.z=contact.z;crash.heading=oldYaw+da*high;
        const angle=oldPitch+dp*high, horizontalSpeed=f.speed*Math.cos(angle);
        crash.vx=Math.sin(crash.heading)*horizontalSpeed;crash.vz=-Math.cos(crash.heading)*horizontalSpeed;
        crash.vy=Math.sin(angle)*f.speed;
        crash.water=contact.y<=0 && terrainHeight(contact.x,contact.z)<=0;
        f.x=crash.x;f.y=crash.y;f.z=crash.z;f.heading=crash.heading;
        f.speed=0;f.climb=0;f.clearance=Math.max(0,contact.y-groundHeight(contact.x,contact.z));f.boost=0;f.turnRate=0;
        resetManualFlight();
        return true;
    }
    return false;
}
// All initial LAN seats use the same deal. Menu previews cycle through it.
let stationDeals:number[][]=[];
const previewSeats:number[]=[];
export function dealPatrolStarts(matchSeed:number):void {
    stationDeals=patrolStartDeals(matchSeed);
    previewSeats.length=0;
    for(const deal of stationDeals)previewSeats.push(0);
}
dealPatrolStarts(Math.random()*2147483646);
export function stationForPlayer(map:number,seat:number):number {
    return stationDeals[map][seat];
}
export let spawnSlot=0, freeForAllSpawn=false;
export function spawnPatrolPlayer(seat:number,scattered=false):void {
    placePatrolStart(stationForPlayer(activeMap,seat),scattered);
}
export function placePatrolStart(station:number,scattered:boolean):void {
    freeForAllSpawn=scattered;
    respawnPatrolPlayer(station);
}
export function startMapPreview():void {
    const seat=previewSeats[activeMap];
    spawnPatrolPlayer(seat);
    previewSeats[activeMap]=(seat+1)%stationDeals[activeMap].length;
}
export function stationPosition(station:number,scattered=false):{x:number,y:number,z:number,heading:number} {
    const p=stationCoordinates(activeMap,station,scattered), x=p.x, z=p.z, heading=p.heading;
    let y=Math.max(283,groundHeight(x,z)+220);
    for(let ahead=40;ahead<=640;ahead+=40)y=Math.max(y,groundHeight(x+ahead*Math.sin(heading),z-ahead*Math.cos(heading))+100);
    return {x,y,z,heading};
}
export function respawnPatrolPlayer(station:number):void {
    spawnSlot=station;
    resetPatrolSpawn();
}
export function resetPatrolSpawn():void {
    const f=flight,start=stationPosition(spawnSlot,freeForAllSpawn);
    f.x=start.x;f.y=start.y;f.z=start.z;
    placePreviewRoute(f.x,f.z);
    f.clearance=f.y-groundHeight(f.x,f.z);
    f.heading=start.heading;f.pitch=0;f.bank=activeMap===0 ? .06 : 0;f.speed=82;f.climb=0;f.g=1;f.turnRate=0;f.boost=0;
    setPatrolCourse(f.x,f.z,f.heading);
    f.throttle=1; f.flaps=0;f.gear=0;f.airbrake=0;f.stall=0;resetManualFlight();
    pendingAirHit=false;
    crash.active=false;crash.airborne=false;crash.collision=false;crash.falling=false;crash.age=0;resetGuidance();
}
export let outsideSeconds = 0;
let pendingAirHit = false;
export function queueAirHit(): boolean {
    if (crash.active || pendingAirHit) return false;
    pendingAirHit=true;
    return true;
}
export function queueAirCollision(x: number, y: number, z: number): void {
    if (crash.active) return;
    pendingAirHit = true;
    crash.collision = true;
    flight.x = x; flight.y = y; flight.z = z;
}
function advanceWreck(dt: number): void {
    crash.fallTime += dt;
    const x = crash.x + crash.vx * dt, z = crash.z + crash.vz * dt;
    const y = crash.y + crash.vy * dt - 14 * dt * dt;
    const floor = groundHeight(x,z);
    crash.vy -= 28 * dt;
    crash.x = x; crash.y = Math.max(floor,y); crash.z = z;
    flight.x = x; flight.y = crash.y; flight.z = z;
    if (y <= floor) {
        crash.falling = false;
        crash.water = terrainHeight(x,z) <= 0;
    }
}

export function advanceFlight(dt: number, pilot: FlightControls, holdPreview=false): void {
    const f = flight;
    f.elapsed += dt;
    // The opening shot plays at one fifth flight speed. The airspeed and
    // attitude are already set for normal flight when the player takes over.
    if (!pilot.active) {
        if(holdPreview)return;
        dt *= .2;
    }
    if (crash.active) {
        outsideSeconds = 0;
        if (crash.falling) advanceWreck(dt);
        crash.age += dt;
        return;
    }
    const outside = pilot.active && outsidePatrol(f.x, f.z);
    outsideSeconds = outside ? outsideSeconds + dt : 0;
    if (outsideSeconds >= 10 - .000001) {
        pendingAirHit = true;
        outsideSeconds = 0;
    }
    if (pendingAirHit) {
        pendingAirHit = false;
        crash.airborne = true;
        crash.falling = true;
        crash.fallTime = 0;
        crash.active = true;
        crash.age = 0;
        crash.serial++;
        crash.water = false;
        crash.x = f.x; crash.y = f.y; crash.z = f.z;
        crash.heading = f.heading;
        crash.vx = Math.sin(f.heading)*Math.cos(f.pitch)*f.speed;
        crash.vy = f.climb;
        crash.vz = -Math.cos(f.heading)*Math.cos(f.pitch)*f.speed;
        f.speed = 0; f.boost = 0; f.climb = 0; f.turnRate = 0;
        return;
    }
    const oldX = f.x, oldZ = f.z, oldHeading = f.heading, oldBank = f.bank;
    f.throttle = pilot.boost ? 1.1 : pilot.throttle;
    const burnerPower = pilot.boost ? 1 : clamp((pilot.throttle - 1) * 10, 0, 1);
    f.boost += (burnerPower - f.boost) * (1 - Math.exp(-4.5 * dt));
    f.flaps += (pilot.flaps - f.flaps) * (1 - Math.exp(-5 * dt));
    f.gear += ((pilot.gear ? 1 : 0) - f.gear) * (1 - Math.exp(-3.5 * dt));
    f.airbrake += ((pilot.airbrake ? 1 : 0) - f.airbrake) * (1 - Math.exp(-6 * dt));
    const yawError = pilot.mouseCourse ? angleDifference(pilot.aimYaw, f.heading) : 0;
    const lastPitch = f.pitch;
    const deliberateRoll = pilot.roll !== 0 || rollTime >= 0;
    updateBank(dt, pilot, yawError);
    updateElevator(dt, pilot);
    guidePitch(dt, pilot);
    const thrust = 42 + 40 * Math.min(1, pilot.throttle) + 76 * f.boost;
    const drag = f.flaps * 5 + f.gear * 8 + f.airbrake * 30;
    const altitude=clamp((f.y-4200)/3600,0,1);
    const thinAir=altitude*altitude*(3-2*altitude);
    const targetSpeed = Math.max(22-8*thinAir, thrust*(1-.88*thinAir)-drag-(10+26*thinAir)*Math.sin(f.pitch));
    f.speed += (targetSpeed - f.speed) * (1 - Math.exp(-.82*(1-.72*thinAir)*dt));
    const liftSpeed=32+38*thinAir;
    const liftLoss=thinAir*clamp((liftSpeed-f.speed)/(.6*liftSpeed),0,1);
    const stalled=liftLoss>.34 || (f.stall>.48 && f.speed<liftSpeed+10 && f.pitch>.22);
    f.stall+=((stalled?1:liftLoss)-f.stall)*(1-Math.exp(-1.4*dt));
    const authority = clamp(f.speed / 82, 0.42, 1.15);
    guideHeading(dt, pilot, yawError, authority);
    rotateAircraft(dt, pilot, authority, oldHeading);
    maintainTurnPitch(dt, lastPitch);
    finishBank(pilot, deliberateRoll, oldBank);
    // A compass heading reverses at vertical. Report the physical rotation
    // about world up to the instruments, and keep the ailerons and rudder neutral.
    if (elevatorLoop) f.turnRate = manualPitchRate * Math.sin(f.bank) * Math.cos(f.pitch);
    const pitchRate = (f.pitch-lastPitch)/dt;
    const horizontalRate = f.turnRate*Math.cos(f.pitch);
    const roll = elevatorLoop ? 0 : pilot.roll || clamp(angleDifference(f.bank,oldBank)/(dt*3.3),-1,1);
    const pitch = pilot.elevator || clamp((pitchRate*Math.cos(f.bank)+horizontalRate*Math.sin(f.bank))/1.4,-1,1);
    const yaw = elevatorLoop ? 0 : pilot.rudder || clamp((horizontalRate*Math.cos(f.bank)-pitchRate*Math.sin(f.bank))/.9,-1,1);
    const response = 1-Math.exp(-18*dt);
    surfaceInput.roll += (roll-surfaceInput.roll)*response;
    surfaceInput.pitch += (pitch-surfaceInput.pitch)*response;
    surfaceInput.yaw += (yaw-surfaceInput.yaw)*response;
    const travel = f.speed * Math.cos(f.pitch) * dt;
    f.x += Math.sin(f.heading) * travel;
    f.z -= Math.cos(f.heading) * travel;
    const floor = groundHeight(f.x, f.z);
    const previousY = f.y;
    const flapLift = f.flaps * 1.7 * authority * Math.cos(f.bank) * Math.cos(f.pitch);
    const sink=f.stall*(30+.60*f.speed);
    f.y += (f.speed * Math.sin(f.pitch) + flapLift - sink) * dt;
    if(pilot.active){
        if(detectContact(oldX,previousY,oldZ,oldHeading,lastPitch,oldBank))return;
    }else f.y = Math.max(floor + (floor > 0 ? 7 : 2.65), f.y);
    f.climb = (f.y - previousY) / Math.max(0.0001, dt);
    f.clearance = f.y - floor;
    const load = 1 / Math.max(0.4, Math.cos(f.bank)) + (f.pitch - lastPitch) * f.speed / (Math.max(0.0001, dt) * 9.81);
    f.g += (clamp(load, -2.5, 7.5) - f.g) * (1 - Math.exp(-4 * dt));
}
