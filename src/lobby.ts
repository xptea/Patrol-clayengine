import { aircraftNames } from "./fleet-layout";
import { patrolStartDeals } from "./spawn-stations";

export const mapNames = ["Lake Country", "Frosthook Fjord", "Red Mesa", "Cinder Strait"];
export const capacities = [1, 2, 4, 6, 8];
export const roundMinutes = [5, 10, 20, 0];
export const matchModes = ["Team patrol", "Free-for-all", "Formation flight"];
export function friendlyPilot(mode:number, ownTeam:number, otherTeam:number):boolean {
    return mode===2 || (mode===0 && ownTeam===otherTeam);
}
export type LobbyPilot = { id:number, callsign:string, aircraft:number, team:number, seat:number, station?:number };
export type LobbyState = { owner:number, map:number, mode:number, slots:number, time:number, bots:number, inFlight:boolean, round:number, seed:number, pilots:LobbyPilot[] };

export type FlightPose = {
    seat:number, life:number, down:boolean, visible:boolean, stamp:number,
    x:number, y:number, z:number, pitch:number, yaw:number, roll:number, lock:number, boost:number, speed:number, stores:number, flaps:number, brake:number
};

export function lobbyPilotStation(room:LobbyState,pilot:LobbyPilot):number {
    if(pilot.station!==undefined)return pilot.station;
    return pilot.seat>=0?patrolStartDeals(room.seed)[room.map][pilot.seat]:-1;
}

export function lobbyBotStations(room:LobbyState):number[] {
    const deck=patrolStartDeals(room.seed)[room.map];
    if(!room.pilots.some(p=>p.station!==undefined))
        return deck.slice(capacities[room.slots],capacities[room.slots]+room.bots);
    const occupied=room.pilots.map(p=>lobbyPilotStation(room,p));
    return deck.filter(station=>!occupied.includes(station)).slice(0,room.bots);
}

export class PatrolLobby {
    readonly state:LobbyState = {owner:-1, map:0, mode:0, slots:2, time:1, bots:2, inFlight:false, round:0,
        seed:Math.floor(Math.random()*2147483646), pilots:[]};

    join(id:number, callsign:string, creator:boolean):boolean {
        const room=this.state;
        if (room.pilots.some(p=>p.id===id)) return true;
        const reserved = !creator && room.owner<0 ? 1 : 0;
        if (room.inFlight || room.pilots.length+reserved>=capacities[room.slots]) return false;
        const station=patrolStartDeals(room.seed)[room.map].find(start=>!room.pilots.some(p=>p.station===start));
        if(station===undefined)return false;
        if (creator && room.owner<0) room.owner=id;
        const name=callsign.replaceAll("\n"," ").replaceAll("\r"," ").trim().slice(0,20);
        room.pilots.push({id, callsign:name || "Pilot", aircraft:0, seat:-1, team:room.pilots.length%2,station});
        return true;
    }

    leave(id:number):void {
        this.state.pilots=this.state.pilots.filter(p=>p.id!==id);
        if (this.state.owner===id) this.state.owner=-1;
    }

    change(id:number, field:string, step:number):boolean {
        if (step!==1 && step!==-1) return false;
        const room=this.state, pilot=room.pilots.find(p=>p.id===id);
        if (!pilot) return false;
        if (field==="start") {
            if (id!==room.owner || room.inFlight || step!==1) return false;
            room.pilots.forEach((p,i)=>{p.seat=i;});
            room.round++;
            room.inFlight=true;
            return true;
        }
        if (field==="end") {
            if (id!==room.owner || !room.inFlight || step!==1) return false;
            room.inFlight=false;
            return true;
        }
        if (room.inFlight) return false;
        if (field==="aircraft") pilot.aircraft=(pilot.aircraft+step+aircraftNames.length)%aircraftNames.length;
        else if (field==="team" && room.mode===0) pilot.team=1-pilot.team;
        else if (id!==room.owner) return false;
        else if (field==="map") room.map=(room.map+step+mapNames.length)%mapNames.length;
        else if (field==="mode") room.mode=(room.mode+step+matchModes.length)%matchModes.length;
        else if (field==="time") room.time=(room.time+step+roundMinutes.length)%roundMinutes.length;
        else if (field==="slots") {
            do { room.slots=(room.slots+step+capacities.length)%capacities.length; }
            while (capacities[room.slots]<room.pilots.length);
            room.bots=Math.min(room.bots,10-capacities[room.slots]);
        } else if (field==="bot") room.bots=Math.max(0,Math.min(10-capacities[room.slots],room.bots+step));
        else return false;
        return true;
    }
}
