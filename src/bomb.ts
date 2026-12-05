import { combatCue, emitCombat, onlineCombat, projectileId } from "./combat-sync";
import type { CombatCue } from "./combat-sync";
import { assets, audio, scene } from "clay";
import { Group, Mesh, Object3D, PositionalAudio, Vector3 } from "three";
import { makeBomb, makeBombCradle } from "./bomb-model";
import { flight, crash } from "./flight";
import { explodeBomb } from "./impact";
import { clips, listener, playWorldSound } from "./world-sound";
import { firstTreeHit } from "./tree-contact";
import { groundHeight, terrainHeight } from "./world";

export const bomb={cooldown:0,airborne:false,drops:0,hits:0,x:0,y:0,z:0,vx:0,vy:0,vz:0,water:false};
const recharge=30,gravity=33;
const rack=makeBombCradle(),loaded=makeBomb();
const falling=new Mesh(loaded.geometry,loaded.material);
rack.name="Belly bomb cradle";loaded.name="Mounted belly bomb";falling.name="Falling belly bomb";
loaded.position.set(0,-2.10,.38);falling.visible=false;scene.add(falling);
export function attachBomb(jet:Group,local=true):{bomb:Mesh,cradle:Object3D} {
    const mounted=local?loaded:loaded.clone(), holder=local?rack:rack.clone();
    jet.add(holder);jet.add(mounted);
    return {bomb:mounted,cradle:holder};
}

function showMountedBomb(visible:boolean):void {
    loaded.visible=visible;
    rack.visible=visible;
}

let bombId=-1;
let ready=false,releaseYaw=0,releaseBank=0,age=0;
const where=new Vector3(),start=new Vector3(),end=new Vector3();
// Three positions on the physical shell, from blunt nose to the tail frame.
const shell=[new Vector3(0,-.18,-3.58),new Vector3(0,-1.08,-.48),new Vector3(0,-1.02,3.66)];
const oldPoints=[new Vector3(),new Vector3(),new Vector3()];

export function resetBomb():void {
    bomb.airborne=false;bomb.cooldown=0;falling.visible=false;
    for(const other of remoteBombs)other.clear();
}
export function dropBomb():boolean {
    if(!ready||crash.active||bomb.cooldown>0||bomb.airborne)return false;
    loaded.getWorldPosition(where);loaded.getWorldQuaternion(falling.quaternion);
    falling.position.copy(where);falling.visible=true;showMountedBomb(false);
    bomb.x=where.x;bomb.y=where.y;bomb.z=where.z;
    playWorldSound(clips.rack, where.x, where.y, where.z, .74, 45);
    const levelSpeed=flight.speed*Math.cos(flight.pitch);
    bomb.vx=Math.sin(flight.heading)*levelSpeed;bomb.vz=-Math.cos(flight.heading)*levelSpeed;
    bomb.vy=flight.climb;
    releaseBank=Math.atan2(Math.sin(flight.bank),Math.cos(flight.bank));
    releaseYaw=flight.heading;age=0;
    bombId=projectileId();
    if(onlineCombat)emitCombat(combatCue("bomb",bombId,bomb.x,bomb.y,bomb.z,bomb.vx,bomb.vy,bomb.vz,flight.pitch,releaseYaw,releaseBank));
    bomb.airborne=true;bomb.water=false;bomb.cooldown=recharge;bomb.drops++;
    return true;
}

