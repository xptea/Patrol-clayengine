import { scene } from "clay";
import { combatCue, emitCombat, onlineCombat, projectileId } from "./combat-sync";
import type { CombatCue } from "./combat-sync";
import { match, botContact, shootBot, sightBot, sweepBots } from "./match-flight";
import { SIGHT_DISTANCE } from "./mouse-aim";
import { sweepAirframe, struckPart } from "./aircraft-damage";
import { collisionSkin, damagePracticePlane, missingWings, opponentRotation, targetPosition, targetVelocity } from "./practice-plane";
import { clips, playWorldSound } from "./world-sound";
import { Euler, Quaternion, Vector3 } from "three";
import { flight, crash } from "./flight";
import { firstTreeHit } from "./tree-contact";
import { groundHeight, terrainHeight } from "./world";
import { markTreeFelled } from "./tree-damage";
import { addGunContact, beginTracers, clearGunFeedback, drawTracer, finishTracers, flash, muzzle, paintGunContacts, tracerLimit, tracerCapacity } from "./gun-feedback";

export const gun={heat:0,locked:false,firing:false,serial:0,hits:0,treeHits:0,ventSerial:0};
const interval=1/36, muzzleSpeed=1950, shotHeat=1/114, ventRate=.44, maxAge=2.35;
const impactFadeSeconds=.10;
const orientation=new Quaternion(),angles=new Euler(0,0,0,"YXZ"),look=new Vector3();
const touched={x:0,y:0,z:0,kind:0},normal=new Vector3(0,1,0);
class Bolt {
    alive=false;
    x=0;y=0;z=0;vx=0;vy=0;vz=0;
    age=0;paint=0;afterglow=0;
    id=-1;seat=-1;
}
const bolts:Bolt[]=[];
for(let i=0;i<tracerLimit;i++)bolts.push(new Bolt());
const remoteBolts:Bolt[]=[];
for(let i=tracerLimit;i<tracerCapacity;i++)remoteBolts.push(new Bolt());
const flashes=Array.from({length:10},()=>{
    const mesh=flash.clone();
    mesh.name="Remote Gatling flash";mesh.visible=false;
    scene.add(mesh);
    return {mesh,time:0,sound:0};
});
let nextRemoteBolt=0;
export function receiveGunCue(seat:number,c:CombatCue):void {
    const source=flashes[seat];
    if (c.kind==="gun-vent") {
        playWorldSound(clips.vent,c.x,c.y,c.z,.6,55);
        return;
    }
    if(c.kind==="gun") {
        const bolt=remoteBolts[nextRemoteBolt];
        nextRemoteBolt=(nextRemoteBolt+1)%remoteBolts.length;
        bolt.id=c.id;bolt.seat=seat;bolt.paint=c.id;bolt.age=0;bolt.alive=true;bolt.afterglow=0;
        bolt.x=c.x;bolt.y=c.y;bolt.z=c.z;bolt.vx=c.vx;bolt.vy=c.vy;bolt.vz=c.vz;
        source.mesh.position.set(c.x,c.y,c.z);
        source.mesh.rotation.set(c.pitch,c.yaw,c.roll,"YXZ");
        source.time=.048;
        if (source.sound<=0) {
            playWorldSound(clips.cannon,c.x,c.y,c.z,.7,115);
            source.sound=.36;
        }
        return;
    }
    const bolt=remoteBolts.find(b=>b.id===c.id && b.seat===seat);
    if (bolt) stopAt(bolt,c.x,c.y,c.z,0);
    normal.set(c.vx,c.vy,c.vz);
    addGunContact(c.x,c.y,c.z,normal,c.detail,c.id);
    if (c.detail>=2 && c.detail<=5) markTreeFelled(c.pitch,c.yaw);
    if (c.roll===1) {
        const clip=c.detail===6?clips.metal:c.detail===1?clips.water:clips.surface;
        playWorldSound(clip,c.x,c.y,c.z,c.detail===6?.86:.48,c.detail===6?260:100);
    }
}
let cursor=0, delay=0, flashTime=0, idleTime=0, wasHeld=false, pendingTap=false, crashCleared=false;
let randomState=3761;
let nextHitSound = 0, nextSurfaceSound = 0;
function jitter():number{randomState=randomState*48271%2147483647;return randomState/2147483647-.5;}

