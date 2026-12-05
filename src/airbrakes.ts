import { CylinderGeometry, Group, Mesh, MeshBasicMaterial, Vector3 } from "three";
import { Panels, p } from "./airframe";
import type { Point } from "./airframe";

// Door and piston use the same local hinge. The cylinder's fixed end sits inside
// the airframe and its rod follows the door attachment throughout deployment.
class BrakeDoor {
    readonly mount=new Group();
    readonly hinge=new Group();
    readonly rod:Mesh;
    private readonly direction=new Vector3();
    private readonly up=new Vector3(0,1,0);
    constructor(name:string,x:number,y:number,z:number,width:number,readonly length:number,
        readonly angle:number,color:number,inside:number,private readonly flush=false){
        this.mount.position.set(x,y,z);this.hinge.name=name;this.mount.add(this.hinge);
        const contour=[[-.45,0],[.45,0],[.5,.14],[.45,.85],[.30,1],[-.34,1],[-.5,.81],[-.5,.13]];
        const skin=new Panels(),face:Point[]=[],back:Point[]=[];
        const sign=angle>0?-1:1;
        for(const v of contour){
            face.push(p(v[0]*width,.035*sign,v[1]*length));
            back.push(p(v[0]*width,-.025*sign,v[1]*length));
        }
        skin.face(face,color);skin.face(back,inside);
        for(let i=0;i<face.length;i++){
            const k=(i+1)%face.length;skin.face([face[i],face[k],back[k],back[i]],0x656264);
        }
        for(const side of [-1,1]){
            const x0=side*.29*width;
            skin.face([p(x0,-.027*sign,.13*length),p(x0+.045,-.027*sign,.13*length),
                p(x0+.045,-.10*sign,.79*length),p(x0,-.10*sign,.79*length)],0x777574);
        }
        this.hinge.add(skin.mesh());
        this.rod=new Mesh(new CylinderGeometry(.036,.045,1,8),new MeshBasicMaterial({color:0xbab5a5}));
        this.mount.add(this.rod);
        this.pose(0);
    }
    pose(amount:number):void {
        const a=this.angle*amount;
        this.hinge.rotation.x=a;
        if(this.flush)this.mount.visible=amount>.015;
        this.rod.visible=amount>.04;
        if(!this.rod.visible)return;
        const anchorY=this.angle>0?.12:-.12, anchorZ=this.length*.27;
        const y=-Math.sin(a)*this.length*.68,z=Math.cos(a)*this.length*.68;
        this.direction.set(0,y-anchorY,z-anchorZ);
        this.rod.position.set(0,(anchorY+y)*.5,(anchorZ+z)*.5);
        this.rod.scale.y=this.direction.length();
        this.rod.quaternion.setFromUnitVectors(this.up,this.direction.normalize());
    }
}

export class Airbrakes {
    readonly root=new Group();
    private readonly doors:BrakeDoor[]=[];
    constructor(index:number){
        if(index===1){
            this.doors.push(new BrakeDoor("Ventral airbrake",0,-1.17,-6.35,1.15,2.02,.99,0xd6cbbd,0x995247));
        }else for(const side of [-1,1]){
            const label=side<0?"Port ":"Starboard ";
            if(index===0){
                this.doors.push(new BrakeDoor(label+"underwing airbrake",side*2.65,-.24,1.02,1.12,1.62,1.03,0xa7a89f,0x9a554a));
            }else if(index===3){
                const door=new BrakeDoor(label+"dorsal airbrake",side*1.17,.64,2.14,.66,1.73,-.95,0x7882a1,0x6e6771,true);
                this.doors.push(door);
            }
        }
        for(const door of this.doors)this.root.add(door.mount);
    }
    pose(amount:number):void {for(const door of this.doors)door.pose(amount);}
}
