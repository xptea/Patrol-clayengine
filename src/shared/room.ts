import type { CombatCue } from "../combat-sync";
import { process } from "clay";
import { RemoteEvent, UnreliableRemoteEvent } from "clay/multiplayer";
import type { LobbyState, FlightPose } from "../lobby";

export const enterRoom=new RemoteEvent<(creatorKey:string)=>void>("EnterPatrolRoom");
export const roomChange=new RemoteEvent<(field:string,step:number)=>void>("ChangePatrolRoom");
export const roomSnapshot=new RemoteEvent<(state:LobbyState)=>void>("PatrolRoomSnapshot");

export const flightFrame=new UnreliableRemoteEvent<(round:number,sequence:number,poses:FlightPose[])=>void>("PatrolFlightFrame");
export const flightContact=new RemoteEvent<(round:number,seat:number,life:number,part:number,botSeat:number)=>void>("PatrolFlightContact");
export const flightHit=new RemoteEvent<(round:number,shooter:number,seat:number,life:number,part:number,lost:boolean)=>void>("PatrolFlightHit");

export const weaponEvents=new RemoteEvent<(round:number,seat:number,cues:CombatCue[])=>void>("PatrolWeaponEvents");
export const weaponMotion=new UnreliableRemoteEvent<(round:number,sequence:number,seat:number,cues:CombatCue[])=>void>("PatrolWeaponMotion");

export function creatorKey():string {
    const i=process.argv.indexOf("--creator-key");
    return i>=0 && i+1<process.argv.length ? process.argv[i+1] : "";
}
