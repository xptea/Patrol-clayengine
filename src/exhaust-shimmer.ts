import { BufferGeometry, DepthTexture, Float32BufferAttribute, Group, Mesh, ShaderMaterial, Texture, Vector2 } from "three";
import vertex from "./effects/exhaust.vert?raw";
import fragment from "./effects/exhaust.frag?raw";

export const exhaustFlows=new Group();
export const exhaustState={value:new Vector2()};

// Each tapered tube bounds the patch of scenery refracted by one engine.
// The gently bulging cross sections keep the moving wake off the rest of the frame.
function heatVolume():BufferGeometry {
    const z=[0,.16,.43,.66,.84,1],radius=[.18,.61,.90,1,.78,.015];
    const vertices:number[]=[],normals:number[]=[],indices:number[]=[];
    const sides=12;
    for(let row=0;row<z.length;row++){
        const lo=Math.max(0,row-1),hi=Math.min(z.length-1,row+1);
        const slope=(radius[hi]-radius[lo])/(z[hi]-z[lo]);
        for(let i=0;i<sides;i++){
            const a=Math.PI*2*i/sides,x=Math.cos(a),y=Math.sin(a);
            vertices.push(x*radius[row],y*radius[row],z[row]);normals.push(x,y,-slope);
            if(row===0)continue;
            const k=(row-1)*sides+i,next=(row-1)*sides+(i+1)%sides;
            indices.push(k,next,next+sides,k,next+sides,k+sides);
        }
    }
    const g=new BufferGeometry();
    g.setAttribute("position",new Float32BufferAttribute(vertices,3));
    g.setAttribute("normal",new Float32BufferAttribute(normals,3));g.setIndex(indices);
    return g;
}

export function installExhaustShimmer(color:Texture,depth:DepthTexture,pixels:Vector2,backdropPixels:Vector2=pixels):void {
    const geometry=heatVolume();
    for(const side of [-1,1]){
        const volume=new Mesh(geometry,new ShaderMaterial({
            uniforms:{sceneColor:{value:color},sceneDepth:{value:depth},pixels:{value:pixels},
                backdropPixels:{value:backdropPixels},engine:{value:side},flow:exhaustState},
            vertexShader:vertex,fragmentShader:fragment,depthTest:true,depthWrite:false
        }));
        volume.position.set(side*1.17,-.09,7.48);
        volume.name=side<0?"Port exhaust shimmer":"Starboard exhaust shimmer";
        volume.renderOrder=-99;volume.frustumCulled=false;volume.layers.set(2);exhaustFlows.add(volume);
    }
}
