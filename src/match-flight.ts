import { combatCue, emitCombat, onlineCombat, projectileId, setOnlineCombat } from "./combat-sync";
import { attachBomb } from "./bomb";
import { AirframeControls, buildMissile, makePlume } from "./airframe";
import { Mesh } from "three";
import { Airbrakes } from "./airbrakes";
import { fleetLayout, phantomFlameInset, sweptPoint } from "./fleet-layout";
import { scene } from "clay";
import type { ParticleEmitter } from "clay";
import { makeWreckSmoke } from "./wreck-smoke";
import { Euler, Group, Object3D, Quaternion, Vector3 } from "three";
import { makeAirframe } from "./airframe";
import type { LobbyState, FlightPose } from "./lobby";
import { FleetModel } from "./fleet";
import { queueAirHit, placePatrolStart, freeForAllSpawn, spawnSlot, stationPosition, flight, crash, queueAirCollision, CRASH_SECONDS } from "./flight";
import { chooseFreePatrolStation, nearPatrolStation } from "./spawn-stations";
import { activeMap, groundHeight, terrainHeight } from "./world";
import { capacities, friendlyPilot, lobbyBotStations, lobbyPilotStation, roundMinutes } from "./lobby";
import { aircraftContact } from "./air-contact";
import { markDamage, newAirframeDamage, resetDamage, struckPart, sweepAirframe } from "./aircraft-damage";
import { lockCosine, lockRange, seeker, seekerAlignment, updateSeekerLock, practicePlaneVisible, targetPosition } from "./practice-plane";
import { missileAirburst, strike } from "./impact";
export { capacities, roundMinutes } from "./lobby";

export const rules={mode:0,slots:2,team:0,time:1,bots:2};
export const match={active:false,solo:false,mode:0,minutes:0,round:0,remaining:0,elapsed:0,kills:0,hitPart:"",hitUntil:0,destroyedUntil:0};
export function botLimit():number {return 10-capacities[rules.slots];}
const botCruiseSpeed=88, botPursuitSpeed=112;
const botTurnLimit=.35, botTurnAcceleration=.56;

export class MatchBot {
    readonly root:Group;
    readonly rotation=new Quaternion();
    readonly velocity=new Vector3(0,0,-botCruiseSpeed);
    readonly damage=newAirframeDamage();
    seat=-1;
    station=-1;
    human=false;
    replicated=false;
    departed=false;
    sequence=-1;
    pose:FlightPose | undefined;
    readonly poses:FlightPose[]=[];
    playback=0;
    wreck:Group | undefined;
    wreckSmoke:ParticleEmitter | undefined;
    age=0;
    life=1;
    kills=0;
    down=false;
    respawn=0;
    aimTime=0;
    cooldown=5;
    fire=false;
    lockTarget=-2;
    fireTarget=-2;
    attackTarget=-2;
    attacker=-2;
    retaliation=0;
    heading=0;
    bank=0;
    speed=botCruiseSpeed;
    turnRate=0;
    breakTime=0;
    breakHeading=0;
    readonly stores:Mesh[]=[];
    readonly nozzles:Mesh[]=[];
    phantom:AirframeControls | undefined;
    intactHull:Group | undefined;
    fleet:FleetModel | undefined;
    brakes:Airbrakes | undefined;
    bombMesh:Mesh | undefined;
    cradle:Object3D | undefined;
    type=0;
    constructor(readonly skin:Group,readonly team:number,readonly callsign:string,
                public x:number,public y:number,public z:number) {
        this.root=skin.clone();
        this.root.position.set(x,y,z);
    }
}

