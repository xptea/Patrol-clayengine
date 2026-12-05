import { BufferGeometry, DoubleSide, Float32BufferAttribute, Mesh, PlaneGeometry, ShaderMaterial, Vector3, Vector4 } from "three";
import { scene } from "clay";
import { groundHeight, terrainHeight } from "./world";
import { ejectPanels, tumblePanels, clearPanels } from "./wreckage";
import { ForestDamage } from "./forest-damage";
import { GroundMark } from "./ground-marks";
import { clips, playWorldSound } from "./world-sound";
import plumeVertex from "./effects/plume.vert?raw";
import bombPlumeVertex from "./effects/bomb-plume.vert?raw";
import plumeFragment from "./effects/plume.frag?raw";
import groundFragment from "./effects/footprint.frag?raw";

// Sites share particle meshes. Each site reshapes its ground patch only on
// contact. Motion, entrained dust, spray fallout and cooling run on the GPU.
const corners = [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]];
function cardGeometry(count:number):BufferGeometry{
    const geometry=new BufferGeometry();
    const vertices:number[]=[];
    for(let i=0;i<count;i++)for(const c of corners)vertices.push(c[0],c[1],i);
    geometry.setAttribute("position",new Float32BufferAttribute(vertices,3));
    return geometry;
}
const plumeGeometry=cardGeometry(72);
const bombGeometry=cardGeometry(104);

const groundVertex=`
    uniform float baseHeight;
    varying vec2 v;
    varying float elevation;
    void main(){
        v=uv*2.-1.;
        elevation=baseHeight+position.y;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position.x,0.,position.z,1.);
    }`;

const PRIME = 2147483647;
let sequence=0;
function nextSeed(x:number,z:number,y:number,salt:number):number{
    if(salt===0)salt=++sequence;
    const key=Math.round(x*4)*4327+Math.round(z*4)*7993+Math.round(y*4)*71+salt*104729;
    return ((key%PRIME)+PRIME)%PRIME + 1;
}
function nextRandom(value:number):number{return value*48271%PRIME;}

class Impact {
    age=30;
    water=false;
    readonly values={
        airburst:{value:0},age:{value:0},water:{value:0},wreck:{value:0},heavy:{value:0},baseHeight:{value:0},surfaceGap:{value:0},
        surfaceNormal:{value:new Vector3(0,1,0)},along:{value:new Vector3(1,0,0)},
        noiseKey:{value:new Vector3()},shape:{value:new Vector4()},rock:{value:0}
    };
    readonly cloud:Mesh;
    readonly plane:PlaneGeometry;
    readonly footprint:Mesh;
    readonly side=new Vector3();
    readonly forest=new ForestDamage();
    readonly mark=new GroundMark();
    constructor(wreck:boolean=false,private readonly heavy:boolean=false){
        const cells=heavy?48:24;
        this.plane=new PlaneGeometry(1,1,cells,cells);
        this.cloud=new Mesh(heavy?bombGeometry:plumeGeometry,new ShaderMaterial({
            uniforms:this.values,side:DoubleSide,vertexShader:heavy?bombPlumeVertex:plumeVertex,fragmentShader:plumeFragment}));
        this.footprint=new Mesh(this.plane,new ShaderMaterial({uniforms:this.values,side:DoubleSide,
            vertexShader:groundVertex,fragmentShader:groundFragment}));
        this.values.wreck.value=wreck?1:0;
        this.values.heavy.value=heavy?1:0;
        this.cloud.name=heavy?"Bomb blast column":wreck?"Aircraft explosion":"Ejecta and smoke";
        this.footprint.name=heavy?"Bomb impact footprint":"Surface impact";
        this.cloud.visible=false;this.footprint.visible=false;
        this.cloud.frustumCulled=false;this.footprint.frustumCulled=false;
        scene.add(this.cloud);scene.add(this.footprint);
    }
    begin(x:number,z:number,water:boolean,vx:number,vy:number,vz:number,hitY?:number,burstScale=1,airburst=false,salt=0):number{
        const u=this.values;
        const height=water?0:groundHeight(x,z);
        const sourceHeight=Math.max(height,hitY??height);
        const seed=nextSeed(x,z,sourceHeight,salt);
        let randomState=seed;
        function sample():number{randomState=nextRandom(randomState);return randomState/PRIME;}
        const normal=u.surfaceNormal.value;
        u.airburst.value=airburst?1:0;
        if(water || airburst)normal.set(0,1,0);
        else{
            const delta=3;
            normal.set(terrainHeight(x-delta,z)-terrainHeight(x+delta,z),2*delta,
                terrainHeight(x,z-delta)-terrainHeight(x,z+delta)).normalize();
        }
        const speed=Math.max(.01,Math.hypot(vx,vy,vz));
        const dot=(vx*normal.x+vy*normal.y+vz*normal.z)/speed;
        const incidence=Math.max(0,Math.min(1,-dot));
        const axis=u.along.value;
        axis.set(vx/speed-dot*normal.x,vy/speed-dot*normal.y,vz/speed-dot*normal.z);
        if(axis.lengthSq()<.001){
            const clock=sample()*Math.PI*2;
            axis.set(Math.cos(clock),0,Math.sin(clock));
            axis.addScaledVector(normal,-axis.dot(normal));
        }
        axis.normalize();this.side.crossVectors(normal,axis).normalize();
        u.noiseKey.value.set(17+sample()*133,5+sample()*83,11+sample()*109);
        // x is overall scale, y is incidence cosine, z is lifetime, w selects the profile.
        const scale=(.82+.34*sample()+.11*Math.min(1,speed/420))*(1+.43*u.wreck.value)*burstScale;
        u.shape.value.set(scale,incidence,(.86+.33*sample())*Math.sqrt(burstScale),Math.floor(sample()*3));
        u.rock.value=water?0:Math.max(0,Math.min(1,(1-normal.y)*3.9+Math.max(0,(height-135)/290)));
        this.age=0;this.water=water;u.age.value=0;u.water.value=water?1:0;u.baseHeight.value=height;
        const gap=sourceHeight-height;
        u.surfaceGap.value=gap;
        this.cloud.position.set(x,sourceHeight+.22,z);this.footprint.position.set(x,height+.32,z);
        if(airburst){
            this.mark.clear();this.forest.clear();
            this.cloud.visible=true;this.footprint.visible=false;
            return seed;
        }
        const onWater=water&&gap<1.2;
        const blastRadius=scale*(this.heavy?(onWater?54:85):onWater?(u.wreck.value>.5?23:19):(u.wreck.value>.5?40:31));
        this.forest.breakAt(x,sourceHeight,z,blastRadius,seed);
        const surfaceReach=Math.max(.24,Math.sqrt(Math.max(0,1-gap*gap/(blastRadius*blastRadius))));
        const across=(this.heavy?278:114)*scale*surfaceReach, forward=across*(1+.28*(1-incidence));
        if(water){
            this.mark.clear();
            const pos=this.plane.attributes.position!,uv=this.plane.attributes.uv!;
            for(let i=0;i<pos.count;i++){
                const a=(uv.getX(i)-.5)*forward,b=(uv.getY(i)-.5)*across;
                const dx=axis.x*a+this.side.x*b,dz=axis.z*a+this.side.z*b;
                pos.setXYZ(i,dx,terrainHeight(x+dx,z+dz)-height,dz);
            }
            pos.needsUpdate=true;
        }else this.mark.begin(x,z,axis,this.side,forward,across,u.noiseKey.value,u.shape.value,u.rock.value,this.heavy);
        this.cloud.visible=true;this.footprint.visible=water;
        return seed;
    }
    tick(dt:number):void{
        if(!this.cloud.visible&&!this.footprint.visible&&this.mark.reach===0)return;
        this.age+=dt;this.values.age.value=this.age;
        this.forest.tick(this.age);
        const t=this.age/this.values.shape.value.z;
        const wet=this.water && this.values.surfaceGap.value<1.2 && this.values.wreck.value<.5;
        this.cloud.visible=t<(this.heavy?(wet?5.8:10.7):wet?4.3:8.7);
        this.footprint.visible=this.water && t<(this.heavy?8.6:5.1);
        this.mark.age(t);
    }
    clear():void{this.age=30;this.cloud.visible=false;this.footprint.visible=false;this.mark.clear();this.forest.clear();}
}