export const sightPoint = new Vector3();
function positionMuzzle():void{
    const f=flight;
    angles.set(f.pitch,-f.heading,-f.bank,"YXZ");orientation.setFromEuler(angles);
    look.set(-.94,.29,-6.12).applyQuaternion(orientation);
    muzzle.position.set(f.x+look.x,f.y+look.y,f.z+look.z);
    muzzle.quaternion.copy(orientation);
    sightPoint.set(0,0,-SIGHT_DISTANCE).applyQuaternion(orientation).add(muzzle.position);
}
const leadOrigin=new Vector3();
export function projectGunLead(point: Vector3): void {
    const position = sightBot ? leadOrigin.copy(sightBot.root.position) : targetPosition;
    const velocity = sightBot ? sightBot.velocity : targetVelocity;
    point.copy(position);
    // Draw the cue at the end of a nominal in-game round, before burst spread.
    for (let i=0;i<3;i++) {
        const travelTime = muzzle.position.distanceTo(point)/(muzzleSpeed+flight.speed);
        point.copy(position).addScaledVector(velocity,travelTime);
        point.y += 24 * travelTime * travelTime;
    }
}
function emitRound(timeAgo:number):void{
    const b=bolts[cursor];cursor=(cursor+1)%tracerLimit;
    const spread=.0056+.0042*gun.heat;
    look.set(jitter()*spread,jitter()*spread,-1).normalize().applyQuaternion(orientation);
    const along=flight.speed*Math.cos(flight.pitch);
    b.x=muzzle.position.x;b.y=muzzle.position.y;b.z=muzzle.position.z;
    // A slow frame may contain several shots. Backdate their origins along
    // the jet's movement and sweep each one through its own time in flight.
    if(timeAgo>0){
        const travel=flight.speed*timeAgo*Math.cos(flight.pitch);
        b.x-=Math.sin(flight.heading)*travel;b.z+=Math.cos(flight.heading)*travel;
        b.y-=flight.speed*Math.sin(flight.pitch)*timeAgo;
    }
    b.vx=look.x*muzzleSpeed+Math.sin(flight.heading)*along;
    b.vy=look.y*muzzleSpeed+flight.speed*Math.sin(flight.pitch);
    b.vz=look.z*muzzleSpeed-Math.cos(flight.heading)*along;b.age=0;b.alive=true;b.afterglow=0;
    b.id=projectileId();
    gun.serial++;b.paint=b.id>0?b.id:gun.serial;
    if(onlineCombat)emitCombat(combatCue("gun",b.id,b.x,b.y,b.z,b.vx,b.vy,b.vz,angles.x,angles.y,angles.z));
    gun.heat=Math.min(1,gun.heat+shotHeat);flashTime=Math.max(0,.020-timeAgo);
    flash.rotation.z=jitter()*Math.PI;flash.scale.z=.8+(jitter()+.5)*.44;
    if(gun.heat>=.999999){
        gun.heat=1;gun.locked=true;gun.firing=false;gun.ventSerial++;
        if(onlineCombat)emitCombat(combatCue("gun-vent",projectileId(),b.x,b.y,b.z));
    }
    if(timeAgo>0)stepBolt(b,timeAgo);
}

function stopAt(b:Bolt,x:number,y:number,z:number,travelTime:number):void{
    b.x=x;b.y=y;b.z=z;b.age+=travelTime;b.alive=false;b.afterglow=impactFadeSeconds;
}

