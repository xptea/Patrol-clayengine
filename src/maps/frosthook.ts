import { BufferGeometry, Color, Float32BufferAttribute, Group, Mesh, Material } from "three";

// A convex cross-section extruded along Z describes each solid. The same
// sections drive rendering and point collision, including gables and piles.
type Section = [number,number];
class Solid {
    constructor(readonly ring:Section[],readonly near:number,readonly far:number,readonly color:number) {}
}
const solids:Solid[]=[];
function slab(x:number,z:number,w:number,d:number,bottom:number,top:number,color:number):void {
    solids.push(new Solid([[x-w/2,bottom],[x+w/2,bottom],[x+w/2,top],[x-w/2,top]],z-d/2,z+d/2,color));
}
function shed(x:number,z:number,w:number,d:number,height:number,paint:number):void {
    slab(x,z,w,d,6.7,7+height,paint);
    const eave=7+height;
    solids.push(new Solid([[x-w*.55,eave],[x+w*.55,eave],[x,eave+w*.28]],z-d*.52,z+d*.52,0xe1e6ed));
    slab(x,z+d*.5,5,.45,7,13,0x403e48);
    for(let i=-1;i<=1;i++) slab(x-w*.5,z+i*d*.3,.55,3.6,9.5,12.2,0xacc6c9);
}
function port():void {
    const wood=0x946f52;
    for(let i=0;i<4;i++){
        const z=598+i*83;
        const length=85+(i%2)*30;
        slab(1374-length/2,z,length,9,5,7,wood);
        for(let j=0;j<length;j+=20){
            for(let side=-1;side<=1;side+=2) slab(1379-j-11,z+side*3,2,2,-17,5,0x594b43);
        }
        shed(1395+(i%2)*12,z,23,32,12,i===1?0xb56b45:0xad4035);
        // Trawlers alongside alternate fingers. The flare leaves water open under the gunwales.
        if(i%2===0){
            const bx=1312,bz=z+12;
            solids.push(new Solid([[bx-10,1],[bx+10,1],[bx+14,5],[bx-13,5]],bz-3.5,bz+3.5,0x414d59));
            slab(bx+3,bz,9,6,5,10,0xd5c2a0);
            slab(bx-4,bz,1,1,5,19,wood);
        }
    }
    slab(1378,730,12,305,6,7.4,wood);
    shed(1450,560,32,50,15,0x9e4539);
    shed(1460,930,26,43,12,0xac5e40);
    shed(1532,873,42,56,15,0x697986);
    slab(1478,690,12,12,7,26,0xe3d4b7);
    slab(1478,690,15,15,26,31,0x526471);
    slab(1478,690,17,17,31,33,0xa84c3a);
    runwayStart=solids.length;
    slab(1630,782,48,640,6.9,7.4,0x545762);
    for(let i=0;i<9;i++) slab(1630,553+i*57,1.7,20,7.4,7.55,0xf2ecdc);
    for(let i=0;i<6;i++){
        slab(1614+i*6.4,480,2.8,22,7.4,7.55,0xf2ecdc);
        slab(1614+i*6.4,1084,2.8,22,7.4,7.55,0xf2ecdc);
    }
}
let runwayStart=0;
port();

export function landmarkHit(x:number,y:number,z:number):boolean {
    if(x<1240 || x>1660 || z<450 || z>1110 || y>34 || y < -17) return false;
    for(const s of solids){
        if(z<s.near || z>s.far) continue;
        let inside=true;
        for(let i=0;i<s.ring.length;i++){
            const a=s.ring[i],b=s.ring[(i+1)%s.ring.length];
            if((b[0]-a[0])*(y-a[1]) < (b[1]-a[1])*(x-a[0])) { inside=false; break; }
        }
        if(inside) return true;
    }
    return false;
}

export function landmarks(material:Material):Group {
    const pos:number[]=[], rgb:number[]=[];
    function vertex(p:Section,z:number,c:Color,shade:number):void {
        pos.push(p[0],p[1],z);
        rgb.push(c.r*shade,c.g*shade,c.b*shade);
    }
    // Runway paint is resolved with the terrain. Keep its slabs for contact.
    for(let i=0;i<runwayStart;i++){
        const s=solids[i];
        const c=new Color(s.color), ring=s.ring;
        for(let i=1;i<ring.length-1;i++){
            vertex(ring[0],s.near,c,.76); vertex(ring[i+1],s.near,c,.76); vertex(ring[i],s.near,c,.76);
            vertex(ring[0],s.far,c,.91); vertex(ring[i],s.far,c,.91); vertex(ring[i+1],s.far,c,.91);
        }
        for(let i=0;i<ring.length;i++){
            const a=ring[i],b=ring[(i+1)%ring.length];
            const shade=b[0]<a[0] ? (b[1]>a[1]?.80:1) : (b[1]>a[1]?.70:.85);
            vertex(a,s.near,c,shade);vertex(b,s.near,c,shade);vertex(b,s.far,c,shade);
            vertex(b,s.far,c,shade);vertex(a,s.far,c,shade);vertex(a,s.near,c,shade);
        }
    }
    const geo=new BufferGeometry();
    geo.setAttribute("position",new Float32BufferAttribute(pos,3));
    geo.setAttribute("color",new Float32BufferAttribute(rgb,3));
    const group=new Group();
    geo.computeVertexNormals();
    const mesh=new Mesh(geo,material);
    mesh.layers.set(1);
    group.add(mesh);
    return group;
}
