import lakeData from "../assets/terrain/lake.txt?raw";
import fjordData from "../assets/terrain/fjord.txt?raw";
import mesaData from "../assets/terrain/mesa.txt?raw";
import straitData from "../assets/terrain/strait.txt?raw";
import { landmarks as frostLandmarks, landmarkHit as frostHit } from "./maps/frosthook";
import { mapNames } from "./lobby";
export { mapNames } from "./lobby";
import { landmarks as mesaLandmarks, landmarkHit as mesaHit } from "./maps/redmesa";
import { landmarks as cinderLandmarks, landmarkHit as cinderHit } from "./maps/cinder";
import { Group } from "three";
import { scene } from "clay";
import { DataTexture, DoubleSide, FloatType, LinearFilter, Mesh, NearestFilter, PlaneGeometry, RepeatWrapping, RGBAFormat, ShaderMaterial, UnsignedByteType, Vector3 } from "three";
import fragment from "./landscape/lake.frag?raw";
import { groundMarkBounds, groundMarkCount, groundMarkMap, syncGroundMarks } from "./ground-marks";
import { isTreeFelled, markTreeFelled, syncTreeDamage, treeDamageMask, treeDamageOrigin, treeDamageBounds } from "./tree-damage";

// All terrain coordinates are metres.
const N = 512;
const TILE = 6144;
// Lake Country is the tile centered at the origin. Its lake follows the z axis.
export const lakePatrolBounds = { east:3000, north:TILE/2 };
export const patrolBounds = { forward: 60000, rear: 2450, side: 3000, x: 0, z: 0, east: 0, north: 1 };
export function setPatrolCourse(x: number, z: number, heading: number): void {
    patrolBounds.x = x;
    patrolBounds.z = z;
    patrolBounds.east = Math.sin(heading);
    patrolBounds.north = Math.cos(heading);
}
export function outsidePatrol(x: number, z: number): boolean {
    if(activeMap===0) return Math.abs(x)>lakePatrolBounds.east || Math.abs(z)>lakePatrolBounds.north;
    const dx = x - patrolBounds.x, dz = z - patrolBounds.z;
    const along = dx * patrolBounds.east - dz * patrolBounds.north;
    const across = dx * patrolBounds.north + dz * patrolBounds.east;
    const halfWidth=patrolBounds.side+.18*Math.max(0,along);
    return along > patrolBounds.forward || along < -patrolBounds.rear || Math.abs(across) > halfWidth;
}
const STEP = TILE / N;
const mapData = [lakeData,fjordData,mesaData,straitData];
export let activeMap = 0;

const hitLandmarks = [frostHit, mesaHit, cinderHit];
const landmarkTiles = new Group();
const cachedLandmarks = [new Group(), new Group(), new Group()];
scene.add(landmarkTiles);

export function hitsLandmark(x:number, y:number, z:number):boolean {
    return activeMap > 0 && hitLandmarks[activeMap-1](centered(x), y, centered(z));
}

const TREE_GRID = 384;
const TREE_PITCH = TILE / TREE_GRID;
const BLOCK_GRID = 64;
let field = new Float32Array(0);
let trees = new Float32Array(0);
function clamp01(n:number):number { return Math.max(0,Math.min(1,n)); }
function wrap(n:number,period:number):number { return n-Math.floor(n/period)*period; }
function centered(n:number):number { return wrap(n+TILE*.5,TILE)-TILE*.5; }
function sampleIndex(ix:number,iz:number):number { return ((iz & (N-1))*N+(ix & (N-1)))*4; }

function texture(data: Float32Array, size: number): DataTexture {
    const tex = new DataTexture(data,size,size,RGBAFormat,FloatType);
    tex.wrapS = RepeatWrapping;
    tex.wrapT = RepeatWrapping;
    tex.minFilter = LinearFilter;
    tex.magFilter = LinearFilter;
    tex.flipY = false;
    tex.needsUpdate = true;
    return tex;
}
function table(data: Float32Array, size: number): DataTexture {
    const tex=texture(data,size);
    tex.magFilter=NearestFilter;
    tex.minFilter=NearestFilter;
    return tex;
}
function lightTexture(data: Uint8Array, size: number): DataTexture {
    const tex = new DataTexture(data,size,size,RGBAFormat,UnsignedByteType);
    tex.wrapS = RepeatWrapping;
    tex.wrapT = RepeatWrapping;
    tex.minFilter = LinearFilter;
    tex.magFilter = LinearFilter;
    tex.flipY = false;
    tex.needsUpdate = true;
    return tex;
}
// Shader details and ordered dither are sized in final art pixels.
export const landscapeSampleScale = { value: 1 };
const worldUniforms = {
    sampleScale: landscapeSampleScale,
    biome: { value: 0 },
    atlas: { value: texture(new Float32Array(4),1) },
    lightMap: { value: lightTexture(new Uint8Array(4),1) },
    treeMap: { value: table(new Float32Array(4),1) },
    forestMap: { value: table(new Float32Array(4),1) },
    damageMask: treeDamageMask,
    damageOrigin: treeDamageOrigin,
    damageBounds: treeDamageBounds,
    elapsed: { value: 0 },
    plane: { value: new Vector3(0,280,0) },
    planeHeading: { value: 0 },
    castAircraftShadow: { value: 1 },
};
const landmarkVertex=
`varying vec3 rockPosition;
varying vec3 rockNormal;
        void main() {
            rockPosition=(modelMatrix*vec4(position,1.)).xyz;
            rockNormal=mat3(modelMatrix)*normal;
            gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`;
