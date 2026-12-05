import { BufferGeometry, Color, Float32BufferAttribute, Group, Mesh, Material, Vector3 } from "three";
import { gateZ, railX, railZ, westEnd, eastEnd, railHeight } from "./terrain/redmesa";

// Polygon rings describe both the mesh and its solid cross-section in each YZ slice.
const gateX = [-350,-285,-222,-174,-133,-85,-30,30,88,142,188,238,304,366];
const sole = [30,17,16,32,103,150,169,171,149,103,39,17,19,32];
const crest = [36,82,157,203,222,225,229,224,217,210,182,135,76,38];
const breadth = [19,88,97,84,66,55,52,49,56,69,88,101,69,17];
const sweep = [-19,-13,-6,0,3,8,12,15,17,23,25,33,43,52];
// Convex octagonal profile, winding around the face, cap and soffit.
const profileZ = [-0.68,-1,-0.87,-0.60,0.60,0.94,1,0.64];
const profileY = [0,0.20,0.76,1,1,0.72,0.22,0];
function archVertex(i:number,k:number):Vector3 {
    return new Vector3(gateX[i],sole[i] + (crest[i]-sole[i])*profileY[k],gateZ+sweep[i]+breadth[i]*profileZ[k]);
}

class Faces {
    positions:number[] = [];
    colors:number[] = [];
    triangle(a:Vector3,b:Vector3,c:Vector3,color:number):void {
        const ink = new Color(color);
        this.positions.push(a.x,a.y,a.z,b.x,b.y,b.z,c.x,c.y,c.z);
        for (let k=0;k<3;k++) this.colors.push(ink.r,ink.g,ink.b);
    }
    quad(a:Vector3,b:Vector3,c:Vector3,d:Vector3,color:number):void {
        this.triangle(a,b,c,color);
        this.triangle(a,c,d,color);
    }
    mesh(name:string,material:Material):Mesh {
        const geometry = new BufferGeometry();
        geometry.setAttribute("position",new Float32BufferAttribute(this.positions,3));
        geometry.setAttribute("color",new Float32BufferAttribute(this.colors,3));
        geometry.computeVertexNormals();
        const mesh = new Mesh(geometry,material);
        mesh.layers.set(1);
        mesh.name = name;
        return mesh;
    }
}
function archMesh(material:Material):Mesh {
    const vertices:number[]=[], indices:number[]=[];
    for(let i=0;i<gateX.length;i++) {
        for(let k=0;k<8;k++) {
            const v=archVertex(i,k);
            vertices.push(v.x,v.y,v.z);
            if(i===gateX.length-1) continue;
            const a=i*8+k,b=i*8+(k+1)%8;
            indices.push(a,a+8,b+8,a,b+8,b);
        }
    }
    for(let k=1;k<7;k++){
        const end=(gateX.length-1)*8;
        indices.push(0,k+1,k,end,end+k,end+k+1);
    }
    const geometry=new BufferGeometry();
    geometry.setAttribute("position",new Float32BufferAttribute(vertices,3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const arch=new Mesh(geometry,material);
    arch.name="Sandstone entrance arch";
    arch.layers.set(1);
    return arch;
}

class Member {
    constructor(readonly x:number,readonly y:number,readonly z:number,
        readonly length:number,readonly height:number,readonly depth:number,
        readonly cos:number,readonly sin:number,readonly color:number) {}
    corner(i:number):Vector3 {
        const u = ((i&1)-0.5)*this.length;
        const v = (((i>>1)&1)-0.5)*this.height;
        return new Vector3(this.x+this.cos*u-this.sin*v,this.y+this.sin*u+this.cos*v,
            this.z+(((i>>2)&1)-0.5)*this.depth);
    }
    hit(x:number,y:number,z:number):boolean {
        const dx=x-this.x, dy=y-this.y;
        return Math.abs(z-this.z)<=this.depth/2 && Math.abs(dx*this.cos+dy*this.sin)<=this.length/2
            && Math.abs(dy*this.cos-dx*this.sin)<=this.height/2;
    }
}
const members:Member[]=[];
function beam(x0:number,y0:number,x1:number,y1:number,z:number,h:number,d:number,color:number):void {
    const dx=x1-x0, dy=y1-y0, len=Math.sqrt(dx*dx+dy*dy);
    members.push(new Member(railX+(x0+x1)/2,(y0+y1)/2,railZ+z,len,h,d,dx/len,dy/len,color));
}
function buildRail():void {
    const west=railHeight(westEnd), east=railHeight(eastEnd);
    beam(westEnd,west,eastEnd,east,0,7,24,0x684f47);
    for(const side of [-1,1]) {
        beam(westEnd,west+4,eastEnd,east+4,side*5,2,1.6,0xb09983);
        const z=side*10;
        beam(westEnd,west-7,eastEnd,east-7,z,8,6,0x493d40);
        for(let i=-3;i<=3;i++) {
            const x=i*139-26;
            // Open battered trestle bents with braced stories.
            beam(x-41,17,x-15,railHeight(x-15)-10,z,7,7,0x594746);
            beam(x+41,17,x+15,railHeight(x+15)-10,z,7,7,0x594746);
            for(let j=0;j<5;j++) {
                const y=17+j*73;
                const w=41-j*5.2;
                beam(x-w,y,x+w,y,z,4.5,5,0x775647);
                beam(x-w,y,x+w-5.2,y+73,z,4,4,0x745347);
                beam(x+w,y,x-w+5.2,y+73,z,4,4,0x574347);
            }
        }
    }
}
buildRail();

export function landmarks(material:Material,railMaterial:Material):Group {
    const group=new Group();
    group.add(archMesh(material));
    const faces=new Faces();
    for(const m of members) {
        const p:Vector3[]=[];
        for(let i=0;i<8;i++) p.push(m.corner(i));
        faces.quad(p[0],p[1],p[3],p[2],m.color);
        faces.quad(p[4],p[5],p[7],p[6],m.color);
        faces.quad(p[0],p[4],p[6],p[2],m.color);
        faces.quad(p[1],p[5],p[7],p[3],m.color);
        faces.quad(p[0],p[1],p[5],p[4],m.color);
        faces.quad(p[2],p[3],p[7],p[6],m.color);
    }
    group.add(faces.mesh("Rail bridge over the joined washes",railMaterial));
    return group;
}

export function landmarkHit(x:number,y:number,z:number):boolean {
    if(Math.abs(z-railZ)<=14 && x>=railX+westEnd && x<=railX+eastEnd && y>=10 && y<=railHeight(x-railX)+6) {
        for(const m of members) if(m.hit(x,y,z)) return true;
    }
    if(x<gateX[0] || x>gateX[gateX.length-1] || Math.abs(z-gateZ)>150 || y<15 || y>229) return false;
    let i=0;
    while(x>gateX[i+1]) i++;
    const t=(x-gateX[i])/(gateX[i+1]-gateX[i]);
    // Intersect the actual two triangles of every ring face with the X slice.
    // The diagonal gives an extra point when adjoining profiles differ in aspect.
    let inside=false;
    for(let k=0;k<8;k++) {
        const n=(k+1)%8;
        const a=archVertex(i,k), b=archVertex(i+1,k), c=archVertex(i+1,n), d=archVertex(i,n);
        const mz=a.z+t*(c.z-a.z), my=a.y+t*(c.y-a.y);
        const az=a.z+t*(b.z-a.z), ay=a.y+t*(b.y-a.y);
        const dz=d.z+t*(c.z-d.z), dy=d.y+t*(c.y-d.y);
        if((ay>y)!==(my>y) && z<az+(mz-az)*(y-ay)/(my-ay)) inside=!inside;
        if((my>y)!==(dy>y) && z<mz+(dz-mz)*(y-my)/(dy-my)) inside=!inside;
    }
    return inside;
}