// Sweep each piece of the shell across the frame. Keep the earliest tree,
// hillside or lake intersection, even when the centre is still in midair.
function sweep(dt:number):void {
    for(let j=0;j<shell.length;j++)falling.localToWorld(oldPoints[j].copy(shell[j]));
    age+=dt;
    const dy=bomb.vy*dt-.5*gravity*dt*dt;
    falling.position.set(bomb.x+bomb.vx*dt,bomb.y+dy,bomb.z+bomb.vz*dt);
    const nextVy=bomb.vy-gravity*dt;
    const pitch=Math.atan2(nextVy,Math.hypot(bomb.vx,bomb.vz));
    const roll=releaseBank*Math.exp(-age*1.25)+.07*Math.sin(age*4.6)*(1-Math.exp(-age));
    falling.rotation.set(pitch,-releaseYaw,-roll,"YXZ");
    let best=2;
    for(let j=0;j<shell.length;j++){
        start.copy(oldPoints[j]);falling.localToWorld(end.copy(shell[j]));
        const dx=end.x-start.x,dy=end.y-start.y,dz=end.z-start.z;
        let hit=firstTreeHit(start.x,start.y,start.z,end.x,end.y,end.z);
        let ground=false;
        const span=Math.min(1,hit,best);
        const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)*span/6));
        for(let i=0;i<=steps;i++){
            const f=span*i/steps;
            if(start.y+f*dy>groundHeight(start.x+f*dx,start.z+f*dz))continue;
            let low=span*Math.max(0,i-1)/steps,high=f;
            for(let k=0;k<6;k++){
                const m=(low+high)*.5;
                if(start.y+m*dy<=groundHeight(start.x+m*dx,start.z+m*dz))high=m;else low=m;
            }
            if(high<=hit){hit=high;ground=true;}
            break;
        }
        if(hit<best){
            best=hit;
            where.set(start.x+dx*hit,start.y+dy*hit,start.z+dz*hit);
            if(ground)where.y=groundHeight(where.x,where.z);
        }
    }
    if(best<=1){
        bomb.x=where.x;bomb.y=where.y;bomb.z=where.z;
        bomb.vy-=gravity*dt*best;
        bomb.water=terrainHeight(bomb.x,bomb.z)<=0;
        bomb.airborne=false;bomb.hits++;falling.visible=false;
        if(onlineCombat)emitCombat(combatCue("bomb-hit",bombId,bomb.x,bomb.y,bomb.z,bomb.vx,bomb.vy,bomb.vz,0,0,0,Number(bomb.water)));
        explodeBomb(bomb.x,bomb.y,bomb.z,bomb.water,bomb.vx,bomb.vy,bomb.vz,Math.max(0,bombId));
    }else{
        bomb.x=falling.position.x;bomb.y=falling.position.y;bomb.z=falling.position.z;
        bomb.vy=nextVy;
    }
}

export function updateBomb(dt:number,showAircraft:boolean):void {
    ready=!crash.active;
    if(dt>0){
        const remaining=bomb.cooldown-dt;
        bomb.cooldown=remaining<1e-8?0:remaining;
        if(bomb.airborne)sweep(dt);
        for(const other of remoteBombs)other.update(dt);
    }
    showMountedBomb(ready&&showAircraft&&bomb.cooldown===0);
}

const whistleClip=assets.audio("assets/sound/fall-whistle.wav");
class RemoteBomb {
    readonly mesh=new Mesh(loaded.geometry,loaded.material);
    readonly whistle=new PositionalAudio(listener);
    cue:CombatCue | undefined;
    age=0;
    constructor() {
        this.mesh.name="Remote falling bomb";this.mesh.visible=false;
        this.whistle.setBuffer(whistleClip).setLoop(true).setVolume(.29);
        this.whistle.setDistanceModel("inverse").setRefDistance(90).setRolloffFactor(.38);
        this.mesh.add(this.whistle);scene.add(this.mesh);
    }
    clear():void {
        this.mesh.visible=false;this.cue=undefined;
        if(this.whistle.isPlaying)this.whistle.stop();
    }
    release(c:CombatCue):void {
        this.cue=c;this.age=0;this.mesh.visible=true;
        this.mesh.position.set(c.x,c.y,c.z);
        this.mesh.rotation.set(c.pitch,-c.yaw,-c.roll,"YXZ");
        playWorldSound(clips.rack,c.x,c.y,c.z,.74,45);
    }
    update(dt:number):void {
        const c=this.cue;
        if(!c)return;
        const t=this.age+=dt;
        if(t>60){this.clear();return;}
        const speedGain=gravity*t;
        this.mesh.position.set(c.x+c.vx*t,c.y+(c.vy-.5*speedGain)*t,c.z+c.vz*t);
        const roll=c.roll*Math.exp(-t*1.25)+.07*Math.sin(t*4.6)*(1-Math.exp(-t));
        this.mesh.rotation.set(Math.atan2(c.vy-speedGain,Math.hypot(c.vx,c.vz)),-c.yaw,-roll,"YXZ");
        if(!audio.muted && !this.whistle.isPlaying)this.whistle.play();
        this.whistle.setPlaybackRate(.44+1.50*Math.exp(-speedGain/80)+1.38*Math.exp(-speedGain/27));
    }
}
const remoteBombs=Array.from({length:8},()=>new RemoteBomb());
export function receiveBombCue(seat:number,c:CombatCue):void {
    const fallingBomb=remoteBombs[seat];
    if(c.kind==="bomb")fallingBomb.release(c);
    else {
        if(fallingBomb.cue?.id===c.id)fallingBomb.clear();
        explodeBomb(c.x,c.y,c.z,c.detail===1,c.vx,c.vy,c.vz,c.id);
    }
}