const bots:MatchBot[]=[];
export const matchAircraft:readonly MatchBot[]=bots;
export let sightBot:MatchBot | undefined;
const templates=new Map<number,Group>();
const wreckTemplates=new Map<number,Group>();
export let localSeat=-1;
let localLife=1, owner=false;
export let enemyLock:MatchBot | undefined;
const missileMesh=buildMissile(), nozzleMesh=makePlume();
let contact:((seat:number,life:number,part:number,botSeat:number)=>void) | undefined;
export function connectMatchContacts(send:(seat:number,life:number,part:number,botSeat:number)=>void):void {contact=send;}
let requestSpawn:((seat:number,life:number)=>void) | undefined;
const spawnRequests=Array.from({length:10},()=>({life:0,station:-1,next:0}));
export function connectMatchSpawns(send:(seat:number,life:number)=>void):void {requestSpawn=send;}
export function receiveSpawnStation(seat:number,life:number,station:number):void {
    if(!Number.isInteger(seat) || seat<0 || seat>=spawnRequests.length || !Number.isInteger(station) || station<0 || station>=10)return;
    const request=spawnRequests[seat];
    if(request.life===life)request.station=station;
}
function roomRespawnStation(seat:number,life:number):number {
    const request=spawnRequests[seat];
    if(request.life!==life){request.life=life;request.station=-1;request.next=0;}
    if(request.station<0 && match.elapsed>=request.next){
        request.next=match.elapsed+.25;
        if(requestSpawn)requestSpawn(seat,life);
    }
    return request.station;
}
function nearbyAircraft(x:number,z:number,ignore?:MatchBot):boolean {
    return bots.some(bot=>bot!==ignore && !bot.departed && bot.root.visible &&
        nearPatrolStation(x,z,bot.root.position.x,bot.root.position.z));
}
export function playerRespawnStation():number {
    if(match.active && localSeat>=0)return roomRespawnStation(localSeat,localLife+1);
    const scattered=match.active && !match.solo && match.mode===1;
    return chooseFreePatrolStation(activeMap,scattered,spawnSlot,(x,z)=>nearbyAircraft(x,z) ||
        (!match.active && practicePlaneVisible() && nearPatrolStation(x,z,targetPosition.x,targetPosition.z)));
}
function addAircraft(type:number,team:number,name:string,seat:number,human:boolean,station:number):MatchBot {
    const p=stationPosition(station,match.mode===1);
    let template=templates.get(type);
    if(!template){template=type===0?makeAirframe(true):new FleetModel(type,true).root;templates.set(type,template);}
    const craft=new MatchBot(template,team,name,p.x,p.y,p.z);
    craft.type=type;
    craft.heading=p.heading;
    craft.velocity.set(botCruiseSpeed*Math.sin(p.heading),0,-botCruiseSpeed*Math.cos(p.heading));
    craft.root.rotation.set(0,-p.heading,0,"YXZ");
    {
        craft.root.clear();
        let hull=wreckTemplates.get(type);
        if(!hull){
            hull=type===0?makeAirframe(false):new FleetModel(type,false).root;
            wreckTemplates.set(type,hull);
        }
        craft.wreck=hull.clone();craft.wreck.name="Remote falling wreck";craft.wreck.visible=false;
        craft.root.add(craft.wreck);
        craft.wreckSmoke=makeWreckSmoke();
        scene.add(craft.wreckSmoke);
        const phantom=type===0?new AirframeControls():undefined;
        const fleet=type!==0?new FleetModel(type,true):undefined;
        if(phantom) {
            const hull=makeAirframe(true,phantom);
            hull.add(phantom.root);craft.intactHull=hull;craft.root.add(hull);craft.root.add(phantom.gear);
        }
        if(fleet){craft.intactHull=fleet.root;craft.root.add(fleet.root);}
        craft.phantom=phantom;craft.fleet=fleet;
        craft.brakes=new Airbrakes(type);craft.root.add(craft.brakes.root);
        const stores=attachBomb(craft.root,false);
        craft.bombMesh=stores.bomb;craft.cradle=stores.cradle;
        for(let i=0;i<4;i++) {
            const side=i%2===0?-1:1;
            const mount=fleet?fleet.mounts[i]:[side*(i<2?5.72:3.49),-.73,i<2?2.10:.78];
            const rail=new Mesh(missileMesh.geometry,missileMesh.material);
            rail.position.set(mount[0],mount[1],mount[2]);
            craft.root.add(rail);craft.stores.push(rail);
        }
        const layout=fleetLayout[type];
        for(const side of layout.engineX===0?[0]:[-1,1]) {
            const nozzle=new Mesh(nozzleMesh.geometry,nozzleMesh.material);
            nozzle.position.set(layout.engineX*side,layout.engineY,layout.engineZ-(type===0?phantomFlameInset:0));
            craft.root.add(nozzle);craft.nozzles.push(nozzle);
        }
    }
    craft.seat=seat;craft.station=station;craft.human=human;craft.replicated=localSeat>=0 && (human || !owner);
    craft.root.name=human?"Patrol pilot "+seat:"Patrol bot "+(bots.length+1);
    scene.add(craft.root);bots.push(craft);
    return craft;
}
export function startLocalMatch(room?:LobbyState,id=-1,soloCount=0):void {
    const me=room?.pilots.find(p=>p.id===id);
    localSeat=me?me.seat:-1;localLife=1;owner=room?.owner===id;
    for(const request of spawnRequests){request.life=0;request.station=-1;request.next=0;}
    setOnlineCombat(!!room);
    match.solo=soloCount>0;
    match.mode=match.solo?1:room?.mode ?? rules.mode;
    match.minutes=match.solo?0:roundMinutes[room?.time ?? rules.time];
    if(room && me){
        const station=lobbyPilotStation(room,me), scattered=match.mode===1;
        if(station>=0 && (spawnSlot!==station || freeForAllSpawn!==scattered))placePatrolStart(station,scattered);
    }
    match.active=true;match.round=room?.round ?? 0;match.elapsed=0;match.kills=0;match.hitUntil=0;match.destroyedUntil=0;
    match.remaining=match.minutes*60;
    const hostTeam=room?.pilots.find(p=>p.id===room.owner)?.team ?? rules.team;
    const botStations=room?lobbyBotStations(room):[];
    for(let i=0;i<(match.solo?soloCount:room?.bots ?? rules.bots);i++){
        const seat=(match.solo?1:capacities[room?.slots ?? rules.slots])+i;
        const team=match.mode===2?hostTeam:(hostTeam+i+1)%2;
        const type=match.mode===1?1+i%3:team===0?3:1;
        const scattered=match.mode===1;
        const playerStation=freeForAllSpawn===scattered?spawnSlot:-1;
        const station=room?botStations[i]:chooseFreePatrolStation(activeMap,scattered,playerStation,(x,z)=>
            nearPatrolStation(x,z,flight.x,flight.z) || nearbyAircraft(x,z));
        if(station>=0)addAircraft(type,team,"Bot "+(i+1),seat,false,station);
    }
    if(room)for(const p of room.pilots) {
        if(p.id!==id)addAircraft(p.aircraft,p.team,p.callsign,p.seat,true,lobbyPilotStation(room,p));
    }
}
export function removeDepartedPilots(room:LobbyState):void {
    for(const bot of bots)if(bot.human && !room.pilots.some(p=>p.seat===bot.seat)) {
        bot.departed=true;bot.root.visible=false;
        if(bot.wreckSmoke)bot.wreckSmoke.enabled=false;
    }
}
export function playerRespawned():void {localLife++;}
export function collectFlightPoses(stores:number):FlightPose[] {
    const poses:FlightPose[]=[{seat:localSeat,life:localLife,down:crash.active,visible:!crash.active || crash.falling,stamp:match.elapsed,
        x:flight.x,y:flight.y,z:flight.z,pitch:crash.falling?Math.atan2(crash.vy,Math.hypot(crash.vx,crash.vz)):flight.pitch,
        yaw:crash.falling?-crash.heading:-flight.heading,roll:crash.falling?flight.bank+crash.fallTime*2.3:-flight.bank,
        lock:!crash.active && seeker.locked && sightBot?sightBot.seat:-1,boost:flight.boost,speed:flight.speed,stores,
        flaps:flight.flaps,brake:flight.airbrake}];
    if(owner)for(const bot of bots)if(!bot.human) {
        const p=bot.root.position,r=bot.root.rotation;
        poses.push({seat:bot.seat,life:bot.life,down:bot.down,visible:bot.root.visible,stamp:match.elapsed,
            x:p.x,y:p.y,z:p.z,pitch:r.x,yaw:r.y,roll:r.z,lock:bot.lockTarget,boost:0,speed:bot.velocity.length(),stores:31,flaps:0,brake:0});
    }
    return poses;
}
export function receiveFlightPose(sequence:number,p:FlightPose):void {
    const bot=bots.find(b=>b.seat===p.seat);
    if(!bot || !bot.replicated || bot.departed || sequence<=bot.sequence) return;
    const previous=bot.pose;
    if(previous && p.stamp<=previous.stamp)return;
    const newLife=bot.life!==p.life;
    if(previous && p.stamp-previous.stamp>.6) {
        bot.poses.length=0;
        bot.playback=p.stamp-.1;
    }
    if(!previous || newLife) {
        if(newLife)resetDamage(bot.damage);
        bot.poses.length=0;
        bot.playback=p.stamp-.1;
        bot.root.position.set(p.x,p.y,p.z);
        bot.root.rotation.set(p.pitch,p.yaw,p.roll,"YXZ");
        bot.velocity.set(0,0,0);
    }
    bot.poses.push(p);
    if(bot.poses.length>16)bot.poses.shift();
    bot.sequence=sequence;bot.pose=p;bot.life=p.life;
    bot.down=p.down || (!newLife && bot.down);
    bot.root.visible=p.visible;
    bot.lockTarget=p.lock;
    for(let i=0;i<bot.stores.length;i++)bot.stores[i].visible=!bot.down && (p.stores & (1<<i))!==0;
    if(bot.bombMesh && bot.cradle)bot.bombMesh.visible=bot.cradle.visible=!bot.down && (p.stores & 16)!==0;
    for(const nozzle of bot.nozzles) {
        nozzle.visible=!bot.down;
        nozzle.scale.set(.77+.27*p.boost,.77+.27*p.boost,.33+1.54*p.boost);
    }
    bot.phantom?.update(p.flaps,0,0,0,0);
    bot.brakes?.pose(p.brake);
    if(bot.fleet){
        const sweep=bot.type===3?.63*Math.max(0,Math.min(1,(p.speed-110)/95)):0;
        bot.fleet.pose(sweep,0,0,p.flaps,p.brake);
        if(bot.type===3)for(let i=0;i<bot.stores.length;i++){
            const mount=bot.fleet.mounts[i], point=sweptPoint(mount[0],mount[2],sweep);
            bot.stores[i].position.set(point[0],mount[1],point[2]);
        }
    }
}
const poseAngles=new Euler(0,0,0,"YXZ"), poseRotation=new Quaternion(), nextRotation=new Quaternion();
function advanceRemotePose(bot:MatchBot,dt:number):void {
    const latest=bot.pose;
    if(!latest)return;
    const poses=bot.poses;
    // Render a little behind the last sample. Correct the playback rate gently
    // when packets arrive unevenly, and coast briefly through a missing packet.
    const depth=latest.stamp-bot.playback;
    const rate=Math.max(.8,Math.min(1.2,1+(depth-.1)*3));
    bot.playback=Math.min(latest.stamp+.10,bot.playback+dt*rate);
    while(poses.length>2 && poses[1].stamp<=bot.playback)poses.shift();
    const a=poses[0], b=poses.length>1?poses[1]:a;
    const span=b.stamp-a.stamp;
    const blend=span>0?Math.max(0,(bot.playback-a.stamp)/span):0;
    const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z;
    const p=bot.root.position;
    const correctionX=a.x+dx*blend-p.x, correctionY=a.y+dy*blend-p.y, correctionZ=a.z+dz*blend-p.z;
    const gap=Math.hypot(correctionX,correctionY,correctionZ);
    const speed=span>0?Math.hypot(dx,dy,dz)/span:latest.speed;
    const step=Math.min(1,(Math.max(latest.speed,speed)+45)*dt/Math.max(.001,gap));
    p.set(p.x+correctionX*step,p.y+correctionY*step,p.z+correctionZ*step);
    poseRotation.setFromEuler(poseAngles.set(a.pitch,a.yaw,a.roll,"YXZ"));
    nextRotation.setFromEuler(poseAngles.set(b.pitch,b.yaw,b.roll,"YXZ"));
    poseRotation.slerp(nextRotation,Math.min(1,blend));
    const facing=bot.rotation.copy(bot.root.quaternion);
    const radians=2*Math.acos(Math.min(1,Math.abs(facing.dot(poseRotation))));
    const angularStep=(bot.human || bot.down?8:2.4)*dt;
    bot.root.quaternion.copy(facing.slerp(poseRotation,Math.min(1,angularStep/Math.max(.001,radians))));
    if(span>0) {
        const v=bot.velocity,k=1-Math.exp(-10*dt);
        v.set(v.x+(dx/span-v.x)*k,v.y+(dy/span-v.y)*k,v.z+(dz/span-v.z)*k);
    }
}

