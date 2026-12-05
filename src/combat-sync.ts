// Launches and impacts are reliable. Moving missile transforms can be replaced
// by a newer sample. IDs are scoped to a sending pilot and a round.
export type CombatCue = {
    kind:string, id:number, x:number, y:number, z:number,
    vx:number, vy:number, vz:number, pitch:number, yaw:number, roll:number, detail:number
};

export function combatCue(kind:string,id:number,x:number,y:number,z:number,
    vx=0,vy=0,vz=0,pitch=0,yaw=0,roll=0,detail=0):CombatCue {
    return {kind,id,x,y,z,vx,vy,vz,pitch,yaw,roll,detail};
}

export let onlineCombat=false;
let nextId=0;
let pending:CombatCue[]=[];
export function setOnlineCombat(active:boolean):void {
    onlineCombat=active;
    nextId=0;
    pending=[];
}
export function projectileId():number {return onlineCombat ? ++nextId : -1;}
export function emitCombat(cue:CombatCue):void {if(onlineCombat)pending.push(cue);}
export function drainCombat():CombatCue[] {
    const cues=pending;
    pending=[];
    return cues;
}
