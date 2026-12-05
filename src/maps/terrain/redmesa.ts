const tile = 6144;
const angle = 2 * Math.PI / tile;
function centered(v:number):number { return v - tile * Math.floor((v + tile / 2) / tile); }
function unit(v:number):number { return Math.min(1, Math.max(0, v)); }
function rise(v:number):number {
    const u = unit(v);
    return u * u * (3 - 2 * u);
}

export const gateZ = 1580;
export const railZ = -1800;
function axis(z:number):number {
    return 215 * Math.sin(angle * (z - gateZ)) + 135 * Math.sin(3 * angle * (z - gateZ));
}
function benches(d:number):number {
    return 81 * rise(d / 178) + 49 * rise((d - 122) / 40)
        + 67 * rise((d - 180) / 165) + 140 * rise((d - 312) / 70);
}

export function sample(x:number,z:number,macro:number,detail:number,grain:number,out:Float32Array):void {
    x = centered(x);
    z = centered(z);
    const a = angle * z;
    const off = centered(x - axis(z));
    // Both washes share a channel beyond the nose and tail of the mesa.
    const fork = rise((1610 - Math.abs(z + 75)) / 930);
    const west = Math.abs(centered(off + fork * (810 + 118 * Math.sin(3 * a))));
    const east = Math.abs(centered(off - fork * (980 + 145 * Math.cos(3 * a))));
    const wash = Math.min(west, east);
    const erosion = (macro - 0.5) * 122 + (detail - 0.5) * 59 + (grain - 0.5) * 15;
    const scarp = Math.min(west - 114, east - 123 - 105 * fork) + erosion;
    const rim = benches(scarp);
    const inner = fork * rise((fork * 850 - Math.abs(off)) / 280);
    const distant = rise((Math.abs(off) - 1500) / 440);
    const outcrop = 0.5 + 0.24 * Math.cos(4 * angle * x + 1.5 * Math.sin(2 * a))
        + 0.26 * Math.cos(3 * a + 2 * Math.sin(2 * angle * x));
    const floor = 20 + 12 * macro + 5 * detail + 2 * grain + 13 * rise(wash / 110);
    out[0] = floor + rim + rise(scarp / 425) * (inner * 187 + macro * 31 + detail * 13)
        + distant * (75 * rise((outcrop - 0.46) / 0.19) + 138 * rise((outcrop - 0.69) / 0.075));
    // An intermittent stream incises the floor of the wider eastern wash.
    const channel=Math.abs(centered(off-fork*(980+145*Math.cos(3*a))-26*Math.sin(7*a)-17*Math.sin(3*a+.8)));
    const reach=rise((fork-.20)/.50);
    out[0]-=reach*(floor+8)*(1-rise((channel-9)/29));
    out[0]+=rise(scarp/240)*(10*(detail-.5)+6*(grain-.5));
    // Eroded shoulders bed the arch feet into the canyon floor.
    const rubbleX=(Math.abs(x)-282)/190;
    const rubbleZ=(z-gateZ-(x>0?38:-8))/168;
    out[0]+=78*rise(1-rubbleX*rubbleX-rubbleZ*rubbleZ)*(.83+.32*detail);
    // Grade the two rail approaches into the rim so the deck meets both banks.
    const offset=centered(x-railX);
    const inland=offset<0 ? westEnd-offset : offset-eastEnd;
    const abutment=rise((inland+74)/54)*(1-rise((inland-62)/150))
        *(1-rise((Math.abs(centered(z-railZ))-25)/85));
    out[0]+=(railHeight(offset)+3.5-out[0])*abutment;
    const banks = rise((wash-22)/34) * (1-rise((wash-90)/65));
    const nearRail = Math.abs(z-railZ)<56 && Math.abs(centered(x-railX))<700;
    const nearGate = Math.abs(z-gateZ)<150 && Math.abs(x)<400;
    out[1] = nearRail || nearGate ? 0 : banks * rise((.70*macro+.30*detail-.29)*4.2) * .84;
    out[2] = unit(0.10 + 0.39 * macro + 0.26 * detail + 0.12 * grain
        + 0.13 * Math.sin(out[0] * 0.078 + detail * 2) - 0.12 * (1 - rise(wash / 45)));
}

export const railX = axis(railZ);
export const westEnd=-520, eastEnd=453;
export function railHeight(offset:number):number {
    return 394+.018*(offset-westEnd);
}