function updateMatchWreck(bot:MatchBot):void {
    const wreck=bot.wreck, smoke=bot.wreckSmoke;
    if(!wreck || !smoke)return;
    for(const child of bot.root.children) {
        if(child!==wreck && bot.down)child.visible=false;
    }
    if(!bot.down) {
        if(bot.intactHull)bot.intactHull.visible=true;
        if(bot.phantom)bot.phantom.gear.visible=true;
        if(bot.brakes)bot.brakes.root.visible=true;
        if(!bot.replicated) {
            for(const rail of bot.stores)rail.visible=true;
            for(const nozzle of bot.nozzles)nozzle.visible=true;
            if(bot.bombMesh && bot.cradle)bot.bombMesh.visible=bot.cradle.visible=true;
        }
    }
    wreck.visible=bot.down && bot.root.visible;
    smoke.enabled=wreck.visible;
    if(wreck.visible)smoke.position.copy(bot.root.position);
}
export function receiveFlightHit(shooter:number,seat:number,life:number,part:number,lost:boolean):void {
    if(seat===localSeat) {
        if(life===localLife && lost) {
            queueAirHit();
            const attacker=bots.find(b=>b.seat===shooter);
            if(part!==-2 && attacker && !friendlyPilot(match.mode,rules.team,attacker.team))attacker.kills++;
        }
        return;
    }
    const bot=bots.find(b=>b.seat===seat);
    if(!bot || bot.life!==life) return;
    if(part>=0) {
        bot.attacker=shooter;bot.retaliation=12;
        markDamage(part,bot.damage);
        if(shooter===localSeat){match.hitPart=bot.damage.lastPart;match.hitUntil=match.elapsed+.85;}
    }
    if(lost) {
        const scored=shooter===localSeat && part!==-2;
        if(!bot.down) disableAircraft(bot,false);
        if(scored)creditKill(bot);
        else if(part!==-2) {
            const attacker=bots.find(b=>b.seat===shooter);
            if(attacker && !friendlyPilot(match.mode,attacker.team,bot.team))attacker.kills++;
        }
    }
}

