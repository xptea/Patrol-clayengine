import { makeWreckSmoke } from "./wreck-smoke";
import { combatCue, emitCombat, onlineCombat, projectileId } from "./combat-sync";
import type { CombatCue } from "./combat-sync";
import { match, matchAircraft, sightBot, botContact, sweepBots, downBot, localSeat, reportBotMissile } from "./match-flight";
import type { MatchBot } from "./match-flight";
import { Airbrakes } from "./airbrakes";
import { FleetModel } from "./fleet";
import { aircraftNames, fleetLayout, fleetState, phantomFlameInset, sweptPoint } from "./fleet-layout";
import { aircraftContact } from "./air-contact";
import type { Flare } from "./flares";
import { divertsToFlare, opponentFlares, playerFlares, remoteFlares } from "./flares";
import { brush } from "./particle-brush";
import { seeker, opponent, targetPosition, targetVelocity, hitPracticePlane, targetExists } from "./practice-plane";
import { Color, Group, Mesh, Object3D, Vector2, Vector3 } from "three";
import { ColorSequence, NumberRange, NumberSequence, ParticleEmitter, Trail, scene } from "clay";
import { AirframeControls, buildMissile, makeAirframe, makePlume } from "./airframe";
import { groundHeight, terrainHeight } from "./world";
import { firstTreeHit } from "./tree-contact";
import { missileAirburst, strike, updateStrikes, explodeAirframe, clearStrikes } from "./impact";
import { flight, crash, queueAirHit } from "./flight";
import { attachBomb } from "./bomb";
import { exhaustFlows, exhaustState } from "./exhaust-shimmer";
export { impactSerial } from "./impact";

import { camera } from "./cameras";
import { clips, playWorldSound } from "./world-sound";
import { surfaceInput } from "./flight-state";

const airframeControls = new AirframeControls();
const flybySide=new Vector3();
const phantom=makeAirframe(true,airframeControls);
phantom.add(airframeControls.root);
const jet=new Group();
export const aircraftAudioPosition=new Vector3();
jet.add(phantom);
jet.add(airframeControls.gear);
const brakes=aircraftNames.map((name,index)=>new Airbrakes(index));
for(let i=0;i<brakes.length;i++){jet.add(brakes[i].root);brakes[i].root.visible=i===0;}
jet.name="Patrol | Kestrel 07";
jet.visible=false;
scene.add(jet);
jet.add(exhaustFlows);
attachBomb(jet);
const missileShape=buildMissile();
const nozzleShape=makePlume();
function missileModel():Mesh{return new Mesh(missileShape.geometry,missileShape.material);}
function plumeModel():Mesh{return new Mesh(nozzleShape.geometry,nozzleShape.material);}

function ribbon(root:Object3D,x:number,y:number,z:number,width:number,lifetime:number,tint:number):Trail {
    const a=new Object3D(),b=new Object3D();a.position.set(x-width/2,y,z);b.position.set(x+width/2,y,z);
    root.add(a);root.add(b);
    const trail=new Trail();
    trail.attachment0=a;trail.attachment1=b;trail.faceCamera=true;
    trail.lifetime=lifetime;trail.minLength=.35;trail.maxLength=85;
    trail.color=new ColorSequence(new Color(tint));trail.widthScale=new NumberSequence(1,.50);
    trail.transparency=new NumberSequence(.03,.78);
    trail.enabled=false;scene.add(trail);
    return trail;
}
const burners:Mesh[]=[];
for(const side of [-1,1]){
    const plume=plumeModel();plume.position.set(side*1.17,-.09,fleetLayout[0].engineZ-phantomFlameInset);
    jet.add(plume);burners.push(plume);
}

const skimmer=new Group();scene.add(skimmer);
const wakes:Trail[]=[];
for(const side of [-1,1]) {
    const edge=ribbon(skimmer,side*2.5,.15,2.1,1.15,1.25,0xe3efe5);
    edge.widthScale=new NumberSequence(.15,2.4);wakes.push(edge);
}
const mist=new ParticleEmitter();mist.enabled=false;mist.texture=brush;mist.rate=30;
mist.size=new NumberSequence(.65,.16);mist.color=new ColorSequence(new Color(0xe5f0df));
mist.transparency=new NumberSequence(0,.72);mist.lifetime=new NumberRange(.48,.97);
mist.speed=new NumberRange(2.5,7.8);mist.spreadAngle=new Vector2(45,48);
mist.acceleration=new Vector3(0,-9.8,0);skimmer.add(mist);

