import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Mesh, MeshBasicMaterial, Vector3 } from "three";
import { scene } from "clay";
import { groundHeight, terrainHeight } from "./world";

// Ragged panels retain the aircraft's livery as they tumble through the plume.
export function fragment(materialColor:number, underside:number):Mesh {
    const pos:number[]=[],rgb:number[]=[];
    const points=[[-1.18,.06,-1.09],[.74,.16,-.69],[1.07,-.02,.33],[.08,-.15,1.16],[-.64,-.11,.82],[0,-.30,.06]];
    const bright=new Color(materialColor), dark=new Color(underside);
    for(const tri of [[0,1,2],[0,2,3],[0,3,4],[0,5,1],[1,5,2],[2,5,3],[3,5,4],[4,5,0]]){
        const color=tri[1]===5?dark:bright;
        for(const k of tri){const v=points[k];pos.push(v[0],v[1],v[2]);rgb.push(color.r,color.g,color.b);}
    }
    const geo=new BufferGeometry();
    geo.setAttribute("position",new Float32BufferAttribute(pos,3));geo.setAttribute("color",new Float32BufferAttribute(rgb,3));
    return new Mesh(geo,new MeshBasicMaterial({vertexColors:true,side:DoubleSide,toneMapped:false}));
}
class Piece {
    mesh:Mesh;
    vx=0;vy=0;vz=0;
    spin=0;rest=false;
    constructor(index:number){
        const palette=[0xce6149,0xffbb64,0x687786,0xc2c8b9,0x929fa2,0x525968];
        this.mesh=fragment(palette[index%palette.length],index%3===0?0x604647:0x363844);
        const width=index<2?3.5:1.16+((index*13)%19)*.10;
        this.mesh.scale.set(width,.8+width*.3,width*(index%3===0?1.7:.8));
        this.mesh.visible=false;this.mesh.name="Airframe fragment";
        scene.add(this.mesh);
    }
}
const pieces:Piece[]=[];
for(let i=0;i<15;i++)pieces.push(new Piece(i));
let live=false;
export function ejectPanels(x:number,y:number,z:number,heading:number,seed:number,normal:Vector3):void {
    live=true;
    let state=seed;
    function random():number{state=state*48271%2147483647;return state/2147483647;}
    const rotation=random()*6.283;
    for(let i=0;i<pieces.length;i++){
        const p=pieces[i],angle=i*2.39996+rotation+heading+(random()-.5)*.98;
        const spread=27+48*random(), impulse=17+44*random(), slip=6+random()*12;
        p.vx=Math.cos(angle)*spread+Math.sin(heading)*slip+normal.x*impulse;
        p.vz=Math.sin(angle)*spread-Math.cos(heading)*slip+normal.z*impulse;
        p.vy=6+normal.y*impulse;
        const into=p.vx*normal.x+p.vy*normal.y+p.vz*normal.z;
        if(into<3){p.vx+=(3-into)*normal.x;p.vy+=(3-into)*normal.y;p.vz+=(3-into)*normal.z;}
        p.spin=(random()<.5?1:-1)*(2.5+7*random());p.rest=false;
        const dx=Math.cos(angle)*2.2,dz=Math.sin(angle)*2.2;
        p.mesh.position.set(x+dx,Math.max(y+2,groundHeight(x+dx,z+dz)+1),z+dz);
        p.mesh.rotation.set(random()*3.14,random()*3.14,angle);
        p.mesh.visible=true;
    }
}
export function tumblePanels(dt:number):void {
    if(!live)return;
    for(const p of pieces){
        if(p.rest)continue;
        const v=p.mesh.position;
        p.vy-=32*dt;
        v.set(v.x+p.vx*dt,v.y+p.vy*dt,v.z+p.vz*dt);
        p.mesh.rotation.x+=p.spin*dt;p.mesh.rotation.z+=p.spin*.64*dt;
        const floor=groundHeight(v.x,v.z);
        if(v.y>floor+.15)continue;
        if(terrainHeight(v.x,v.z)<=0){p.mesh.visible=false;p.rest=true;continue;}
        v.y=floor+.15;
        if(Math.abs(p.vy)<7){p.rest=true;p.mesh.rotation.x=0;p.mesh.rotation.z=0;}
        else{p.vy=Math.abs(p.vy)*.28;p.vx*=.51;p.vz*=.51;p.spin*=.49;}
    }
}
export function clearPanels():void {
    live=false;
    for(const p of pieces)p.mesh.visible=false;
}
