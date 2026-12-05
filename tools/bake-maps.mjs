// Run with Node 22.18+ after editing the terrain or vegetation recipes.
import { mkdirSync, writeFileSync } from "node:fs";
import { sample as frostTerrain } from "../src/maps/terrain/frosthook.ts";
import { sample as mesaTerrain } from "../src/maps/terrain/redmesa.ts";
import { sample as cinderTerrain } from "../src/maps/terrain/cinder.ts";

const N = 512, TILE = 6144, STEP = TILE/N, TAU = 2*Math.PI;
const sampleMap = [frostTerrain,mesaTerrain,cinderTerrain];
const mapSample = new Float32Array(3);
let activeMap = 0;
let field = new Float32Array(N * N * 4);
let illumination = new Uint8Array(N * N * 4);
const TREE_GRID = 384;
const TREE_PITCH = TILE / TREE_GRID;
const BLOCK_GRID = 64;
const TREES_PER_BLOCK = TREE_GRID / BLOCK_GRID;
let trees = new Float32Array(TREE_GRID * TREE_GRID * 4);
let bounds = new Float32Array(BLOCK_GRID * BLOCK_GRID * 4);
const CLOUD_GRID = 128;
const cloudClearance = new Uint8Array(CLOUD_GRID * CLOUD_GRID);
cloudClearance.fill(32);
const noiseTable = new Float32Array(128 * 128);
let seed = 721;
let forestSeed = 47283;
function forestRandom() {
    forestSeed = (forestSeed * 16807) % 2147483647;
    return forestSeed / 2147483647;
}
function random() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
}
for (let i = 0; i < noiseTable.length; i++) noiseTable[i] = random();

function clamp01(n) { return Math.max(0, Math.min(1, n)); }
function wrap(n, period) { return n - Math.floor(n / period) * period; }
function centered(n) { return wrap(n + TILE * 0.5, TILE) - TILE * 0.5; }
function fade(n) { return n * n * (3 - 2 * n); }
function noise(u, v, size, offset) {
    const x = u * size;
    const z = v * size;
    const i = Math.floor(x);
    const j = Math.floor(z);
    const f = fade(x - i);
    const g = fade(z - j);
    const a = ((i & (size - 1)) + offset) & 127;
    const b = (((i + 1) & (size - 1)) + offset) & 127;
    const c = (((j & (size - 1)) + offset * 3) & 127) * 128;
    const d = ((((j + 1) & (size - 1)) + offset * 3) & 127) * 128;
    return (noiseTable[c + a] * (1 - f) + noiseTable[c + b] * f) * (1 - g) +
        (noiseTable[d + a] * (1 - f) + noiseTable[d + b] * f) * g;
}
function island(x, z, cx, cz, rx, rz, slant) {
    const dz = centered(z - cz);
    const dx = centered(x - cx) - dz * slant;
    const d = Math.sqrt(dx * dx / (rx * rx) + dz * dz / (rz * rz));
    return (1 - d) * Math.min(rx, rz);
}
function growRow(iz) {
    const v = (iz + 0.5) / N;
    const z = centered(v * TILE);
    const axis = 320 * Math.sin(TAU * v - 0.35) + 190 * Math.sin(2 * TAU * v + 1.4);
    const width = 653 + 210 * Math.sin(TAU * v + 1.6) + 112 * Math.cos(3 * TAU * v - 0.7);
    for (let ix = 0; ix < N; ix++) {
        const u = (ix + 0.5) / N;
        const x = centered(u * TILE);
        const macro = noise(u,v,8,11);
        const detail = noise(u,v,32,2);
        const grain = noise(u,v,128,29);
        if (activeMap > 0) {
            sampleMap[activeMap-1](x,z,macro,detail,grain,mapSample);
            const offset = (iz * N + ix) * 4;
            field[offset] = mapSample[0];
            field[offset + 2] = mapSample[1];
            field[offset + 3] = mapSample[2];
            continue;
        }
        const shift = (macro - 0.5) * 286 + (detail - 0.5) * 122 + (grain - 0.5) * 26;
        let shore = Math.abs(centered(x - axis)) - width;
        shore = Math.max(shore, island(x,z,304,-471,151,346,-0.48));
        shore = Math.max(shore, island(x,z,-383,-847,239,432,0.37));
        shore = Math.max(shore, island(x,z,26,-1450,142,372,0.58));
        shore = Math.max(shore, island(x,z,160,1190,345,297,-0.52));
        shore = Math.max(shore, island(x,z,-206,2090,196,383,0.21));
        shore = Math.max(shore, (710 - Math.abs(centered(z + 2630))) * 0.86);
        shore += shift;
        const ridge = 1 - Math.abs(2 * noise(u,v,8,18) - 1);
        const alpine = clamp01((shore - 205) / 1040);
        const folds = 1 - Math.abs(2 * noise(u,v,32,58) - 1);
        let h = shore * 0.40 + Math.max(0,shore) * (macro - 0.44) * 0.38;
        if (shore > 0) {
            h = Math.min(h,207) + alpine * (ridge * ridge * 289 + macro * 287 + folds * 55 + grain * 24);
            // A broad pass interrupts the range, leaving quiet water between the peaks.
            h += alpine * (100 * Math.sin(TAU * (u + v)) + 63 * Math.cos(TAU * (3*u - 2*v)));
        } else {
            h = Math.max(-178, h);
        }
        const grove = 0.53 * noise(u,v,32,37) + 0.31 * noise(u,v,8,25) + 0.16 * grain;
        const foliage = clamp01((grove - 0.32) * 4.4) * clamp01((h - 3) / 12) * clamp01((352 - h) / 105);
        const offset = (iz * N + ix) * 4;
        field[offset] = h + foliage * (3 + 8 * grain);
        field[offset + 2] = foliage;
        field[offset + 3] = noise(u,v,16,55) * 0.70 + detail * 0.30;
    }
}