class Rail {
    mesh=missileModel();
    timer=0;
    constructor(x:number,z:number) {
        this.mesh.name=(x<0?"Port ":"Starboard ")+(Math.abs(x)>4?"outer store":"inner store");
        this.mesh.position.set(x,-.73,z);jet.add(this.mesh);
    }
}
const rails:Rail[]=[new Rail(-5.72,2.10),new Rail(5.72,2.10),new Rail(-3.49,.78),new Rail(3.49,.78)];
let railCursor=0;
let heading=0,pitch=0,fireTimer=0,ready=false;
const launchPoint=new Vector3();
const ejectionPoint=new Vector3();
let recovering=false;
const DROP_TIME=.20;
const AIR_MISSILE_LIFETIME = 5.4;
const ARM_TIME = .38;
const rocketDirection = new Vector3();
const aimDirection = new Vector3();
const turnAxis = new Vector3();
const flareDirection = new Vector3();
const targetDirection = new Vector3();
let launchSequence = 0;
export const missileThreat = { incoming: false, distance: Infinity, decoys: 0, position: new Vector3() };

class Rocket {
    root=new Group();
    smoke=new ParticleEmitter();
    flame=plumeModel();
    vapour:Trail;
    vx=0;vy=0;vz=0;t=0;
    targetId = -1;
    botTarget:MatchBot | undefined;
    botShooter:MatchBot | undefined;
    hostile = false;
    tracking = false;
    decoy: Flare | undefined;
    testedFlare = -1;
    flareRoll = 0;
    launchYaw=0;launchPitch=0;
    ignited=false;
    active=false;
    id=-1;
    threatSeat=-1;
    constructor(){
        const body=missileModel(),jetFlame=this.flame;
        this.root.add(body);jetFlame.position.z=1.63;
        jetFlame.scale.set(.54,.54,1.50);this.root.add(jetFlame);this.root.visible=false;
        this.root.name="Fired missile";scene.add(this.root);
        this.vapour=ribbon(this.root,0,0,1.7,.29,1.4,0xf1dbca);
        this.vapour.widthScale=new NumberSequence(.62,2.05);this.vapour.maxLength=330;
        this.vapour.transparency=new NumberSequence(.24,.94);
        this.smoke.texture=brush;this.smoke.rate=69;this.smoke.size=new NumberSequence(.53,2.7);
        this.smoke.color=new ColorSequence(new Color(0xf6dbb9), new Color(0xb5a8a9));
        this.smoke.lifetime=new NumberRange(.72,1.68);this.smoke.speed=new NumberRange(.1,.7);
        this.smoke.transparency=new NumberSequence(.07,.92);this.smoke.enabled=false;
        this.smoke.position.set(0,0,2.4);this.root.add(this.smoke);
    }
    launch(x:number,y:number,z:number,yaw:number,elevation:number,down:Vector3, speed:number):void{
        playWorldSound(clips.launch, x, y, z, .72, 95);
        this.id=projectileId();
        this.threatSeat=this.hostile?localSeat:this.botTarget?.seat ?? -1;
        this.t=0;this.active=true;this.root.visible=true;this.root.position.set(x,y,z);
        this.tracking = this.hostile || this.targetId >= 0;
        this.decoy = undefined;
        this.testedFlare = -1;
        this.flareRoll = (launchSequence++ * .61803398875 + .18) % 1;
        this.ignited=false;this.flame.visible=false;
        this.smoke.clear();this.smoke.enabled=false;this.vapour.clear();this.vapour.enabled=false;
        this.root.rotation.set(elevation,-yaw,0,"YXZ");
        // A nearly level launch chooses a patch of landscape straight ahead.
        let angle=elevation;
        if(!this.tracking && Math.abs(elevation)<.085){
            const range=Math.max(200,Math.min(2600,280+2.08*(y-groundHeight(x,z))));
            const tx=x+Math.sin(yaw)*range,tz=z-Math.cos(yaw)*range;
            angle=Math.atan2(groundHeight(tx,tz)-y,range);
        }
        this.launchYaw=yaw;this.launchPitch=angle;
        const along=Math.cos(elevation)*speed;
        this.vx=Math.sin(yaw)*along+down.x*16;
        this.vz=-Math.cos(yaw)*along+down.z*16;
        this.vy=Math.sin(elevation)*speed+down.y*16;
        if(onlineCombat)emitCombat(this.snapshot());
    }
    snapshot():CombatCue {
        const p=this.root.position,r=this.root.rotation;
        return combatCue("missile",this.id,p.x,p.y,p.z,this.vx,this.vy,this.vz,r.x,r.y,
            (this.ignited?1:0)+(this.tracking && this.decoy===undefined?2:0),this.threatSeat);
    }
    impact(x:number,y:number,z:number,style:number):void {
        if(onlineCombat)emitCombat(combatCue("missile-hit",this.id,x,y,z,this.vx,this.vy,this.vz,0,0,0,style));
        if(style===2)missileAirburst(x,y,z,this.vx,this.vy,this.vz,Math.max(0,this.id));
        else strike(x,z,style===1,this.vx,this.vy,this.vz,y,Math.max(0,this.id));
        this.clear();
    }
    travel(dt:number,gravity:number):void{
        const q=this.root.position;
        const ox=q.x,oy=q.y,oz=q.z;
        this.vy-=dt*gravity;
        const x=ox+this.vx*dt,z=oz+this.vz*dt,y=oy+this.vy*dt;
        // A shot can clear both ends of a height sample and still clip a crest.
        // Sweep at six-metre spacing, then refine the first surface crossing.
        const steps=Math.max(1,Math.ceil(Math.hypot(x-ox,z-oz)/6));
        let contact=firstTreeHit(ox,oy,oz,x,y,z);
        let canopy=contact<=1;
        for(let i=1;i<=steps;i++){
            const end=i/steps;
            if(oy+(y-oy)*end<=groundHeight(ox+(x-ox)*end,oz+(z-oz)*end)){
                let low=(i-1)/steps,high=end;
                for(let i=0;i<5;i++){
                    const f=(low+high)*.5;
                    if(oy+(y-oy)*f>groundHeight(ox+(x-ox)*f,oz+(z-oz)*f))low=f;else high=f;
                }
                if (high<contact) { contact=high; canopy=false; }
                break;
            }
        }
        if (this.t >= ARM_TIME) {
            let airHit = 2;
            if (this.decoy !== undefined && this.decoy.glow.visible) {
                const flare = this.decoy.glow.position;
                const v=this.decoy.velocity;
                airHit=aircraftContact(ox-flare.x+v.x*dt,oy-flare.y+v.y*dt,oz-flare.z+v.z*dt,
                    x-ox-v.x*dt,y-oy-v.y*dt,z-oz-v.z*dt,8);
            } else if (this.hostile && this.decoy === undefined && !crash.active) {
                const travel = flight.speed*Math.cos(flight.pitch)*dt;
                const moveX = Math.sin(flight.heading)*travel, moveZ = -Math.cos(flight.heading)*travel;
                const moveY = flight.climb*dt;
                airHit = aircraftContact(ox-flight.x+moveX,oy-flight.y+moveY,oz-flight.z+moveZ,
                    x-ox-moveX,y-oy-moveY,z-oz-moveZ,6);
            } else if (!this.hostile && this.decoy===undefined && match.active) {
                sweepBots(ox,oy,oz,x-ox,y-oy,z-oz,dt,false,this.botShooter);
                airHit=botContact.fraction;
            } else if (!this.hostile && this.decoy === undefined && targetExists(this.targetId < 0 ? seeker.generation : this.targetId)) {
                const moveX = targetVelocity.x*dt, moveY = targetVelocity.y*dt, moveZ = targetVelocity.z*dt;
                airHit = aircraftContact(ox-targetPosition.x+moveX,oy-targetPosition.y+moveY,oz-targetPosition.z+moveZ,
                    x-ox-moveX,y-oy-moveY,z-oz-moveZ,7);
            }
            if (airHit <= 1 && airHit < contact) {
                if (this.decoy !== undefined) {
                    const decoy=this.decoy;
                    decoy.reset();
                    this.impact(ox+(x-ox)*airHit,oy+(y-oy)*airHit,oz+(z-oz)*airHit,2);
                    return;
                } else {
                    if(this.botShooter && (this.hostile || botContact.bot)) {
                        reportBotMissile(this.botShooter,this.hostile?undefined:botContact.bot);
                    } else if (this.hostile) {
                        queueAirHit();
                    } else if (match.active && botContact.bot) downBot(botContact.bot,true);
                    else hitPracticePlane(seeker.generation);
                }
                this.end();
                return;
            }
        }
        if (contact<=1) {
            const sx=ox+(x-ox)*contact, sz=oz+(z-oz)*contact;
            const sy=canopy ? oy+(y-oy)*contact : groundHeight(sx,sz);
            this.impact(sx,sy,sz,terrainHeight(sx,sz)<=0?1:0);
            return;
        }
        if(this.t>24){this.end();return;}
        q.set(x,y,z);
    }
    step(dt:number):void{
        if(!this.active)return;
        let h=dt;
        if(!this.ignited){
            const drop=Math.min(h,Math.max(0,DROP_TIME-this.t));
            this.t+=drop;h-=drop;
            if(drop>0)this.travel(drop,9.8);
            if(!this.active || this.t+1e-7<DROP_TIME)return;
            this.ignited=true;this.flame.visible=true;this.smoke.enabled=true;this.vapour.enabled=true;
            if (!this.tracking) {
                const along=395*Math.cos(this.launchPitch);
                this.vx=Math.sin(this.launchYaw)*along;this.vz=-Math.cos(this.launchYaw)*along;
                this.vy=395*Math.sin(this.launchPitch);
            }
        }
        this.t+=h;
        if (this.t > AIR_MISSILE_LIFETIME && (this.hostile || this.targetId >= 0)) {
            this.end();
            return;
        }
        if (h <= 0) return;
        if(this.tracking) this.steer(h);
        this.travel(h, this.tracking ? 0 : this.t<1.1 ? 3.2 : 24);
        this.root.rotation.set(Math.atan2(this.vy,Math.hypot(this.vx,this.vz)),
            -Math.atan2(this.vx,-this.vz),0,"YXZ");
    }
    steer(dt:number):void {
        const speed = Math.hypot(this.vx,this.vy,this.vz);
        rocketDirection.set(this.vx,this.vy,this.vz).normalize();
        const q = this.root.position;
        const rack=this.hostile?playerFlares:onlineCombat && this.botTarget?.human?remoteFlares[this.botTarget.seat]:opponentFlares;
        if (this.decoy !== undefined && !this.decoy.glow.visible) this.decoy = undefined;
        if (this.hostile && !crash.active) aimDirection.set(flight.x,flight.y,flight.z);
        else if (this.botTarget && !this.botTarget.down && this.botTarget.life===this.targetId)
            aimDirection.copy(this.botTarget.root.position);
        else if (!match.active && targetExists(this.targetId)) aimDirection.copy(targetPosition);
        else if (this.decoy !== undefined) aimDirection.copy(this.decoy.glow.position);
        else {
            this.tracking = false;
            return;
        }

        if (this.decoy === undefined && this.testedFlare !== rack.serial) {
            targetDirection.copy(aimDirection).sub(q);
            const targetRange = targetDirection.length();
            targetDirection.normalize();
            let best: Flare | undefined;
            let bestScore = 0;
            for (const flare of rack.flares) {
                if (flare.releaseId <= this.testedFlare || !flare.glow.visible || flare.age <= .09 || flare.age >= 1.18 ||
                    aimDirection.distanceTo(flare.glow.position) <= 11) continue;
                flareDirection.copy(flare.glow.position).sub(q);
                const flareRange = flareDirection.length();
                const alignment = flareDirection.normalize().dot(rocketDirection);
                const spread = 1 - Math.min(1,flareDirection.dot(targetDirection));
                if (flareRange >= 255 || alignment <= .94 || spread <= .0009) continue;
                const score = .21 + .22*Math.min(1,spread/.018) +
                    .11*Math.max(0,1-Math.abs(flareRange-135)/120) +
                    .10*Math.max(0,Math.min(1,(targetRange-flareRange)/22));
                if (score > bestScore) {
                    best = flare;
                    bestScore = score;
                }
            }
            // Afterburner raises the aircraft’s heat score in the arcade decoy check.
            if (best !== undefined) {
                this.testedFlare = best.releaseId;
                const boost=this.hostile?flight.boost:onlineCombat?(this.botTarget?.pose?.boost ?? 0):opponent.boost;
                if (divertsToFlare(this.flareRoll,best.releaseId,bestScore,boost)) {
                    this.decoy = best;
                    missileThreat.decoys++;
                }
            }
        }
        if (this.decoy !== undefined) aimDirection.copy(this.decoy.glow.position);
        aimDirection.sub(q).normalize();
        const forward = rocketDirection.dot(aimDirection);
        if (forward < .15) {
            this.tracking = false;
            return;
        }
        turnAxis.crossVectors(rocketDirection,aimDirection);
        if (turnAxis.lengthSq() > .000001) rocketDirection.applyAxisAngle(turnAxis.normalize(),
            Math.min(dt*.87,Math.acos(Math.min(1,forward))));
        rocketDirection.multiplyScalar(Math.min(365, speed+238*dt));
        this.vx=rocketDirection.x;this.vy=rocketDirection.y;this.vz=rocketDirection.z;
    }
    end():void {
        if(onlineCombat && this.id>0) {
            const p=this.root.position;
            emitCombat(combatCue("missile-end",this.id,p.x,p.y,p.z));
        }
        this.clear();
    }
    clear():void {
        this.botTarget=undefined;this.botShooter=undefined;
        this.root.visible=false;this.active=false;this.smoke.enabled=false;this.smoke.clear();
        this.vapour.enabled=false;this.vapour.clear();this.ignited=false;this.flame.visible=false;
    }
}
const rockets:Rocket[]=[];
for(let i=0;i<20;i++)rockets.push(new Rocket());

