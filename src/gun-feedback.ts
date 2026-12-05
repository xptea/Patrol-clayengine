import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Quaternion, ShaderMaterial, Vector3 } from "three";
import { scene } from "clay";
import { camera } from "./cameras";
import contactVertex from "./effects/gun-hit.vert?raw";
import contactFragment from "./effects/gun-hit.frag?raw";

// A solid tapered round shares the aircraft depth and antialiasing pass. The
// bright rear face remains visible when a round flies directly away from the eye.
function tracerGeometry():BufferGeometry {
    const vertices:number[]=[], colors:number[]=[], indices:number[]=[];
    const radius=[0,.22,.54,.78,1,.80,0];
    const z=[-1,-.96,-.68,-.22,-.09,-.035,0];
    const paint=[0xff904e,0xffac5a,0xffd48a,0xffefba,0xffffed,0xffffff,0xffffff];
    const sides=12;
    for(let row=0;row<radius.length;row++){
        const shade=new Color(paint[row]);
        for(let i=0;i<sides;i++){
            const angle=i*2*Math.PI/sides;
            vertices.push(radius[row]*Math.cos(angle),radius[row]*Math.sin(angle),z[row]);
            colors.push(shade.r,shade.g,shade.b);
            if(row>0){
                const a=(row-1)*sides+i,b=(row-1)*sides+(i+1)%sides;
                indices.push(a,b,a+sides,b,b+sides,a+sides);
            }
        }
    }
    const shape=new BufferGeometry();
    shape.setAttribute("position",new Float32BufferAttribute(vertices,3));
    shape.setAttribute("color",new Float32BufferAttribute(colors,3));
    shape.setIndex(indices);
    return shape;
}

export const tracerLimit=88;
const tracerPaint=new MeshBasicMaterial({vertexColors:true,toneMapped:false,side:DoubleSide});
export const tracerCapacity=tracerLimit*8;
const tracers=new InstancedMesh(tracerGeometry(),tracerPaint,tracerCapacity);
tracers.name="Gatling tracers";tracers.visible=false;tracers.frustumCulled=false;scene.add(tracers);
const pose=new Matrix4(),right=new Vector3(),up=new Vector3(),direction=new Vector3();
const eyeForward=new Vector3(),toRound=new Vector3();
let tracerCount=0, radiusPerDepth=0;
export function beginTracers():void{
    const height=Math.max(1,window.innerHeight);
    const pixels=Math.min(1.75,Math.max(1.05,height*.00145));
    radiusPerDepth=2*Math.tan(camera.fov*Math.PI/360)*pixels/height;
    camera.getWorldDirection(eyeForward);
    tracers.count=tracerCapacity;tracerCount=0;
}
export function drawTracer(x:number,y:number,z:number,vx:number,vy:number,vz:number,length:number,intensity=1):void{
    direction.set(vx,vy,vz).normalize();
    right.set(direction.z,0,-direction.x);
    if(right.lengthSq()<.000001)right.set(1,0,0);
    right.normalize();up.crossVectors(direction,right);
    const depth=toRound.set(x,y,z).sub(camera.position).dot(eyeForward);
    const radius=Math.max(.045,depth*radiusPerDepth)*Math.sqrt(intensity);
    right.multiplyScalar(radius);up.multiplyScalar(radius);
    direction.multiplyScalar(length*intensity);
    pose.makeBasis(right,up,direction);pose.setPosition(x,y,z);
    tracers.setMatrixAt(tracerCount,pose);tracerCount++;
}
export function finishTracers():void{tracers.count=tracerCount;tracers.visible=tracerCount>0;}

// The mount is a firing and audio origin; only the brief muzzle flash is drawn.
export const muzzle=new Group();
function flashShape():Mesh{
    const positions:number[]=[],colors:number[]=[];
    const amber=new Color(0xffae57),white=new Color(0xfff3b8);
    for(let i=0;i<8;i++){
        const a=i*Math.PI/4,b=a+Math.PI/4;
        const wa=i%2===0?.38:.18,wb=i%2===0?.18:.38;
        positions.push(0,0,-.01,Math.sin(a)*wa,Math.cos(a)*wa,-.51,Math.sin(b)*wb,Math.cos(b)*wb,-.51);
        positions.push(Math.sin(a)*wa,Math.cos(a)*wa,-.51,0,0,-2.38,Math.sin(b)*wb,Math.cos(b)*wb,-.51);
        for(let j=0;j<6;j++){
            const c=(i%3===0||j===4)?amber:white;colors.push(c.r,c.g,c.b);
        }
    }
    const g=new BufferGeometry();g.setAttribute("position",new Float32BufferAttribute(positions,3));
    g.setAttribute("color",new Float32BufferAttribute(colors,3));
    return new Mesh(g,new MeshBasicMaterial({vertexColors:true,side:DoubleSide,toneMapped:false}));
}
export const flash=flashShape();muzzle.add(flash);
muzzle.name="Port gun mount";flash.name="Gatling muzzle flash";
muzzle.visible=false;flash.visible=false;scene.add(muzzle);

// Gun contacts are separate from missile strikes: tiny short-lived flecks, no
// shock ring, no fireball. A single pool covers water, grit and broken foliage.
const contactLimit=16;
const cloudGeom=new BufferGeometry(),corners:number[]=[];
for(let i=0;i<12;i++)for(const c of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]])corners.push(c[0],c[1],i);
cloudGeom.setAttribute("position",new Float32BufferAttribute(corners,3));
const contacts=new InstancedMesh(cloudGeom,new ShaderMaterial({vertexShader:contactVertex,fragmentShader:contactFragment,side:DoubleSide}),contactLimit);
contacts.name="Gatling contacts";contacts.frustumCulled=false;contacts.visible=false;scene.add(contacts);
class Contact {
    age=3;
    type=0;
    salt=0;
    point=new Vector3();
    rotation=new Quaternion();
}
const events:Contact[]=[];
for(let i=0;i<contactLimit;i++)events.push(new Contact());
let contactCursor=0;
const scale=new Vector3(),worldUp=new Vector3(0,1,0);
export function addGunContact(x:number,y:number,z:number,normal:Vector3,kind:number,seed:number):void{
    const e=events[contactCursor];contactCursor=(contactCursor+1)%contactLimit;
    e.age=0;e.type=kind;e.salt=(seed*29%101)/101;
    e.point.set(x,y+.10,z);e.rotation.setFromUnitVectors(worldUp,normal);
}
export function paintGunContacts(dt:number):void{
    contacts.count=contactLimit;let count=0;
    for(const e of events){
        if(e.age>1.22)continue;
        e.age+=dt;
        if(e.age>(e.type===6?.22:e.type>=2?1.22:.66))continue;
        // Local +Y is the contact normal. Positive scale channels carry the
        // medium, elapsed time, and stable per-hit colour/trajectory seed.
        scale.set(1+e.type,1+e.age,1+e.salt);
        pose.compose(e.point,e.rotation,scale);
        contacts.setMatrixAt(count,pose);count++;
    }
    contacts.count=count;contacts.visible=count>0;
}
export function clearGunFeedback():void{
    for(const e of events)e.age=3;
    tracers.visible=false;contacts.visible=false;flash.visible=false;
}
