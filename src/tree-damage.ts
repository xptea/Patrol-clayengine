import { DataTexture, NearestFilter, RedFormat, UnsignedByteType, Vector2, Vector4 } from "three";

// The world repeats its terrain, while each unwrapped 32×32 group of tree cells
// owns its own 128-byte damage record. Only groups with a felled tree exist.
const GROUP = 32;
const VIEW = 512;
const ROW = VIEW / 8;
const groups = new Map<string, Uint8Array>();
const pixels = new Uint8Array(ROW * VIEW);
const mask = new DataTexture(pixels, ROW, VIEW, RedFormat, UnsignedByteType);
mask.minFilter = NearestFilter;
mask.magFilter = NearestFilter;
mask.flipY = false;
mask.needsUpdate = true;
export const treeDamageMask = { value: mask };
export const treeDamageOrigin = { value: new Vector2(-VIEW/2,-VIEW/2) };
export const treeDamageBounds = { value: new Vector4(1,1,-1,-1) };
let left = -VIEW / 2;
let north = -VIEW / 2;
let modified = false;
let minX = VIEW, minZ = VIEW, maxX = -1, maxZ = -1;

function key(x: number,z: number): string { return `${x},${z}`; }
function inside(x: number,z: number): boolean {
    return x>=left && z>=north && x<left+VIEW && z<north+VIEW;
}
function recordBounds(x0: number,z0: number,x1: number,z1: number): void {
    minX=Math.min(minX,x0); minZ=Math.min(minZ,z0);
    maxX=Math.max(maxX,x1); maxZ=Math.max(maxZ,z1);
}
export function isTreeFelled(x: number,z: number): boolean {
    if(groups.size===0) return false;
    if(inside(x,z)) {
        const ix=x-left, iz=z-north;
        return (pixels[iz*ROW+(ix >> 3)] & (1 << (ix & 7)))!==0;
    }
    const page=groups.get(key(Math.floor(x/GROUP),Math.floor(z/GROUP)));
    if(page===undefined) return false;
    return (page[(z & 31)*4+((x & 31) >> 3)] & (1 << (x & 7)))!==0;
}
export function markTreeFelled(x: number,z: number): void {
    const id=key(Math.floor(x/GROUP),Math.floor(z/GROUP));
    let page=groups.get(id);
    if(page===undefined) {
        page=new Uint8Array(128);
        groups.set(id,page);
    }
    const bit=1 << (x & 7);
    const slot=(z & 31)*4+((x & 31) >> 3);
    page[slot]=page[slot] | bit;
    if(inside(x,z)) {
        const ix=x-left, iz=z-north;
        const byte=iz*ROW+(ix >> 3);
        pixels[byte]=pixels[byte] | bit;
        recordBounds(ix,iz,ix,iz);
        modified=true;
    }
}
// A 512-cell window covers the renderer's 3.3 km forest visibility radius plus
// pursuit-camera travel. Rebuild it only after a 512-metre or longer transit.
function centerWindow(x: number,z: number): void {
    const cx=Math.floor(x/16), cz=Math.floor(z/16);
    if(Math.abs(cx-left-VIEW/2)<GROUP && Math.abs(cz-north-VIEW/2)<GROUP) return;
    const oldVisible=maxX>=minX;
    left=Math.round(cx/GROUP)*GROUP-VIEW/2;
    north=Math.round(cz/GROUP)*GROUP-VIEW/2;
    treeDamageOrigin.value.set(left,north);
    pixels.fill(0);
    minX=VIEW; minZ=VIEW; maxX=-1; maxZ=-1;
    for(let dz=0; dz<VIEW; dz+=GROUP) {
        for(let dx=0; dx<VIEW; dx+=GROUP) {
            const page=groups.get(key((left+dx)/GROUP,(north+dz)/GROUP));
            if(page===undefined) continue;
            recordBounds(dx,dz,dx+GROUP-1,dz+GROUP-1);
            for(let row=0; row<GROUP; row++) {
                const src=row*4, dst=(dz+row)*ROW+(dx >> 3);
                for(let byte=0;byte<4;byte++) pixels[dst+byte]=page[src+byte];
            }
        }
    }
    modified=modified || oldVisible || maxX>=minX;
}
export function syncTreeDamage(x: number,z: number): void {
    if(groups.size===0) return;
    centerWindow(x,z);
    if(!modified) return;
    treeDamageBounds.value.set(minX,minZ,maxX,maxZ);
    mask.needsUpdate=true;
    modified=false;
}