export function fireMissile(locked: boolean = false):boolean{
    if(!ready || crash.active || fireTimer>0)return false;
    for(let n=0;n<rails.length;n++){
        const i=(railCursor+n)%rails.length,r=rails[i];
        if(r.timer>0)continue;
        for(const shot of rockets){
            if(shot.active)continue;
            launchPoint.set(r.mesh.position.x,r.mesh.position.y,r.mesh.position.z);
            ejectionPoint.set(launchPoint.x,launchPoint.y-1,launchPoint.z);
            jet.localToWorld(launchPoint);
            jet.localToWorld(ejectionPoint);ejectionPoint.sub(launchPoint).normalize();
            shot.hostile = false;
            shot.botTarget=locked && match.active?sightBot:undefined;
            shot.botShooter=undefined;
            shot.targetId=shot.botTarget ? shot.botTarget.life : locked && !match.active ? seeker.generation : -1;
            shot.launch(launchPoint.x,launchPoint.y,launchPoint.z,heading,pitch,ejectionPoint,flight.speed);
            r.timer=4.7;r.mesh.visible=false;railCursor=(i+1)%rails.length;fireTimer=.12;return true;
        }
    }
    return false;
}
export function launchOpponentMissile():void {
    if (match.active) {
        for (const bot of matchAircraft) {
            if (!bot.fire) continue;
            const p=bot.root.position,v=bot.velocity;
            launchHostile(p.x,p.y,p.z,Math.atan2(v.x,-v.z),Math.atan2(v.y,Math.hypot(v.x,v.z)),v.length(),bot);
        }
    } else if (opponent.fire) {
        launchHostile(targetPosition.x,targetPosition.y,targetPosition.z,opponent.yaw,opponent.pitch,opponent.speed);
    }
}
function launchHostile(x:number,y:number,z:number,yaw:number,elevation:number,speed:number,shooter?:MatchBot):void {
    for (const shot of rockets) {
        if (shot.active) continue;
        const target=shooter && shooter.fireTarget!==localSeat?
            matchAircraft.find(bot=>bot.seat===shooter?.fireTarget):undefined;
        if(shooter && shooter.fireTarget!==localSeat && !target)return;
        shot.hostile=!target;shot.targetId=target?.life ?? -1;shot.botTarget=target;shot.botShooter=shooter;
        ejectionPoint.set(0,-1,0);
        shot.launch(x,y-2,z,yaw,elevation,ejectionPoint,speed);
        return;
    }
}
export function updateOpponentWeapons():void {
    missileThreat.incoming = false;
    missileThreat.distance = Infinity;
    for(const missile of remoteMissiles) {
        const pose=missile.pose;
        if(missile.shot.active && pose && pose.detail===localSeat && (pose.roll & 2)!==0) {
            const p=missile.shot.root.position;
            addThreat(p.x,p.y,p.z);
        }
    }
    for (const shot of rockets) {
        if (!shot.active) continue;
        if (shot.hostile && shot.tracking && shot.decoy === undefined) {
            const p=shot.root.position;
            addThreat(p.x,p.y,p.z);
        }
        if (!match.active && !shot.hostile && shot.targetId >= 0 && shot.tracking && shot.decoy === undefined &&
            targetExists(shot.targetId) && shot.t > .58 && shot.root.position.distanceTo(targetPosition)<185 &&
            shot.root.position.distanceTo(targetPosition)>75 &&
            seeker.generation % 2 === 0) {
            opponentFlares.drop(targetPosition.x,targetPosition.y,targetPosition.z,opponent.yaw,opponent.speed);
        }
    }
}