const sites:Impact[]=[];
for(let i=0;i<9;i++)sites.push(new Impact());
const crashSite=new Impact(true);
const bombSites:Impact[]=[];
for(let i=0;i<4;i++)bombSites.push(new Impact(false,true));
let cursor=0, bombCursor=0, eventCount=0;
export function strike(x:number,z:number,water:boolean,vx:number=0,vy:number=-1,vz:number=0,hitY?:number,salt=0):void{
    playWorldSound(water ? clips.splash : clips.blast, x, hitY ?? groundHeight(x,z), z, .85, 280);
    sites[cursor].begin(x,z,water,vx,vy,vz,hitY,1,false,salt);cursor=(cursor+1)%sites.length;eventCount++;
}
export function missileAirburst(x:number,y:number,z:number,vx:number,vy:number,vz:number,salt=0):void {
    playWorldSound(clips.blast,x,y,z,.85,280);
    sites[cursor].begin(x,z,false,vx,vy,vz,y,1,true,salt);
    cursor=(cursor+1)%sites.length;
    eventCount++;
}
export function explodeBomb(x:number,y:number,z:number,water:boolean,vx:number,vy:number,vz:number,salt=0):void{
    playWorldSound(water ? clips.splash : clips.bomb, x, y, z, .95, 370);
    bombSites[bombCursor].begin(x,z,water,vx,vy,vz,y,1,false,salt);
    bombCursor=(bombCursor+1)%bombSites.length;
    eventCount++;
}
export function explodeAirframe(x:number,y:number,z:number,heading:number,water:boolean,vx:number,vy:number,vz:number,burstScale=1,salt=0):void{
    playWorldSound(clips.blast, x, y, z, 1, 250);
    const seed=crashSite.begin(x,z,water,vx,vy,vz,y,burstScale,false,salt);
    ejectPanels(x,y,z,heading,seed,crashSite.values.surfaceNormal.value);
}
export function clearStrikes():void{
    for(const spot of sites)spot.clear();
    for(const spot of bombSites)spot.clear();
    crashSite.clear();clearPanels();
}
export function updateStrikes(dt:number):void{
    for(const spot of sites)spot.tick(dt);
    for(const spot of bombSites)spot.tick(dt);
    crashSite.tick(dt);tumblePanels(dt);
}
export function impactSerial():number{return eventCount;}