const archRock=new ShaderMaterial({
    uniforms:worldUniforms,side:DoubleSide,vertexShader:landmarkVertex,
    fragmentShader:"#define SANDSTONE_ARCH\n"+fragment
});
const landmarkPaint=new ShaderMaterial({
    uniforms:worldUniforms,side:DoubleSide,vertexColors:true,
    vertexShader:`varying vec3 rockPosition;
varying vec3 beamColor;
        void main(){
            rockPosition=(modelMatrix*vec4(position,1.)).xyz;
            beamColor=color.rgb;
            gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
    fragmentShader:"#define SANDSTONE_ARCH\n#define PAINTED_LANDMARK\n"+fragment
});
const horizon = new Mesh(new PlaneGeometry(2,2), new ShaderMaterial({
    uniforms: { ...worldUniforms, groundMarkBounds, groundMarkCount, groundMarkMap },
    side: DoubleSide,
    depthTest: true,
    depthWrite: true,
    vertexShader: `
        varying vec2 ndc;
        void main() {
            ndc = position.xy;
            gl_Position = vec4(position.xy,0.0001,1.0);
        }`,
    fragmentShader: fragment,
}));
horizon.name = "Lake country";
horizon.layers.set(1);
horizon.frustumCulled = false;
horizon.renderOrder = -100;
horizon.visible = false;
scene.add(horizon);

interface BakedMap {
    cells:number[];
    clouds:number[];
    light:number[];
    bounds:number[];
    trees:number[];
}

class PreparedMap {
    readonly heights = new Float32Array(N*N*4);
    readonly forest = new Float32Array(TREE_GRID*TREE_GRID*4);
    readonly atlas:DataTexture;
    readonly lighting:DataTexture;
    readonly treeMap:DataTexture;
    readonly forestMap:DataTexture;

    constructor(data:BakedMap) {
        for(let cell=0;cell<data.cells.length;cell++) {
            const packed=data.cells[cell], k=cell*4;
            this.heights[k]=(packed>>16)/16;
            this.heights[k+2]=((packed>>>8)&255)/255;
            this.heights[k+3]=(packed&255)/255;
        }
        for(let i=0;i<data.clouds.length;i+=2) this.heights[data.clouds[i]*4+1]=data.clouds[i+1];
        this.forest.fill(-4096);
        for(let i=0;i<data.trees.length;i+=5) {
            const k=data.trees[i];
            for(let c=0;c<4;c++) this.forest[k+c]=data.trees[i+1+c];
        }
        this.atlas=texture(this.heights,N);
        this.treeMap=table(this.forest,TREE_GRID);
        this.forestMap=table(new Float32Array(data.bounds),BLOCK_GRID);
        this.lighting=lightTexture(new Uint8Array(new Int32Array(data.light).buffer),N);
    }
}

const prepared = new Map<number,PreparedMap>();
let ready=false;
export function loadPatrolMap(index:number):void {
    activeMap=index;
    ready=false;
    buildWorldStep();
}

export function buildWorldStep():number {
    if(ready) return 1;
    let map=prepared.get(activeMap);
    if(map===undefined) {
        map=new PreparedMap(JSON.parse<BakedMap>(mapData[activeMap]));
        if(prepared.size===0) {
            worldUniforms.atlas.value.dispose();
            worldUniforms.lightMap.value.dispose();
            worldUniforms.treeMap.value.dispose();
            worldUniforms.forestMap.value.dispose();
        }
        prepared.set(activeMap,map);
    }
    field=map.heights;
    trees=map.forest;
    worldUniforms.atlas.value=map.atlas;
    worldUniforms.lightMap.value=map.lighting;
    worldUniforms.treeMap.value=map.treeMap;
    worldUniforms.forestMap.value=map.forestMap;
    worldUniforms.biome.value=activeMap;
    landmarkTiles.clear();
    if(activeMap>0) {
        const copies=cachedLandmarks[activeMap-1];
        if(copies.children.length===0) {
            const center=activeMap===2 ? mesaLandmarks(archRock,landmarkPaint) : activeMap===1 ? frostLandmarks(landmarkPaint) : cinderLandmarks(landmarkPaint);
            for(let dz=-1;dz<=1;dz++) for(let dx=-1;dx<=1;dx++) {
                const tile=dx===0 && dz===0 ? center : center.clone();
                tile.position.set(dx*TILE,0,dz*TILE);
                copies.add(tile);
            }
        }
        landmarkTiles.add(copies);
    }
    ready=true;
    horizon.visible=true;
    return 1;
}

// Upload one baked map per loading frame. The briefing then swaps references.
let preloadIndex=0;
export function preloadPatrolMaps():number {
    if(preloadIndex<mapNames.length) {
        loadPatrolMap(preloadIndex++);
        if(preloadIndex===mapNames.length) loadPatrolMap(0);
    }
    return preloadIndex/mapNames.length;
}
export function terrainHeight(x: number,z: number): number {
    if(!ready) return 0;
    const gx=x/STEP-0.5;
    const gz=z/STEP-0.5;
    const ix=Math.floor(gx);
    const iz=Math.floor(gz);
    const fx=gx-ix;
    const fz=gz-iz;
    return (field[sampleIndex(ix,iz)]*(1-fx)+field[sampleIndex(ix+1,iz)]*fx)*(1-fz) +
        (field[sampleIndex(ix,iz+1)]*(1-fx)+field[sampleIndex(ix+1,iz+1)]*fx)*fz;
}
export function groundHeight(x: number,z: number): number { return Math.max(0,terrainHeight(x,z)); }

export interface StandingTree { x: number; y: number; z: number; kind: number; }
export function readStandingTree(ix: number,iz: number,out: StandingTree): boolean {
    if(!ready) return false;
    const k=(wrap(iz,TREE_GRID)*TREE_GRID+wrap(ix,TREE_GRID))*4;
    if(trees[k+2]<0 || isTreeFelled(ix,iz)) return false;
    out.x=(ix+trees[k])*TREE_PITCH; out.z=(iz+trees[k+1])*TREE_PITCH;
    out.y=trees[k+2]; out.kind=trees[k+3];
    return true;
}
function fract(n: number): number { return n-Math.floor(n); }

// Root and crown distances are measured in world space, including negative
// coordinates and tile seams. The range walk touches only cells near the blast.
export function destroyTrees(x: number,z: number,radius: number,
    onTree: (tx:number,groundY:number,tz:number,height:number,kind:number)=>void, hitY?: number): number {
    if(!ready || !Number.isFinite(radius) || radius<=0) return 0;
    const y=hitY===undefined?groundHeight(x,z):hitY;
    const reach=radius+16;
    const left=Math.floor((x-reach)/TREE_PITCH),right=Math.floor((x+reach)/TREE_PITCH);
    const north=Math.floor((z-reach)/TREE_PITCH),south=Math.floor((z+reach)/TREE_PITCH);
    const tree:StandingTree={x:0,y:0,z:0,kind:0};
    let felled=0;
    for(let iz=north;iz<=south;iz++) for(let ix=left;ix<=right;ix++) {
        if(!readStandingTree(ix,iz,tree)) continue;
        const r=fract(tree.x/TREE_PITCH),g=fract(tree.z/TREE_PITCH);
        const pine=tree.kind>1.5;
        const tall=(pine?9:5.3)+fract(r*8)*(pine?5:3.5);
        const width=(pine?3.2:4.9)+fract(g*8)*(pine?2:3.2);
        const height=1.9+2*tall;
        const elevation=y-tree.y;
        const dz=Math.max(0,Math.abs(z-tree.z)-0.5*width);
        const dx=Math.max(0,Math.abs(x-tree.x)-0.5*width);
        // Distance from an enclosing canopy volume and its short trunk. This
        // includes a broadleaf's smaller offset lobe at a direct canopy hit.
        const crownY=Math.max(0,1.5-elevation,elevation-height);
        const trunkY=Math.max(0,-elevation,elevation-tall*0.9);
        const crownWidth=pine?width*(1-clamp01((elevation-1.9)/(2*tall))):width;
        const crownSide=Math.max(0,Math.hypot(dx,dz)-crownWidth);
        const trunkSide=Math.max(0,Math.hypot(x-tree.x,z-tree.z)-0.86);
        if(Math.min(crownY*crownY+crownSide*crownSide,trunkY*trunkY+trunkSide*trunkSide)>radius*radius) continue;
        markTreeFelled(ix,iz);
        onTree(tree.x,tree.y,tree.z,height,tree.kind);
        felled++;
    }
    if(felled>0) syncTreeDamage(x,z);
    return felled;
}
export function paintWorld(seconds: number, x: number, y: number, z: number, heading: number, showAircraft: boolean = true): void {
    if (activeMap > 0 && ready) {
        const cx = Math.round(x/TILE)*TILE, cz = Math.round(z/TILE)*TILE;
        landmarkTiles.position.set(cx,0,cz);
        // A neighbouring tile may be in sight across a seam. Cull distant
        // copies before their landmarks reach beyond the terrain draw distance.
        for(const tile of cachedLandmarks[activeMap-1].children) {
            tile.visible = Math.hypot(cx+tile.position.x-x,cz+tile.position.z-z) < 4550;
        }
    }
    syncTreeDamage(x,z);
    syncGroundMarks();
    worldUniforms.elapsed.value = seconds;
    worldUniforms.plane.value.set(x,y,z);
    worldUniforms.planeHeading.value = heading;
    worldUniforms.castAircraftShadow.value = showAircraft ? 1 : 0;
}