function addThreat(x:number,y:number,z:number):void {
    const range=Math.hypot(x-flight.x,y-flight.y,z-flight.z);
    if(range<missileThreat.distance) {
        missileThreat.incoming=true;missileThreat.distance=range;missileThreat.position.set(x,y,z);
    }
}
export function missileStoreMask():number {
    let mask=0;
    for(let i=0;i<rails.length;i++)if(rails[i].timer<=0)mask|=1<<i;
    return mask;
}
export function missileReloadTime(rail:number):number { return rails[rail].timer; }

export function missileCount():number{
    let count=0;for(const r of rails)if(r.timer<=0)count++;return count;
}
const phantomWreck=makeAirframe(false);
const playerWreck=new Group();
playerWreck.add(phantomWreck);
playerWreck.name = "Falling player wreck";
playerWreck.visible = false;
scene.add(playerWreck);
const wreckSmoke=makeWreckSmoke();
scene.add(wreckSmoke);

const alternatives=new Map<number,FleetModel>();
const wrecks=new Map<number,Group>();
let currentModel:FleetModel | undefined;
let currentWreck=phantomWreck;
function selectAircraft(index:number):void {
    brakes[fleetState.index].root.visible=false;
    brakes[index].root.visible=true;
    fleetState.index=index; fleetState.sweep=0;
    phantom.visible=index===0;
    if(currentModel)currentModel.root.visible=false;
    currentWreck.visible=false;
    currentModel=alternatives.get(index);
    if(index===0)currentWreck=phantomWreck;
    else {
        if(!currentModel){
            currentModel=new FleetModel(index,true);
            alternatives.set(index,currentModel);jet.add(currentModel.root);
            const hull=new FleetModel(index,false);
            wrecks.set(index,hull.root);playerWreck.add(hull.root);
        }
        currentModel.root.visible=true;
        currentWreck=wrecks.get(index)!;
    }
    currentWreck.visible=true;
    const layout=fleetLayout[index];
    for(let i=0;i<burners.length;i++){
        const s=i===0?-1:1,enabled=i===0 || layout.engineX!==0;
        const x=s*layout.engineX;
        burners[i].position.set(x,layout.engineY,layout.engineZ-(index===0?phantomFlameInset:0));
        burners[i].visible=enabled;
        const volume=exhaustFlows.children[i];
        if(volume){
            volume.position.set(x,layout.engineY,layout.engineZ+.08);
            volume.visible=enabled;
        }
    }
    placeWingAttachments();
}