// Domes with different centres and radii share a flat cloud base. The height and
// normal textures later let the ray marcher see the tops, sides and undersides.
function cloudLobe(cx, cz, rx, rz, height) {
    const left = Math.floor((cx-rx)/STEP);
    const right = Math.ceil((cx+rx)/STEP);
    const north = Math.floor((cz-rz)/STEP);
    const south = Math.ceil((cz+rz)/STEP);
    for (let iz=north; iz<=south; iz++) {
        for (let ix=left; ix<=right; ix++) {
            const x = ((ix+0.5)*STEP-cx)/rx;
            const z = ((iz+0.5)*STEP-cz)/rz;
            const q = 1 - x*x - z*z;
            if (q <= 0) continue;
            const k = (((iz & (N-1))*N) + (ix & (N-1))) * 4+1;
            field[k] = Math.max(field[k], Math.sqrt(q) * height);
            cloudClearance[((iz & (N-1)) >> 2)*CLOUD_GRID + ((ix & (N-1)) >> 2)] = 0;
        }
    }
}
function cloudBank(cx, cz, scale) {
    for (let i=0; i<9; i++) {
        const along = (i/8 - 0.5);
        const bulge = (1-Math.abs(along)) * (0.65 + random()*0.60);
        const radius = scale*(0.28+0.40*bulge);
        const px = cx + along*scale*2.4;
        const pz = cz + (random()-0.5)*scale*0.67;
        cloudLobe(px,pz,radius,radius*(0.63+random()*0.38),radius*(0.42+random()*0.58));
    }
}
function clouds() {
    for (let i=0; i<90; i++) {
        const x=(random()-0.5)*TILE;
        const z=(random()-0.5)*TILE;
        if (Math.abs(x) < 1250 && Math.abs(z) < 1900) continue;
        cloudBank(x,z,42+random()*108);
    }
    if(activeMap===0){
        cloudBank(-980,-1640,135);
        cloudBank(665,-1260,127);
        cloudBank(-233,-1810,65);
        cloudBank(820,150,112);
        cloudBank(-130,780,82);
    }
    // A wrapped chessboard distance is a conservative bound on the horizontal
    // distance to a cloud. Two sweeps in each direction carry it across seams.
    for (let pass=0; pass<4; pass++) {
        const direction=(pass & 1) === 0 ? 1 : -1;
        for (let j=0; j<CLOUD_GRID; j++) {
            const iz=direction>0?j:CLOUD_GRID-1-j;
            const prior=((iz-direction) & (CLOUD_GRID-1))*CLOUD_GRID;
            for (let i=0; i<CLOUD_GRID; i++) {
                const ix=direction>0?i:CLOUD_GRID-1-i;
                const row=iz*CLOUD_GRID;
                const side=(ix-direction) & (CLOUD_GRID-1);
                cloudClearance[row+ix]=Math.min(cloudClearance[row+ix],1+Math.min(
                    cloudClearance[row+side],cloudClearance[prior+ix],
                    cloudClearance[prior+side],cloudClearance[prior+((ix+direction)&(CLOUD_GRID-1))]));
            }
        }
    }
}
function sampleIndex(ix, iz) { return ((iz & (N-1))*N + (ix & (N-1))) * 4; }
function growTrees(row) {
    const maxGradeSquared = activeMap===1 ? .62 : activeMap===3 ? .68 : .24;
    for (let i=0; i<TREE_GRID; i++) {
        const k=(row*TREE_GRID+i)*4;
        const jx=0.08+0.84*forestRandom();
        const jz=0.08+0.84*forestRandom();
        const gx=(i+jx)*TREE_PITCH/STEP-0.5;
        const gz=(row+jz)*TREE_PITCH/STEP-0.5;
        const ix=Math.floor(gx), iz=Math.floor(gz);
        const fx=gx-ix, fz=gz-iz;
        const a=sampleIndex(ix,iz), b=sampleIndex(ix+1,iz);
        const c=sampleIndex(ix,iz+1), d=sampleIndex(ix+1,iz+1);
        const root=(field[a]*(1-fx)+field[b]*fx)*(1-fz)+(field[c]*(1-fx)+field[d]*fx)*fz;
        const grove=(field[a+2]*(1-fx)+field[b+2]*fx)*(1-fz)+(field[c+2]*(1-fx)+field[d+2]*fx)*fz;
        const species=(field[a+3]*(1-fx)+field[b+3]*fx)*(1-fz)+(field[c+3]*(1-fx)+field[d+3]*fx)*fz;
        trees[k]=jx; trees[k+1]=jz; trees[k+2]=-4096;
        const density=forestRandom();
        const variation=forestRandom();
        if(root<4.3 || density>grove*1.16-0.095) continue;
        // Match the central differences used to light the rocky terrain. A
        // crown also needs clearance from the exposed slope around its root.
        let rocky = root >= 300;
        for (let oz=0; oz<=1 && !rocky; oz++) for (let ox=0; ox<=1; ox++) {
            const cx=ix+ox, cz=iz+oz;
            const height=field[sampleIndex(cx,cz)];
            const dx=(field[sampleIndex(cx+1,cz)]-field[sampleIndex(cx-1,cz)])/(2*STEP);
            const dz=(field[sampleIndex(cx,cz+1)]-field[sampleIndex(cx,cz-1)])/(2*STEP);
            const gradeSquared = dx*dx+dz*dz;
            if (height > 300 || ((activeMap>0 || height>65) && gradeSquared>maxGradeSquared)) rocky=true;
            if (activeMap>0 && height<5) rocky=true;
            if (activeMap===1 && height>95+230*Math.sqrt(gradeSquared/(1+gradeSquared))) rocky=true;
        }
        if (rocky) continue;
        trees[k+2]=root;
        const pine=activeMap===1 || (activeMap===0 && variation<0.14+0.27*fade(clamp01((species-0.63)/0.30)));
        trees[k+3]=pine ? 2 : clamp01(species+(variation-0.5)*0.32);
    }
}
function boundForest() {
    for (let z=0; z<BLOCK_GRID; z++) {
        for (let x=0; x<BLOCK_GRID; x++) {
            let low=4096, high=-4096;
            // A 16-metre guard cell includes every upper branch that overhangs
            // a block, including lobes and crowns across a world-tile seam.
            for (let rz=-1; rz<=TREES_PER_BLOCK; rz++) {
                const j=wrap(z*TREES_PER_BLOCK+rz,TREE_GRID);
                for(let rx=-1; rx<=TREES_PER_BLOCK; rx++) {
                    const i=wrap(x*TREES_PER_BLOCK+rx,TREE_GRID);
                    const tree=trees[(j*TREE_GRID+i)*4+2];
                    if(tree<0) continue;
                    low=Math.min(low,tree-4);
                    high=Math.max(high,tree+31);
                }
            }
            const k=(z*BLOCK_GRID+x)*4;
            bounds[k]=low;
            bounds[k+1]=high;
            // Every bilinear height sample touched by this 96 m block,
            // including the four interpolation neighbours across its borders.
            let floor=4096,ceiling=-4096;
            for(let j=-1;j<=8;j++)for(let i=-1;i<=8;i++){
                const h=field[sampleIndex(x*8+i,z*8+j)];
                floor=Math.min(floor,h);ceiling=Math.max(ceiling,h);
            }
            bounds[k+2]=floor;bounds[k+3]=ceiling;
        }
    }
}
function bakeRow(iz) {
    for(let row=Math.floor(iz*TREE_GRID/N); row<Math.floor((iz+1)*TREE_GRID/N); row++) growTrees(row);
    for (let ix=0; ix<N; ix++) {
        const k = sampleIndex(ix,iz);
        const terrain = field[k];
        const dx = (field[sampleIndex(ix+1,iz)]-field[sampleIndex(ix-1,iz)])/(2*STEP);
        const dz = (field[sampleIndex(ix,iz+1)]-field[sampleIndex(ix,iz-1)])/(2*STEP);
        const len = Math.sqrt(1+dx*dx+dz*dz);
        illumination[k] = Math.round((0.5-dx/len*0.5)*255);
        illumination[k+1] = Math.round((0.5-dz/len*0.5)*255);
        let shadow = 0;
        for (let j=1; j<=13; j++) {
            const dist = 16*j + 6*j*j;
            const sh=field[sampleIndex(ix-Math.round(dist*0.355/STEP),iz-Math.round(dist*0.935/STEP))];
            shadow=Math.max(shadow,clamp01((sh - Math.max(terrain,0) - dist*0.183 - 3)/(12+dist*0.012)));
        }
        illumination[k+2] = Math.round(255*(1-shadow));
        const clearCells=cloudClearance[(iz >> 2)*CLOUD_GRID+(ix >> 2)];
        illumination[k+3] = Math.min(255,Math.max(0,clearCells-1.5)*12);
    }
}

