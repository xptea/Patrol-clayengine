export const regions = [
    { name:"port wing", x:-4.65, y:.15, z:2.15, width:3.4, height:.6, depth:2.15, limit:6 },
    { name:"starboard wing", x:4.65, y:.15, z:2.15, width:3.4, height:.6, depth:2.15, limit:6 },
    { name:"tail", x:0, y:.45, z:5.9, width:4.1, height:1.5, depth:1.55, limit:5 },
    { name:"fuselage", x:0, y:0, z:-.9, width:1.85, height:1.12, depth:9, limit:9 }
];
export function newAirframeDamage() {
    return {hits:[0,0,0,0], wingsLost:0, total:0, lastPart:"", feedback:0, destroyedUntil:0};
}
export const damage = newAirframeDamage();
export function resetDamage(state=damage): void {
    for (let i=0;i<regions.length;i++) state.hits[i]=0;
    state.total=0; state.wingsLost=0; state.lastPart=""; state.feedback=0;
}
export function markDamage(part:number,state=damage): boolean {
    state.hits[part]++;
    state.total++;
    state.lastPart=regions[part].name;
    state.feedback=.85;
    if (part < 2 && state.hits[part] >= regions[part].limit) state.wingsLost |= 1 << part;
    return state.wingsLost !== 0 || (part >= 2 && state.hits[part] >= regions[part].limit) || state.total >= 12;
}