function stepBolt(b:Bolt,dt:number):void{
    const x=b.x,y=b.y,z=b.z;
    const dx=b.vx*dt,dy=b.vy*dt-24*dt*dt,dz=b.vz*dt;
    const treeContact=firstTreeHit(x,y,z,x+dx,y+dy,z+dz,touched);
    const span=Math.min(1,treeContact);
    // Sample closely enough to catch a narrow crest between the two ends;
    // compare with the actual tree intersection so the nearer surface wins.
    const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)*span/7));
    let terrainContact=2;
    for(let i=1;i<=steps;i++){
        let end=span*i/steps;
        if(y+dy*end>groundHeight(x+dx*end,z+dz*end))continue;
        let start=span*(i-1)/steps;
        for(let j=0;j<5;j++){
            const mid=(start+end)*.5;
            if(y+dy*mid<=groundHeight(x+dx*mid,z+dz*mid))end=mid;
            else start=mid;
        }
        terrainContact=end;break;
    }
    const t=Math.min(treeContact,terrainContact);
    let airHit=2;
    if (match.active) {
        sweepBots(x,y,z,dx,dy,dz,dt,true);
        airHit=botContact.fraction;
    } else {
        const skin=collisionSkin();
        if (skin) {
            sweepAirframe(x-targetPosition.x+targetVelocity.x*dt,
                y-targetPosition.y+targetVelocity.y*dt,z-targetPosition.z+targetVelocity.z*dt,
                dx-targetVelocity.x*dt,dy-targetVelocity.y*dt,dz-targetVelocity.z*dt,opponentRotation,skin,missingWings());
            airHit=struckPart.fraction;
        }
    }
    if (airHit<t && airHit<=1) {
        const hx=x+dx*airHit, hy=y+dy*airHit, hz=z+dz*airHit;
        normal.set(-dx,-dy,-dz).normalize();
        addGunContact(hx,hy,hz,normal,6,b.paint);
        const audible=flight.elapsed>=nextHitSound;
        if (audible) {
            playWorldSound(clips.metal,hx,hy,hz,.86,260);
            nextHitSound=flight.elapsed+.085;
        }
        if (onlineCombat)emitCombat(combatCue("gun-hit",b.id,hx,hy,hz,normal.x,normal.y,normal.z,0,0,Number(audible),6));
        if (match.active && botContact.bot) shootBot(botContact.bot,botContact.part);
        else damagePracticePlane(struckPart.index,struckPart.point,b.paint);
        gun.hits++;
        stopAt(b,hx,hy,hz,dt*airHit);
        return;
    }
    if(t<=1){
        const tx=x+dx*t,tz=z+dz*t,ty=y+dy*t;
        const wet = terrainContact <= treeContact && terrainHeight(tx,tz) <= 0;
        const audible=flight.elapsed>=nextSurfaceSound;
        if (audible) {
            playWorldSound(wet ? clips.water : clips.surface,tx,ty,tz,.48,100);
            nextSurfaceSound = flight.elapsed + .14;
        }
        let style=wet?1:0,hitY=ty,treeX=0,treeZ=0;
        if(treeContact<terrainContact){
            // Only the trunk or crown actually crossed by this round falls.
            // Nearby trees stay present, even when their crowns overlap.
            treeX=Math.floor(touched.x/16);treeZ=Math.floor(touched.z/16);
            markTreeFelled(treeX,treeZ);
            style=touched.kind>1.5?5:touched.kind>.58?4:touched.kind>.38?3:2;
            normal.set(0,1,0);gun.treeHits++;
        }else{
            if(wet)normal.set(0,1,0);
            else normal.set(groundHeight(tx-3,tz)-groundHeight(tx+3,tz),6,groundHeight(tx,tz-3)-groundHeight(tx,tz+3)).normalize();
            hitY=groundHeight(tx,tz);
        }
        addGunContact(tx,hitY,tz,normal,style,b.paint);
        if (onlineCombat)emitCombat(combatCue("gun-hit",b.id,tx,hitY,tz,normal.x,normal.y,normal.z,treeX,treeZ,Number(audible),style));
        stopAt(b,tx,ty,tz,dt*t);gun.hits++;return;
    }
    b.x+=dx;b.y+=dy;b.z+=dz;b.vy-=48*dt;b.age+=dt;
    if(b.age>=maxAge)b.alive=false;
}

