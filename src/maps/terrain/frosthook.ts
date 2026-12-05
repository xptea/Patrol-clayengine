const tile = 6144;
const angle = 2 * Math.PI / tile;
function centered(v:number):number { return v - tile * Math.floor((v + 3072) / tile); }
function unit(v:number):number { return Math.max(0, Math.min(1, v)); }
function smooth(v:number):number { const t = unit(v); return t*t*(3-2*t); }

// The low western barb curls around a small bite of open water. Each station
// gives the spine position, half-width at sea level and summit elevation.
const stations = [
    [-615,580,105,285], [-405,785,165,308], [-125,858,220,326],
    [145,775,248,412], [390,505,276,510], [458,155,320,585],
    [350,-220,365,492], [110,-590,400,640], [-105,-970,425,838],
    [-215,-1390,375,618], [-400,-1790,270,412], [-495,-2090,145,192]
];
export function sample(x:number,z:number,macro:number,detail:number,grain:number,out:Float32Array):void {
    x = centered(x);
    z = centered(z);
    const a = z*angle;
    const irregular = (macro-.5)*124 + (detail-.5)*70 + (grain-.5)*19;
    // One continuous coastal range crosses the east/west tile join.
    const coastAxis = 2960 + 175*Math.sin(a+.3) + 126*Math.sin(2*a-.7);
    // A spur on the eastern bank follows the hook north, squeezing the inner sound.
    const spur = 650*smooth(1-Math.abs(z+1050)/1320)*smooth((x-390)/480)*smooth((2900-x)/850);
    const inland = spur + 1340 + 140*Math.cos(3*a+.4) - Math.abs(centered(x-coastAxis)) + irregular;
    // A low coastal bench leaves room for pine forest below the cliff band.
    const benchWidth=205+85*Math.sin(2*a)+70*macro;
    const headwall=inland-benchWidth;
    const relief = unit(headwall/610);
    let h = Math.min(headwall*.69,265) + relief*(230*macro + 106*detail +
        92*Math.cos(3*a+2*x*angle) + 210*(1-Math.abs(2*macro-1)));
    const lowland=inland*(.18+.06*macro)+13*(detail-.5)*smooth(inland/100);
    h=Math.max(h,Math.min(82,lowland));
    if (Math.abs(x)<1150 && z>-2460 && z<1300) {
        for(let i=1;i<stations.length;i++){
            const p=stations[i-1], q=stations[i];
            const dx=q[0]-p[0], dz=q[1]-p[1];
            const t=unit(((x-p[0])*dx+(z-p[1])*dz)/(dx*dx+dz*dz));
            const ex=x-p[0]-t*dx, ez=z-p[1]-t*dz;
            const radius=p[2]+t*(q[2]-p[2]);
            const depth=1-(Math.sqrt(ex*ex+ez*ez)-irregular*.58)/radius;
            const summit=p[3]+t*(q[3]-p[3]);
            // Narrow talus apron, steep headwall and a gentler snowy crest.
            const profile=.15*Math.min(depth/.20,1) + .60*smooth((depth-.14)/.4) + .25*smooth((depth-.46)/.54);
            const toe=(radius+85-Math.sqrt(ex*ex+ez*ez)+irregular*.36)*.24;
            h=Math.max(h,Math.min(59,toe),profile*(summit+72*(detail-.5)+34*(grain-.5)));
        }
    }
    // Cut a terrace into the eastern range. The blend is constant beneath
    // buildings so landmarks stay seated with every input noise realization.
    const pad=smooth((760-Math.abs(z-770))/220)*smooth((550-Math.abs(x-1550))/155);
    const terrace=Math.min(7,(x-1350)*.34);
    h=h*(1-pad)+terrace*pad;
    h=Math.max(-145,h);
    out[0]=h;
    const woodland = smooth((.67*macro+.33*detail-.23)*5.2);
    const treeline = 145+72*macro;
    out[1]=woodland*smooth((h-7)/17)*smooth((treeline-h)/55)*(1-pad);
    out[2]=unit(.47*detail+.29*grain+.24*macro);
}