const directory = new URL("../assets/terrain/",import.meta.url);
mkdirSync(directory,{recursive:true});
for(const name of ["lake","fjord","mesa","strait"]) {
    field.fill(0);
    cloudClearance.fill(32);
    forestSeed = 47283;
    for(let z=0;z<N;z++) growRow(z);
    clouds();
    const cells = [], cloudsByCell = [];
    for(let cell=0;cell<N*N;cell++) {
        const k=cell*4;
        // Fixed-point metres (1/16 m), two 8-bit material channels.
        const height = Math.round(field[k]*16);
        if(height < -32768 || height > 32767)
            throw new Error("Height exceeds signed encoding");
        cells.push((height<<16) | (Math.round(field[k+2]*255)<<8) | Math.round(field[k+3]*255));
        field[k]=height/16;
        if(field[k+1]>0) cloudsByCell.push(cell,field[k+1]);
    }
    for(let z=0;z<N;z++) bakeRow(z);
    boundForest();
    const planted = [];
    for(let k=0;k<trees.length;k+=4) {
        if(trees[k+2]>=0) planted.push(k,trees[k],trees[k+1],trees[k+2],trees[k+3]);
    }
    const data={cells,clouds:cloudsByCell,trees:planted,bounds:Array.from(bounds),
        light:Array.from(new Int32Array(illumination.buffer))};
    writeFileSync(new URL(name+".txt",directory),JSON.stringify(data));
    activeMap++;
}