export function releaseGunTrigger():void{
    wasHeld=false;pendingTap=false;gun.firing=false;
}

export function resetGun(preserveRounds=false):void{
    releaseGunTrigger();gun.heat=0;gun.locked=false;
    delay=0;flashTime=0;idleTime=0;cursor=0;
    nextHitSound=0; nextSurfaceSound=0;
    if(!preserveRounds) {
        for(const pool of [bolts,remoteBolts])for(const b of pool){b.alive=false;b.afterglow=0;b.id=-1;}
        for(const source of flashes){source.mesh.visible=false;source.time=0;source.sound=0;}
        clearGunFeedback();
    }
    muzzle.visible=false;flash.visible=false;
}

export function updateGun(dt:number,held:boolean,showAircraft:boolean):void {
    if(crash.active){
        if(!crashCleared){resetGun(onlineCombat);crashCleared=true;}
        if(!onlineCombat)return;
        held=false;
    }else crashCleared=false;
    positionMuzzle();muzzle.visible=showAircraft;
    if(dt<=0)return;
    for(const b of bolts){
        if(b.alive)stepBolt(b,dt);
        else b.afterglow=Math.max(0,b.afterglow-dt);
    }
    flashTime=Math.max(0,flashTime-dt);
    if(gun.locked){
        gun.heat=Math.max(0,gun.heat-ventRate*dt);gun.firing=false;
        if(gun.heat<=.000001){gun.heat=0;gun.locked=false;delay=0;}
    }else{
        if(held&&!wasHeld)pendingTap=true;
        delay-=dt;
        if(held||pendingTap){
            idleTime=0;gun.firing=true;
            if(delay<=.000001){
                // Give a fresh press one shot on this frame. Begin its flight at the
                // start of the step, and time repeats from the sampled trigger press.
                if(!wasHeld)delay=0;
                do {
                    emitRound(wasHeld?Math.max(0,-delay):dt);
                    delay+=interval;
                }while(held && !gun.locked && delay<=.000001);
                pendingTap=false;
            }
        }else{
            gun.firing=false;idleTime+=dt;delay=Math.max(0,delay);
            if(idleTime>.14)gun.heat=Math.max(0,gun.heat-.30*dt);
        }
    }
    wasHeld=held;flash.visible=flashTime>0&&showAircraft;
    beginTracers();
    for(const source of flashes) {
        source.mesh.visible=source.time>0;
        source.time-=dt;source.sound-=dt;
    }
    for(const b of remoteBolts) {
        if (b.alive) {
            b.x+=b.vx*dt;b.y+=(b.vy-24*dt)*dt;b.z+=b.vz*dt;b.vy-=48*dt;b.age+=dt;
            if (b.age>=maxAge) b.alive=false;
        } else b.afterglow=Math.max(0,b.afterglow-dt);
    }
    for(const pool of [bolts,remoteBolts])for(const b of pool)if(b.alive || b.afterglow>0){
        // Alternate long trails with short bright rounds so the burst has visible gaps.
        const tailLength=b.paint%3===1?76:24;
        const length=Math.min(tailLength,Math.max(.4,b.age*Math.hypot(b.vx,b.vy,b.vz)));
        const intensity=b.alive?1:b.afterglow/impactFadeSeconds;
        drawTracer(b.x,b.y,b.z,b.vx,b.vy,b.vz,length,intensity);
    }
    finishTracers();paintGunContacts(dt);
}
