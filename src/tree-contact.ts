import { readStandingTree } from "./world";
import type { StandingTree } from "./world";

const cellSize = 16;
const reach = 13; // Includes the displaced lobe of the widest broadleaf.
const tree = {x:0, y:0, z:0, kind:0};
const noHit = 2;

// Intersect a segment in the unit coordinates of lake.frag's crownHit.
// The slab gives firs their flat base and also handles a segment starting inside.
function crown(x:number, y:number, z:number, dx:number, dy:number, dz:number,
               fir:boolean, best:number):number {
    let lo=0, hi=Math.min(1,best);
    if (Math.abs(dy)>1e-10) {
        const a=(-1-y)/dy, b=(1-y)/dy;
        lo=Math.max(0,Math.min(a,b)); hi=Math.min(hi,Math.max(a,b));
        if (lo>hi) return best;
    } else if (Math.abs(y)>1) return best;
    x+=lo*dx; y+=lo*dy; z+=lo*dz;
    const c=x*x+z*z+(fir ? -.25*(1-y)*(1-y) : y*y-1);
    if (c<=0) return lo;
    const a=dx*dx+dz*dz+(fir ? -.25*dy*dy : dy*dy);
    const b=x*dx+z*dz+(fir ? .25*(1-y)*dy : y*dy);
    const disc=b*b-a*c;
    if (disc<0) return best;
    // The entering root in rationalized form also covers the linear cone case.
    const denom=Math.sqrt(disc)-b;
    if (denom<=0) return best;
    const t=lo+c/denom;
    return t<=hi ? t : best;
}
function fract(x:number):number { return x-Math.floor(x); }

// Earliest fraction along the segment, or 2 if it misses. Equal endpoints
// provide a point query for the jet's rotating hull probes.
export function firstTreeHit(x:number,y:number,z:number,ex:number,ey:number,ez:number,touched?:StandingTree):number {
    if (Math.min(y,ey)>400 || Math.max(y,ey)<0) return noHit;
    const dx=ex-x, dy=ey-y, dz=ez-z;
    const i0=Math.floor((Math.min(x,ex)-reach)/cellSize), i1=Math.floor((Math.max(x,ex)+reach)/cellSize);
    const j0=Math.floor((Math.min(z,ez)-reach)/cellSize), j1=Math.floor((Math.max(z,ez)+reach)/cellSize);
    let best=noHit;
    for (let j=j0;j<=j1;j++) for (let i=i0;i<=i1;i++) {
        if (!readStandingTree(i,j,tree) || Math.min(y,ey)>tree.y+30 || Math.max(y,ey)<tree.y-3) continue;
        const r=tree.x/cellSize-i, g=tree.z/cellSize-j;
        const fir=tree.kind>1.5, form=fract(r*8+g*2);
        const width=(fir?3.2:4.9)+(fir?2:3.2)*fract(g*8);
        const tall=(fir?9:5.3)+(fir?5:3.5)*fract(r*8);
        const depth=width*(.8+.4*form);
        const px=x-tree.x, py=y-tree.y, pz=z-tree.z;
        const cx=px/width, cy=(py-tall-1.9)/tall, cz=pz/depth;
        const vx=dx/width, vy=dy/tall, vz=dz/depth;
        const previous=best;
        best=crown(cx,cy,cz,vx,vy,vz,fir,best);
        if (!fir && best>0) {
            const branchZ=width*(fract(g*4+r*2)-.5)/depth;
            best=crown((cx-(form-.45)*1.3)*1.31,(cy+.33)*1.31,(cz-branchZ)*1.31,
                       vx*1.31,vy*1.31,vz*1.31,false,best);
        }
        if (best>0) best=crown(px*1.18,(py-tall*.37)/(tall*.54),pz*1.18,
                              dx*1.18,dy/(tall*.54),dz*1.18,false,best);
        if(best<previous && touched!==undefined){
            touched.x=tree.x;touched.y=tree.y;touched.z=tree.z;touched.kind=tree.kind;
        }
        if (best===0) return 0;
    }
    return best;
}
