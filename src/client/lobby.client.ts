import "../../main";
import { players } from "clay/multiplayer";
import { connectLobby, receiveLobby } from "../interface";
import { creatorKey, enterRoom, roomChange, roomSnapshot, flightContact, flightFrame, flightHit, weaponEvents, weaponMotion } from "../shared/room";

import { match, connectMatchContacts, collectFlightPoses, receiveFlightHit, receiveFlightPose, removeDepartedPilots, localSeat } from "../match-flight";

import { drainCombat } from "../combat-sync";
import { receiveGunCue } from "../gun";
import { receiveBombCue, bomb } from "../bomb";
import { receiveMissileCue, receiveMissileMotion, collectMissileMotion, missileStoreMask } from "../aircraft";
import { receiveFlare } from "../flares";
import { strike, explodeAirframe, missileAirburst } from "../impact";

let round=0,sequence=0,sendIn=0;
connectMatchContacts((seat,life,part,botSeat)=>flightContact.fireServer(round,seat,life,part,botSeat));
flightFrame.onClientEvent.connect((id,seq,poses)=>{
    if(match.active && id===round)for(const pose of poses)receiveFlightPose(seq,pose);
});
flightHit.onClientEvent.connect((id,shooter,seat,life,part,lost)=>{
    if(match.active && id===round)receiveFlightHit(shooter,seat,life,part,lost);
});
weaponEvents.onClientEvent.connect((id,seat,cues)=>{
    if(!match.active || id!==match.round || seat===localSeat)return;
    for(const c of cues) {
        if(c.kind==="gun" || c.kind==="gun-hit" || c.kind==="gun-vent")receiveGunCue(seat,c);
        else if(c.kind==="bomb" || c.kind==="bomb-hit")receiveBombCue(seat,c);
        else if(c.kind==="flare")receiveFlare(seat,c);
        else if(c.kind==="missile" || c.kind==="missile-hit" || c.kind==="missile-end")receiveMissileCue(seat,c);
        else if(c.kind==="strike")strike(c.x,c.z,c.detail===1,c.vx,c.vy,c.vz,c.y,c.id);
        else if(c.kind==="crash")explodeAirframe(c.x,c.y,c.z,c.yaw,c.detail===1,c.vx,c.vy,c.vz,c.pitch,c.id);
        else if(c.kind==="airburst")missileAirburst(c.x,c.y,c.z,c.vx,c.vy,c.vz,c.id);
    }
});
weaponMotion.onClientEvent.connect((id,seq,seat,cues)=>{
    if(match.active && id===match.round && seat!==localSeat)
        for(const c of cues)receiveMissileMotion(seat,seq,c);
});
export function lateUpdate(dt:number):void {
    if(!round || !match.active || round!==match.round)return;
    const cues=drainCombat();
    for(let i=0;i<cues.length;i+=64)weaponEvents.fireServer(round,localSeat,cues.slice(i,i+64));
    sendIn-=dt;
    if(sendIn>0)return;
    sendIn=Math.max(0,sendIn+1/20);
    const stores=missileStoreMask() | (bomb.cooldown===0?16:0);
    flightFrame.fireServer(round,++sequence,collectFlightPoses(stores));
    const missiles=collectMissileMotion();
    if(missiles.length)weaponMotion.fireServer(round,sequence,localSeat,missiles);
}
connectLobby((field,step)=>roomChange.fireServer(field,step));
let joined=false;
roomSnapshot.onClientEvent.connect(state=>{
    const id=players.localPlayer.userId;
    if(round!==state.round || !state.inFlight){sequence=0;sendIn=0;}
    round=state.inFlight?state.round:0;
    if(match.active)removeDepartedPilots(state);
    receiveLobby(state,id);
    if (!joined && state.pilots.some(p=>p.id===id)) {joined=true;console.log("Patrol room connected");}
});
enterRoom.fireServer(creatorKey());
