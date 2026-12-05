import { DataTexture, FloatType, NearestFilter, RGBAFormat, Vector3, Vector4 } from "three";

// Four RGBA texels describe each pooled land impact. Rows are ordered from oldest to newest.
const groundMarkCapacity=14;
const marks:GroundMark[]=[];
const pixels=new Float32Array(groundMarkCapacity*16);
const texture=new DataTexture(pixels,4,groundMarkCapacity,RGBAFormat,FloatType);
texture.minFilter=NearestFilter;texture.magFilter=NearestFilter;texture.flipY=false;
texture.needsUpdate=true;
export const groundMarkMap={value:texture},groundMarkCount={value:0};
export const groundMarkBounds={value:new Vector4()};
let dirty=false;

export class GroundMark {
    readonly row=new Float32Array(16);
    reach=0;
    begin(x:number,z:number,axis:Vector3,side:Vector3,forward:number,across:number,
          key:Vector3,shape:Vector4,rock:number,heavy:boolean):void {
        this.clear();
        // Invert the projection of the impact's two tangent axes onto the XZ plane.
        const det=axis.x*side.z-axis.z*side.x;
        this.row.set([x,z,2*side.z/(forward*det),-2*side.x/(forward*det),
            -2*axis.z/(across*det),2*axis.x/(across*det),0,shape.w,
            key.x,key.y,key.z,1-shape.y,rock,heavy?1:0,0,0]);
        this.reach=.5*Math.hypot(forward,across);
        marks.push(this);dirty=true;
    }
    age(time:number):void {
        if(this.reach===0)return;
        if(time>=(this.row[13]>.5?25:17)){this.clear();return;}
        this.row[6]=time;dirty=true;
    }
    clear():void {
        if(this.reach===0)return;
        marks.splice(marks.indexOf(this),1);this.reach=0;dirty=true;
    }
}

export function syncGroundMarks():void {
    if(!dirty)return;
    let minX=Infinity,minZ=Infinity,maxX=-Infinity,maxZ=-Infinity;
    for(let i=0;i<marks.length;i++){
        const mark=marks[i],r=mark.reach,x=mark.row[0],z=mark.row[1];
        pixels.set(mark.row,i*16);
        minX=Math.min(minX,x-r);minZ=Math.min(minZ,z-r);
        maxX=Math.max(maxX,x+r);maxZ=Math.max(maxZ,z+r);
    }
    groundMarkCount.value=marks.length;
    if(marks.length){
        groundMarkBounds.value.set(minX,minZ,maxX,maxZ);
        texture.needsUpdate=true;
    }
    dirty=false;
}