export function endLocalMatch():void {
    for(const bot of bots){
        scene.remove(bot.root);
        if(bot.wreckSmoke)scene.remove(bot.wreckSmoke);
    }
    bots.length=0;sightBot=undefined;enemyLock=undefined;setOnlineCombat(false);match.active=false;localSeat=-1;owner=false;
}
export function downBot(bot:MatchBot,playerWeapon:boolean):void {
    if (bot.down) return;
    if(localSeat>=0 && contact){contact(bot.seat,bot.life,playerWeapon?-1:-2,-1);return;}
    disableAircraft(bot,playerWeapon);
}
function creditKill(bot:MatchBot):void {
    match.destroyedUntil=match.elapsed+2.5;
    if (!friendlyPilot(match.mode,rules.team,bot.team)) match.kills++;
}
function disableAircraft(bot:MatchBot,playerWeapon:boolean):void {
    bot.down=true;bot.fire=false;
    if (bot===sightBot) {
        sightBot=undefined;
        updateSeekerLock(0,lockRange,0,true);
    }
    if (playerWeapon) creditKill(bot);
    const p=bot.root.position,v=bot.velocity;
    if(!onlineCombat)missileAirburst(p.x,p.y,p.z,v.x,v.y,v.z);
    else if(!bot.replicated) {
        const id=projectileId();
        emitCombat(combatCue("airburst",id,p.x,p.y,p.z,v.x,v.y,v.z));
        missileAirburst(p.x,p.y,p.z,v.x,v.y,v.z,id);
    }
}
export function shootBot(bot:MatchBot,part:number):void {
    if (!bot.down) {
        if(localSeat>=0 && contact){contact(bot.seat,bot.life,part,-1);return;}
        bot.attacker=localSeat;bot.retaliation=12;
        const lost=markDamage(part,bot.damage);
        match.hitPart=bot.damage.lastPart;match.hitUntil=match.elapsed+.85;
        if (lost) downBot(bot,true);
    }
}

