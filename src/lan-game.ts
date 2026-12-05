import { connectLobby, receiveLobby, leaveLanLobby } from "./interface";
import { configureLan, sendLan, updateLan } from "./lan-session";
import { lanMessage } from "./lan-message";
import { match, connectMatchContacts, connectMatchSpawns, collectFlightPoses, receiveFlightHit, receiveFlightPose, receiveSpawnStation, removeDepartedPilots, localSeat } from "./match-flight";

import { drainCombat } from "./combat-sync";
import { receiveGunCue } from "./gun";
import { receiveBombCue, bomb } from "./bomb";
import { receiveMissileCue, receiveMissileMotion, collectMissileMotion, missileStoreMask } from "./aircraft";
import { receiveFlare } from "./flares";
import { strike, explodeAirframe, missileAirburst } from "./impact";

let round=0,sequence=0,sendIn=0;
configureLan((id,m)=>{
    if(m.kind==="snapshot" && m.state?.pilots.some(p=>p.id===id)){
        const state=m.state;
        if(round!==state.round || !state.inFlight){sequence=0;sendIn=0;}
        round=state.inFlight?state.round:0;
        if(match.active)removeDepartedPilots(state);
        connectLobby((field,step)=>{
            const change=lanMessage("change");
            change.text=field;change.part=step;sendLan(change);
        });
        receiveLobby(state,id);
        return;
    }
    if(m.kind==="refused" && m.id===id){leaveLanLobby(m.text);return;}
    if(!match.active || m.round!==match.round)return;
    if(m.kind==="pose") {
        for(const pose of m.poses)receiveFlightPose(m.sequence,pose);
    } else if(m.kind==="spawn-granted") {
        receiveSpawnStation(m.seat,m.life,m.part);
    } else if(m.kind==="hit") {
        receiveFlightHit(m.shooter,m.seat,m.life,m.part,m.lost);
    } else if(m.seat!==localSeat && m.kind==="motion") {
        for(const cue of m.cues)receiveMissileMotion(m.seat,m.sequence,cue);
    } else if(m.seat!==localSeat && m.kind==="weapons") {
    for(const c of m.cues) {
        if(c.kind==="gun" || c.kind==="gun-hit" || c.kind==="gun-vent")receiveGunCue(m.seat,c);
        else if(c.kind==="bomb" || c.kind==="bomb-hit")receiveBombCue(m.seat,c);
        else if(c.kind==="flare")receiveFlare(m.seat,c);
        else if(c.kind==="missile" || c.kind==="missile-hit" || c.kind==="missile-end")receiveMissileCue(m.seat,c);
        else if(c.kind==="strike")strike(c.x,c.z,c.detail===1,c.vx,c.vy,c.vz,c.y,c.id);
        else if(c.kind==="crash")explodeAirframe(c.x,c.y,c.z,c.yaw,c.detail===1,c.vx,c.vy,c.vz,c.pitch,c.id);
        else if(c.kind==="airburst")missileAirburst(c.x,c.y,c.z,c.vx,c.vy,c.vz,c.id);
    }
    }
},message=>{round=0;leaveLanLobby(message);});
export function stepLanGame(dt:number):void {
    if(round && match.active && round===match.round) {
        const cues=drainCombat();
        for(let i=0;i<cues.length;i+=64){
            const event=lanMessage("weapons");
            event.round=round;event.cues=cues.slice(i,i+64);sendLan(event);
        }
        sendIn-=dt;
        if(sendIn<=0){
            sendIn=Math.max(0,sendIn+1/20);
            const pose=lanMessage("pose");
            pose.round=round;pose.sequence=++sequence;
            pose.poses=collectFlightPoses(missileStoreMask() | (bomb.cooldown===0?16:0));
            sendLan(pose);
            const missiles=collectMissileMotion();
            if(missiles.length) {
                const motion=lanMessage("motion");
                motion.round=round;motion.sequence=sequence;motion.cues=missiles;sendLan(motion);
            }
        }
    }
    updateLan(dt);
}
export function bindLanContacts():void {
    connectMatchContacts((seat,life,part,botSeat)=>{
        const contact=lanMessage("contact");
        contact.round=round;contact.seat=seat;contact.life=life;contact.part=part;contact.shooter=botSeat;
        sendLan(contact);
    });
    connectMatchSpawns((seat,life)=>{
        const request=lanMessage("spawn-request");
        request.round=round;request.seat=seat;request.life=life;
        sendLan(request);
    });
}
