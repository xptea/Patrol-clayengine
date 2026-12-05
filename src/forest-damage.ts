import { BufferGeometry, DoubleSide, Float32BufferAttribute, InstancedMesh, Matrix4, ShaderMaterial, Vector3 } from "three";
import { scene } from "clay";
import { destroyTrees } from "./world";
import vertex from "./effects/tree-break.vert?raw";
import fragment from "./effects/tree-break.frag?raw";

// Each tree contributes four splintered branches and fourteen leaf clusters.
// Sites share this geometry and need at most one draw for all newly felled trees.
const LIMIT=64;
const brush=new BufferGeometry();
const vertices:number[]=[];
for(let i=0;i<18;i++){
    for(const corner of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]]){
        vertices.push(corner[0],corner[1],i);
    }
}
brush.setAttribute("position",new Float32BufferAttribute(vertices,3));

export class ForestDamage {
    private readonly parameters={age:{value:0},origin:{value:new Vector3()},seed:{value:0},radius:{value:1}};
    private readonly chips=new InstancedMesh(brush,new ShaderMaterial({uniforms:this.parameters,
        vertexShader:vertex,fragmentShader:fragment,side:DoubleSide}),LIMIT);
    private readonly pose=new Matrix4();
    constructor(){
        this.chips.name="Broken branches and foliage";
        this.chips.visible=false;this.chips.frustumCulled=false;scene.add(this.chips);
    }
    breakAt(x:number,y:number,z:number,radius:number,seed:number):void {
        this.parameters.origin.value.set(x,y,z);this.parameters.radius.value=radius;
        this.parameters.age.value=0;this.parameters.seed.value=seed%547;
        this.chips.count=LIMIT;
        let trees=0;
        destroyTrees(x,z,radius,(tx,base,tz,height,tone)=>{
            if(trees>=LIMIT)return;
            // Clay supplies modelMatrix per instance to a custom shader. The
            // translation is the real root. Y and Z scales carry height and hue.
            this.pose.makeScale(1,height,1+tone);
            this.pose.setPosition(tx,base,tz);
            this.chips.setMatrixAt(trees,this.pose);
            trees++;
        },y);
        this.chips.count=trees;this.chips.visible=trees>0;
    }
    tick(age:number):void {
        if(!this.chips.visible)return;
        this.parameters.age.value=age;
        if(age>3.6)this.chips.visible=false;
    }
    clear():void{this.chips.visible=false;}
}