let chosen=0,swapDirection=1,swapTime=1;
export function previewAircraft(index:number):void {
    if (index!==chosen) chooseAircraft(index-chosen);
}
export function chooseAircraft(direction:number):string {
    chosen=(chosen+direction+aircraftNames.length)%aircraftNames.length;
    if(swapTime>=1){swapDirection=Math.sign(direction);swapTime=0;}
    return aircraftNames[chosen];
}
export function settleAircraft():void {
    if(fleetState.index!==chosen)selectAircraft(chosen);
    swapTime=1;
}
function advanceFlyby(dt:number):number {
    if(swapTime>=1)return 0;
    const old=swapTime;
    swapTime=Math.min(1,swapTime+dt/.96);
    if(old<.5 && swapTime>=.5)selectAircraft(chosen);
    const t=swapTime<.5?swapTime*2:(1-swapTime)*2;
    const offset=swapDirection*(swapTime<.5?1:-1)*t*t;
    if(swapTime===1 && fleetState.index!==chosen)swapTime=0;
    return offset;
}
function placeWingAttachments():void {
    const index=fleetState.index,sweep=fleetState.sweep;
    for(let i=0;i<rails.length;i++){
        const outer=i<2,s=i%2===0?-1:1;
        const mount=currentModel?currentModel.mounts[i]:[s*(outer?5.72:3.49),-.73,outer?2.10:.78];
        const q=index===3?sweptPoint(mount[0],mount[2],sweep):mount;
        rails[i].mesh.position.set(q[0],mount[1],q[2]);
    }

}

