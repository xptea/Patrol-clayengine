import type { CombatCue } from "./combat-sync";
import type { FlightPose, LobbyState } from "./lobby";

export type LanMessage = {
    kind:string, text:string, id:number, round:number, sequence:number, seat:number, life:number,
    part:number, shooter:number, lost:boolean, poses:FlightPose[], cues:CombatCue[], state?:LobbyState
};

export function lanMessage(kind:string):LanMessage {
    return {kind,text:"",id:-1,round:0,sequence:0,seat:-1,life:0,part:0,shooter:-1,lost:false,poses:[],cues:[]};
}