// All contacts are measured along the same relative movement as the projectile.
// Keep the nearest fraction so scenery and aircraft in front can stop the shot.
export const botContact={bot:undefined as MatchBot | undefined,fraction:2,part:-1};
export function sweepBots(x:number,y:number,z:number,dx:number,dy:number,dz:number,dt:number,gunRound:boolean,ignore?:MatchBot):void {
    botContact.bot=undefined;botContact.fraction=2;botContact.part=-1;
    for (const bot of bots) {
        if (!bot.root.visible || bot===ignore || bot.down) continue;
        const p=bot.root.position,v=bot.velocity;
        const rx=x-p.x+v.x*dt,ry=y-p.y+v.y*dt,rz=z-p.z+v.z*dt;
        const mx=dx-v.x*dt,my=dy-v.y*dt,mz=dz-v.z*dt;
        let fraction=2,part=-1;
        if (gunRound) {
            sweepAirframe(rx,ry,rz,mx,my,mz,bot.rotation,bot.skin,false,0);
            fraction=struckPart.fraction;part=struckPart.index;
        } else fraction=aircraftContact(rx,ry,rz,mx,my,mz,7);
        if (fraction<botContact.fraction) {
            botContact.bot=bot;botContact.fraction=fraction;botContact.part=part;
        }
    }
}