export function resetAircraftEffects(preserveCombat=false):void {
    recovering=false;railCursor=0;fireTimer=0;
    for(const rail of rails){rail.timer=0;rail.mesh.visible=true;}
    if(!preserveCombat){
        for(const shot of rockets)shot.clear();
        for(const missile of remoteMissiles)missile.shot.clear();
        clearStrikes();
    }
    for(const wake of wakes)wake.clear();
    playerWreck.visible=false;wreckSmoke.enabled=false;
    mist.clear();wreckSmoke.clear();
}
export function updateAircraft(dt:number,x:number,y:number,z:number,yaw:number,elevation:number,bank:number,boost:number,showJet:boolean):void{
    if(crash.active){
        if(!recovering){
            const burstScale=crash.airborne && !crash.collision ? .32 : 1;
            playCrash(burstScale);
            jet.visible=false;ready=false;recovering=true;mist.enabled=false;
            for(const wake of wakes)wake.enabled=false;
        }
        if (crash.airborne) {
            const touchedDown = playerWreck.visible && !crash.falling;
            playerWreck.visible = crash.falling;
            wreckSmoke.enabled = crash.falling;
            playerWreck.position.set(crash.x,crash.y,crash.z);
            wreckSmoke.position.copy(playerWreck.position);
            playerWreck.rotation.set(Math.atan2(crash.vy,Math.hypot(crash.vx,crash.vz)),
                -crash.heading,bank+crash.fallTime*2.3,"YXZ");
            if (touchedDown) {
                if(crash.water)playCrash(1,true);
                else playCrash(1,false);
            }
        }
        updateStrikes(dt);
        stepMissiles(dt);
        return;
    }
    if(recovering)resetAircraftEffects(match.active);
    heading=yaw;pitch=elevation;ready=true;fireTimer=Math.max(0,fireTimer-dt);
    jet.visible=showJet;
    const flyby=advanceFlyby(dt);
    brakes[fleetState.index].pose(flight.airbrake);
    airframeControls.update(flight.flaps, flight.gear, surfaceInput.roll, surfaceInput.pitch, surfaceInput.yaw);
    if(currentModel){
        const sweep=.63*Math.max(0,Math.min(1,(flight.speed-110)/95));
        if(currentModel.index===3 && sweep!==fleetState.sweep){
            fleetState.sweep=sweep;
            placeWingAttachments();
        }
        currentModel.pose(fleetState.sweep,surfaceInput.roll,surfaceInput.pitch,flight.flaps,flight.airbrake);
    }
    const power=.34*Math.min(1,Math.max(0,flight.throttle))+.66*boost;
    const speed=1+10*power;
    const distance=exhaustState.value.x + dt*speed;
    exhaustState.value.set(distance,power);
    const lateral=flyby*(28+32*camera.aspect);
    jet.position.set(x,y,z);
    if(flyby!==0){
        flybySide.set(1,0,0).applyQuaternion(camera.quaternion);
        jet.position.addScaledVector(flybySide,lateral);jet.position.y+=Math.abs(flyby)*6;
    }
    jet.rotation.set(elevation+.12*Math.abs(flyby),-yaw-flyby*.57,-bank-flyby*.85,"YXZ");
    aircraftAudioPosition.set(0,fleetLayout[fleetState.index].engineY,fleetLayout[fleetState.index].engineZ);
    jet.localToWorld(aircraftAudioPosition);
    let i=0;
    for(const plume of burners){
        const jitter=Math.sin(distance*8.6+i*1.8)*.04+Math.sin(distance*13.+i)*.03;
        const radial=.77+.27*boost+jitter;
        plume.scale.set(radial,radial,.33+1.54*boost+jitter);i++;
    }
    const nearLake=y<16 && terrainHeight(x,z)<0;
    skimmer.position.set(x,0,z);skimmer.rotation.y=-yaw;
    for(const wake of wakes)wake.enabled=nearLake;
    mist.enabled=nearLake;
    for(const r of rails){
        if(r.timer>0){
            r.timer=Math.max(0,r.timer-dt);
            r.mesh.visible=r.timer<=0;
        }
    }
    updateStrikes(dt);
    stepMissiles(dt);
}

