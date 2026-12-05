import type { CombatCue } from "../combat-sync";
import { players } from "clay/multiplayer";
import { PatrolLobby, capacities, roundMinutes } from "../lobby";
import { creatorKey, enterRoom, roomChange, roomSnapshot, flightContact, flightFrame, flightHit, weaponEvents, weaponMotion } from "../shared/room";

import { newAirframeDamage, markDamage, resetDamage } from "../hit-regions";

const room=new PatrolLobby();
const key=creatorKey();
players.characterAutoLoads=false;

enterRoom.onServerEvent.connect((player,presented)=>{
    if (!room.join(player.userId,player.displayName,key.length>=32 && presented===key)) {
        player.kick(room.state.inFlight?"Match in progress. Join when the host returns to the lobby.":"Lobby is full.");
        return;
    }
    roomSnapshot.fireAllClients(room.state);
});
roomChange.onServerEvent.connect((player,field,step)=>{
    if (!room.change(player.userId,field,step)) return;
    if (field==="start") {
        secondsLeft=roundMinutes[room.state.time]*60;
        for (const target of targets) {
            target.life=1;target.down=false;target.sequence=-1;resetDamage(target.damage);
        }
    }
    roomSnapshot.fireAllClients(room.state);
});
players.playerRemoving.connect(player=>{
    const closing=room.state.owner===player.userId;
    room.leave(player.userId);
    if (closing) {
        for (const guest of players.getPlayers()) {
            if (guest.userId!==player.userId) guest.kick("The host closed the lobby.");
        }
    } else roomSnapshot.fireAllClients(room.state);
});

let secondsLeft=0;
const targets=Array.from({length:10},()=>({life:1,down:false,sequence:-1,damage:newAirframeDamage()}));
flightFrame.onServerEvent.connect((sender,round,sequence,poses)=>{
    const state=room.state, pilot=state.pilots.find(p=>p.id===sender.userId);
    if (!state.inFlight || round!==state.round || !pilot || poses.length>1+state.bots || !Number.isInteger(sequence)) return;
    const firstBot=capacities[state.slots];
    const accepted=poses.filter(p=>{
        const bot=sender.userId===state.owner && p.seat>=firstBot && p.seat<firstBot+state.bots;
        if (!Number.isInteger(p.seat) || (p.seat!==pilot.seat && !bot)) return false;
        const target=targets[p.seat];
        if (sequence<=target.sequence || !Number.isInteger(p.life) || p.life<target.life ||
            ![p.x,p.y,p.z,p.pitch,p.yaw,p.roll,p.stamp].every(n=>Number.isFinite(n))) return false;
        if (p.life>target.life) {target.life=p.life;target.down=false;resetDamage(target.damage);}
        target.sequence=sequence;
        if (p.down) target.down=true;
        return true;
    });
    if (accepted.length) flightFrame.fireAllClients(round,sequence,accepted);
});
flightContact.onServerEvent.connect((sender,round,seat,life,part,botSeat)=>{
    const state=room.state, pilot=state.pilots.find(p=>p.id===sender.userId);
    if (!state.inFlight || round!==state.round || !pilot || !Number.isInteger(seat) || !Number.isInteger(part) || part< -2 || part>3) return;
    const firstBot=capacities[state.slots];
    if (!state.pilots.some(p=>p.seat===seat) && !(seat>=firstBot && seat<firstBot+state.bots)) return;
    const botShot=botSeat>=0;
    if (botShot && (sender.userId!==state.owner || !Number.isInteger(botSeat) || botSeat<firstBot || botSeat>=firstBot+state.bots || part!==-1)) return;
    const shooter=botShot?botSeat:pilot.seat;
    if (seat===shooter) return;
    const target=targets[seat];
    if (life!==target.life || target.down) return;
    target.down=part<0 || markDamage(part,target.damage);
    flightHit.fireAllClients(round,shooter,seat,life,part,target.down);
});
export function update(dt:number):void {
    if (!room.state.inFlight || !roundMinutes[room.state.time]) return;
    secondsLeft-=dt;
    if (secondsLeft<=0 && room.change(room.state.owner,"end",1)) roomSnapshot.fireAllClients(room.state);
}

function validCue(c:CombatCue):boolean {
    return Number.isInteger(c.id) && c.id>0 &&
        [c.x,c.y,c.z,c.vx,c.vy,c.vz,c.pitch,c.yaw,c.roll,c.detail].every(n=>Number.isFinite(n));
}
const eventKinds=["gun","gun-hit","gun-vent","bomb","bomb-hit","missile","missile-end","missile-hit","flare","strike","airburst","crash"];
weaponEvents.onServerEvent.connect((sender,round,ignoredSeat,cues)=>{
    const state=room.state, pilot=state.pilots.find(p=>p.id===sender.userId);
    if (!state.inFlight || round!==state.round || !pilot || cues.length>64) return;
    const accepted=cues.filter(c=>eventKinds.includes(c.kind) && validCue(c));
    if (accepted.length) weaponEvents.fireAllClients(round,pilot.seat,accepted);
});
weaponMotion.onServerEvent.connect((sender,round,sequence,ignoredSeat,cues)=>{
    const state=room.state, pilot=state.pilots.find(p=>p.id===sender.userId);
    if (!state.inFlight || round!==state.round || !pilot || cues.length>60 || !Number.isInteger(sequence)) return;
    const accepted=cues.filter(c=>c.kind==="missile" && validCue(c));
    if (accepted.length) weaponMotion.fireAllClients(round,sequence,pilot.seat,accepted);
});