function advanceDowned(bot:MatchBot,dt:number):void {
    const p=bot.root.position,v=bot.velocity;
    if (bot.root.visible) {
        p.x+=v.x*dt;p.z+=v.z*dt;p.y+=(v.y-14*dt)*dt;v.y-=28*dt;
        bot.root.rotation.z+=2*dt;bot.root.rotation.x-=.28*dt;
        if (p.y<=groundHeight(p.x,p.z)) {
            const wet=terrainHeight(p.x,p.z)<=0;
            const id=projectileId();
            if(onlineCombat)emitCombat(combatCue("strike",id,p.x,p.y,p.z,v.x,v.y,v.z,0,0,0,Number(wet)));
            strike(p.x,p.z,wet,v.x,v.y,v.z,p.y,Math.max(0,id));
            bot.root.visible=false;bot.respawn=CRASH_SECONDS;
        }
    } else {
        bot.respawn-=dt;
        if(bot.respawn>0)return;
        const station=localSeat>=0?roomRespawnStation(bot.seat,bot.life+1):
            chooseFreePatrolStation(activeMap,match.mode===1,bot.station,(x,z)=>nearbyAircraft(x,z,bot) ||
                ((!crash.active || crash.falling) && nearPatrolStation(x,z,flight.x,flight.z)));
        if(station<0)return;
        const start=stationPosition(station,match.mode===1);
        bot.life++;bot.age=0;bot.down=false;bot.aimTime=0;bot.cooldown=4;
        bot.station=station;bot.heading=start.heading;
        bot.x=start.x;bot.y=start.y;bot.z=start.z;
        bot.speed=botCruiseSpeed;bot.bank=0;bot.turnRate=0;bot.breakTime=0;bot.lockTarget=-2;bot.attackTarget=-2;bot.retaliation=0;
        resetDamage(bot.damage);
        p.set(start.x,start.y,start.z);v.set(botCruiseSpeed*Math.sin(bot.heading),0,-botCruiseSpeed*Math.cos(bot.heading));bot.root.rotation.set(0,-bot.heading,0,"YXZ");bot.root.visible=true;
    }
}