function playCrash(scale:number,splash=false):void {
    const c=crash,id=projectileId();
    if(splash){
        if(onlineCombat)emitCombat(combatCue("strike",id,c.x,c.y,c.z,c.vx,c.vy,c.vz,0,0,0,1));
        strike(c.x,c.z,true,c.vx,c.vy,c.vz,c.y,Math.max(0,id));
    }else {
        if(onlineCombat)emitCombat(combatCue("crash",id,c.x,c.y,c.z,c.vx,c.vy,c.vz,scale,c.heading,0,Number(c.water)));
        explodeAirframe(c.x,c.y,c.z,c.heading,c.water,c.vx,c.vy,c.vz,scale,Math.max(0,id));
    }
}
class RemoteMissile {
    readonly shot=new Rocket();
    pose:CombatCue | undefined;
    seat=-1;
    id=-1;
    sequence=-1;
    age=0;
    sampleAge=0;
    sample(c:CombatCue):void {
        this.pose=c;this.sampleAge=0;
        const lit=(c.roll & 1)!==0;
        this.shot.flame.visible=lit;this.shot.smoke.enabled=lit;this.shot.vapour.enabled=lit;
        this.shot.root.rotation.set(c.pitch,c.yaw,0,"YXZ");
    }
    start(seat:number,c:CombatCue):void {
        const rocket=this.shot;
        rocket.clear();
        this.id=c.id;this.seat=seat;this.sequence=-1;this.age=0;
        rocket.root.name="Remote fired missile";rocket.root.position.set(c.x,c.y,c.z);
        rocket.root.visible=true;rocket.active=true;
        this.sample(c);
        playWorldSound(clips.launch,c.x,c.y,c.z,.72,95);
    }
    step(dt:number):void {
        const c=this.pose,rocket=this.shot;
        if(!rocket.active || !c)return;
        this.age+=dt;this.sampleAge+=dt;
        if(this.age>25){rocket.clear();return;}
        const t=Math.min(.18,this.sampleAge);
        const p=rocket.root.position,a=1-Math.exp(-26*dt);
        p.set(p.x+(c.x+c.vx*t-p.x)*a,p.y+(c.y+c.vy*t-p.y)*a,p.z+(c.z+c.vz*t-p.z)*a);
    }
}
const remoteMissiles:RemoteMissile[]=[];
export function collectMissileMotion():CombatCue[] {
    return rockets.filter(shot=>shot.active && shot.id>0).map(shot=>shot.snapshot());
}
export function receiveMissileMotion(seat:number,sequence:number,c:CombatCue):void {
    const missile=remoteMissiles.find(m=>m.shot.active && m.seat===seat && m.id===c.id);
    if(!missile || sequence<=missile.sequence)return;
    missile.sequence=sequence;missile.sample(c);
}
export function receiveMissileCue(seat:number,c:CombatCue):void {
    if(c.kind==="missile") {
        let slot=remoteMissiles.find(m=>!m.shot.active);
        if(!slot){
            if(remoteMissiles.length>=140)return;
            slot=new RemoteMissile();remoteMissiles.push(slot);
        }
        slot.start(seat,c);
        return;
    }
    remoteMissiles.find(m=>m.shot.active && m.seat===seat && m.id===c.id)?.shot.clear();
    if(c.kind==="missile-hit") {
        if(c.detail===2)missileAirburst(c.x,c.y,c.z,c.vx,c.vy,c.vz,c.id);
        else strike(c.x,c.z,c.detail===1,c.vx,c.vy,c.vz,c.y,c.id);
    }
}
function stepMissiles(dt:number):void {
    for(const shot of rockets)shot.step(dt);
    for(const missile of remoteMissiles)missile.step(dt);
}
