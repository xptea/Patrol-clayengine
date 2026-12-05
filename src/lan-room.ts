import { PatrolLobby, capacities, lobbyBotStations, lobbyPilotStation, roundMinutes } from "./lobby";
import { markDamage, newAirframeDamage, resetDamage } from "./hit-regions";
import type { CombatCue } from "./combat-sync";
import type { LanMessage } from "./lan-message";
import { lanMessage } from "./lan-message";
import { chooseFreePatrolStation, nearPatrolStation, stationCoordinates } from "./spawn-stations";

function validCue(c:CombatCue):boolean {
    return Number.isInteger(c.id) && c.id>0 &&
        [c.x,c.y,c.z,c.vx,c.vy,c.vz,c.pitch,c.yaw,c.roll,c.detail].every(n=>Number.isFinite(n));
}
const eventKinds=["gun","gun-hit","gun-vent","bomb","bomb-hit","missile","missile-end","missile-hit","flare","strike","airburst","crash"];

export class LanRoom {
    private readonly room=new PatrolLobby();
    private readonly targets=Array.from({length:10},()=>({
        life:1,down:false,sequence:-1,damage:newAirframeDamage(),station:-1,reserved:-1,x:0,z:0,visible:false
    }));
    private secondsLeft=0;

    constructor(private readonly broadcast:(message:LanMessage)=>void) {}

    private snapshot():void {
        const message=lanMessage("snapshot");
        message.state=this.room.state;
        this.broadcast(message);
    }
    remove(id:number):void {
        const pilot=this.room.state.pilots.find(p=>p.id===id);
        if(pilot && pilot.seat>=0){
            const target=this.targets[pilot.seat];
            target.visible=false;target.reserved=-1;
        }
        this.room.leave(id);
        this.snapshot();
    }
    update(dt:number):void {
        const state=this.room.state;
        if(!state.inFlight || !roundMinutes[state.time])return;
        this.secondsLeft-=dt;
        if(this.secondsLeft<=0 && this.room.change(state.owner,"end",1))this.snapshot();
    }
    accept(id:number,m:LanMessage):void {
        const state=this.room.state;
        if(m.kind==="join") {
            if(this.room.join(id,m.text,id===0))this.snapshot();
            else {
                const refusal=lanMessage("refused");
                refusal.id=id;
                refusal.text=state.inFlight?"Match in progress. Join between rounds.":"Lobby is full.";
                this.broadcast(refusal);
            }
            return;
        }
        const pilot=state.pilots.find(p=>p.id===id);
        if(!pilot)return;
        if(m.kind==="change") {
            if(!this.room.change(id,m.text,m.part))return;
            if(m.text==="start") {
                this.secondsLeft=roundMinutes[state.time]*60;
                const firstBot=capacities[state.slots];
                const botStations=lobbyBotStations(state);
                for(let seat=0;seat<this.targets.length;seat++) {
                    const target=this.targets[seat], occupant=state.pilots.find(p=>p.seat===seat);
                    const station=occupant?lobbyPilotStation(state,occupant):botStations[seat-firstBot] ?? -1;
                    target.life=1;target.down=false;target.sequence=-1;resetDamage(target.damage);
                    target.station=station;target.reserved=-1;target.visible=station>=0;
                    if(station>=0){
                        const start=stationCoordinates(state.map,station,state.mode===1);
                        target.x=start.x;target.z=start.z;
                    }
                }
            }
            this.snapshot();
            return;
        }
        if(!state.inFlight || m.round!==state.round)return;
        const firstBot=capacities[state.slots];
        if(m.kind==="pose") {
            if(m.poses.length>1+state.bots || !Number.isInteger(m.sequence))return;
            m.poses=m.poses.filter(p=>{
                const sharedBot=id===state.owner && p.seat>=firstBot && p.seat<firstBot+state.bots;
                if(!Number.isInteger(p.seat) || (p.seat!==pilot.seat && !sharedBot))return false;
                const target=this.targets[p.seat];
                if(m.sequence<=target.sequence || !Number.isInteger(p.life) || p.life<target.life ||
                    ![p.x,p.y,p.z,p.pitch,p.yaw,p.roll,p.stamp].every(n=>Number.isFinite(n)))return false;
                if(p.life>target.life){
                    target.life=p.life;target.down=false;resetDamage(target.damage);
                    if(target.reserved>=0)target.station=target.reserved;
                    target.reserved=-1;
                }
                target.sequence=m.sequence;
                if(p.down)target.down=true;
                target.x=p.x;target.z=p.z;target.visible=p.visible;
                return true;
            });
            if(m.poses.length)this.broadcast(m);
        } else if(m.kind==="spawn-request") {
            const seat=m.seat;
            const sharedBot=id===state.owner && seat>=firstBot && seat<firstBot+state.bots;
            if(!Number.isInteger(seat) || (seat!==pilot.seat && !sharedBot))return;
            const target=this.targets[seat];
            if(!target.down || m.life!==target.life+1)return;
            if(target.reserved<0){
                const scattered=state.mode===1;
                target.reserved=chooseFreePatrolStation(state.map,scattered,target.station,(x,z)=>this.targets.some(other=>{
                    if(other===target)return false;
                    if(other.visible && nearPatrolStation(x,z,other.x,other.z))return true;
                    if(other.reserved<0)return false;
                    const start=stationCoordinates(state.map,other.reserved,scattered);
                    return nearPatrolStation(x,z,start.x,start.z);
                }));
            }
            if(target.reserved>=0){
                const grant=lanMessage("spawn-granted");
                grant.round=state.round;grant.seat=seat;grant.life=m.life;grant.part=target.reserved;
                this.broadcast(grant);
            }
        } else if(m.kind==="contact") {
            const seat=m.seat, part=m.part, botSeat=m.shooter;
            if(!Number.isInteger(seat) || !Number.isInteger(part) || part< -2 || part>3)return;
            if(!state.pilots.some(p=>p.seat===seat) && !(seat>=firstBot && seat<firstBot+state.bots))return;
            if(botSeat>=0 && (id!==state.owner || !Number.isInteger(botSeat) ||
                botSeat<firstBot || botSeat>=firstBot+state.bots || part!==-1))return;
            m.shooter=botSeat>=0?botSeat:pilot.seat;
            if(seat===m.shooter)return;
            const target=this.targets[seat];
            if(m.life!==target.life || target.down)return;
            target.down=part<0 || markDamage(part,target.damage);
            m.kind="hit";m.lost=target.down;
            this.broadcast(m);
        } else if(m.kind==="weapons" || m.kind==="motion") {
            if(m.cues.length>64)return;
            m.seat=pilot.seat;
            m.cues=m.cues.filter(c=>validCue(c) && (m.kind==="weapons"?eventKinds.includes(c.kind):c.kind==="missile"));
            if(m.cues.length)this.broadcast(m);
        }
    }
}