export function advanceLocalMatch(dt:number,playerX:number,playerY:number,playerZ:number,continuous:boolean):void {
    match.elapsed+=dt;
    if(match.minutes>0)match.remaining=Math.max(0,match.remaining-dt);
    const pdx=flight.x-playerX,pdy=flight.y-playerY,pdz=flight.z-playerZ;
    enemyLock=undefined;
    let first=2,collision:MatchBot | undefined;
    let candidate:MatchBot | undefined,best=-Infinity,range=lockRange,alignment=0;
    for(let i=0;i<bots.length;i++){
        const bot=bots[i],p=bot.root.position,v=bot.velocity;
        bot.fire=false;
        const ox=p.x,oy=p.y,oz=p.z,wasVisible=bot.root.visible;
        if(bot.departed)continue;
        if(bot.replicated) {
            const pose=bot.pose;
            if(!pose)continue;
            advanceRemotePose(bot,dt);
        }
        else if (bot.down) advanceDowned(bot,dt);
        else advanceBot(bot,dt);
        bot.rotation.copy(bot.root.quaternion);
        updateMatchWreck(bot);
        if (!bot.root.visible || crash.active) continue;
        if(!bot.down && bot.lockTarget===localSeat &&
            (!enemyLock || p.distanceToSquared(ownPosition.set(flight.x,flight.y,flight.z))<enemyLock.root.position.distanceToSquared(ownPosition)))
            enemyLock=bot;
        if (continuous && wasVisible && !bot.down) {
            const hit=aircraftContact(ox-playerX,oy-playerY,oz-playerZ,p.x-ox-pdx,p.y-oy-pdy,p.z-oz-pdz,11);
            if (hit<first) {first=hit;collision=bot;}
        }
        if (bot.down || friendlyPilot(match.mode,rules.team,bot.team)) continue;
        const dx=p.x-flight.x,dy=p.y-flight.y,dz=p.z-flight.z;
        const dist=Math.hypot(dx,dy,dz);
        const dot=seekerAlignment(dx,dy,dz,dist);
        if (dist<=1000 && dot>.35) {
            const inCone=dist<lockRange && dot>lockCosine;
            const priority=dot+(inCone?2:0)+(inCone && bot===sightBot && seeker.enabled?1:0);
            if (priority>best) {best=priority;candidate=bot;range=dist;alignment=dot;}
        }
    }
    const changed=sightBot!==candidate;
    sightBot=candidate;
    updateSeekerLock(dt,range,alignment,changed);
    if (collision) {
        downBot(collision,false);
        queueAirCollision(playerX+pdx*first,playerY+pdy*first,playerZ+pdz*first);
    }
}

const ownPosition=new Vector3();
const noTarget=-2;
function advanceBot(bot:MatchBot,dt:number):void {
    bot.age+=dt;
    bot.cooldown=Math.max(0,bot.cooldown-dt);
    bot.retaliation=Math.max(0,bot.retaliation-dt);
    bot.breakTime=Math.max(0,bot.breakTime-dt);
    const p=bot.root.position,v=bot.velocity;
    let target=noTarget, nearest=Infinity, closePass=false;
    let dx=0,dy=0,dz=0;
    function consider(seat:number,team:number,x:number,y:number,z:number):void {
        if(friendlyPilot(match.mode,team,bot.team))return;
        const xOffset=x-p.x,yOffset=y-p.y,zOffset=z-p.z;
        const distance=Math.hypot(xOffset,yOffset,zOffset);
        const priority=seat===bot.attacker && bot.retaliation>0 && distance<1600?distance*.35:
            seat===bot.attackTarget?distance*.76:distance;
        // Keep flying through a merge before turning back to reacquire.
        const forward=xOffset*Math.sin(bot.heading)-zOffset*Math.cos(bot.heading);
        if(distance<125 && forward>-35){closePass=true;return;}
        if(distance<65 || priority>=nearest)return;
        target=seat;nearest=priority;dx=xOffset;dy=yOffset;dz=zOffset;
    }
    // Let each aircraft clear its starting lane before it turns into combat.
    if(bot.age>2.5){
        if(!crash.active)consider(localSeat,rules.team,flight.x,flight.y,flight.z);
        for(const other of bots)if(other!==bot && !other.down && !other.departed && other.root.visible && (!other.replicated || other.pose)){
            const q=other.root.position;
            consider(other.seat,other.team,q.x,q.y,q.z);
        }
    }
    if(closePass && bot.breakTime===0){
        bot.breakTime=1.5;
        bot.breakHeading=bot.heading+bot.turnRate*.55;
    }
    if(bot.breakTime>0)target=noTarget;
    if(target!==bot.attackTarget)bot.aimTime=0;
    bot.attackTarget=target;
    const speed=target===noTarget?botCruiseSpeed:botPursuitSpeed;
    bot.speed+=(speed-bot.speed)*Math.min(1,dt*1.9);
    let turn=0, aimY=bot.y;
    const aheadX=p.x+450*Math.sin(bot.heading),aheadZ=p.z-450*Math.cos(bot.heading);
    if(activeMap===0 && (Math.abs(aheadX)>2830 || Math.abs(aheadZ)>2870)){
        const home=Math.atan2(-p.x,p.z);
        turn=Math.atan2(Math.sin(home-bot.heading),Math.cos(home-bot.heading));
    }else if(bot.breakTime>0){
        turn=bot.breakHeading-bot.heading;
        aimY=p.y;
    }else if(target!==noTarget){
        const course=Math.atan2(dx,-dz);
        turn=Math.atan2(Math.sin(course-bot.heading),Math.cos(course-bot.heading));
        aimY=p.y+dy;
    }else if(bot.age>2.5){
        turn=bot.x>0?-.16:.16;
    }
    const desiredTurn=Math.max(-botTurnLimit,Math.min(botTurnLimit,turn));
    const turnStep=botTurnAcceleration*dt;
    bot.turnRate+=Math.max(-turnStep,Math.min(turnStep,desiredTurn-bot.turnRate));
    bot.heading+=bot.turnRate*dt;
    bot.bank+=(bot.turnRate*1.6-bot.bank)*Math.min(1,dt*3);
    const vx=bot.speed*Math.sin(bot.heading),vz=-bot.speed*Math.cos(bot.heading);
    const px=p.x+vx*dt,pz=p.z+vz*dt;
    const ground=groundHeight(px,pz);
    let floor=ground+110;
    for(let look=1;look<=5;look++)
        floor=Math.max(floor,groundHeight(px+vx*look,pz+vz*look)+135);
    const climb=Math.max(-40,Math.min(42,(Math.max(aimY,floor)-p.y)*.9));
    const climbStep=24*dt;
    const vy=v.y+Math.max(-climbStep,Math.min(climbStep,climb-v.y));
    p.set(px,p.y+vy*dt,pz);
    v.set(vx,vy,vz);
    if(p.y<=ground){disableAircraft(bot,false);return;}
    bot.root.rotation.set(Math.atan2(vy,bot.speed),-bot.heading,-bot.bank,"YXZ");
    const range=Math.hypot(dx,dy,dz);
    const aligned=target!==noTarget && range>135 && range<790 &&
        dx*vx+dy*vy+dz*vz>.935*range*v.length();
    bot.aimTime=aligned && bot.cooldown===0?bot.aimTime+dt:0;
    bot.lockTarget=bot.aimTime>.18?target:noTarget;
    if(bot.aimTime>=.65){
        bot.fire=true;bot.fireTarget=target;bot.aimTime=0;bot.cooldown=7.5;
    }
}
export function reportBotMissile(shooter:MatchBot,target?:MatchBot):void {
    if(localSeat>=0 && contact){
        contact(target?target.seat:localSeat,target?target.life:localLife,-1,shooter.seat);
    }else if(target){
        if(target.down)return;
        if(!friendlyPilot(match.mode,shooter.team,target.team))shooter.kills++;
        disableAircraft(target,false);
    }else if(queueAirHit())shooter.kills++;
}
