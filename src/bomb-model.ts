import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Mesh, MeshBasicMaterial } from "three";

type Point = [number,number,number];
const material=new MeshBasicMaterial({vertexColors:true,side:DoubleSide,toneMapped:false});
const palette=new Map<number,Color>();
class Faces {
    points:number[]=[];
    colors:number[]=[];
    face(points:Point[],hex:number):void {
        let c=palette.get(hex);
        if(c===undefined){c=new Color(hex);palette.set(hex,c);}
        for(let i=1;i<points.length-1;i++){
            for(const p of [points[0],points[i],points[i+1]]){
                this.points.push(p[0],p[1],p[2]);this.colors.push(c.r,c.g,c.b);
            }
        }
    }
    mesh():Mesh {
        const g=new BufferGeometry();
        g.setAttribute("position",new Float32BufferAttribute(this.points,3));
        g.setAttribute("color",new Float32BufferAttribute(this.colors,3));
        return new Mesh(g,material);
    }
}

// A broad olive shell, brass band and blunt capped nose. A square frame joins
// the four cropped fins at the tail, leaving the top and sides visibly open.
export function makeBomb():Mesh {
    const faces=new Faces();
    const olive=[0xb3b090,0x999c75,0x7c8466,0x626e60,0x46565a,0x35454d,0x414e4b,0x68745b,0x8d956d,0xaab28a];
    const brass=[0xffe2a0,0xf5c46f,0xe9ad59,0xd7974e,0xb67e46,0x966846,0xa57847,0xc48b45,0xf5c67a,0xffdfa0];
    const iron=[0x879395,0x748587,0x627278,0x505e67,0x3e4c57,0x293945,0x3b4850,0x5c6869,0x818c87,0xa2a99a];
    const bands=[
        [-3.76,.12],[-3.58,.31],[-3.46,.31],[-3.30,.57],[-2.91,.85],[-2.58,.98],
        [-2.47,1.01],[-2.13,1.08],[-2.04,1.09],[-1.35,1.15],[.64,1.16],
        [1.16,1.08],[1.23,1.06],[1.37,1.03],[2.03,.82],[2.77,.45],[3.57,.29]
    ];
    function ring(r:number,z:number,j:number):Point {
        const angle=(j+.5)*Math.PI/5;
        return [Math.sin(angle)*r,Math.cos(angle)*r,z];
    }
    for(let i=1;i<bands.length;i++){
        const a=bands[i-1],b=bands[i];
        const tones=i<3||i===6||i===8||i===12||i===13||i===16?iron:i===7?brass:olive;
        for(let j=0;j<10;j++)
            faces.face([ring(a[1],a[0],j),ring(a[1],a[0],j+1),ring(b[1],b[0],j+1),ring(b[1],b[0],j)],tones[j]);
    }
    for(let j=0;j<10;j++){
        faces.face([[0,0,-3.76],ring(.12,-3.76,j),ring(.12,-3.76,j+1)],0xddd2aa);
        faces.face([[0,0,3.57],ring(.29,3.57,j),ring(.29,3.57,j+1)],0x4a5758);
    }
    for(let j=0;j<4;j++){
        const a=(j+.5)*Math.PI*.5,cx=Math.cos(a),cy=Math.sin(a);
        function fin(r:number,z:number):Point{return [cx*r,cy*r,z];}
        // The brass leading edge and olive panel share a seam on the fin.
        const innerSeam=fin(.656,2.15),outerSeam=fin(1.486,2.968);
        faces.face([fin(.76,1.81),fin(1.48,2.76),outerSeam,innerSeam],0xcf9a57);
        faces.face([innerSeam,outerSeam,fin(1.51,3.80),fin(.24,3.51)],j%2===0?0x647463:0x879171);
    }
    const corner=1.07;
    const corners=[[-corner,-corner],[corner,-corner],[corner,corner],[-corner,corner]];
    for(let i=0;i<4;i++){
        const a=corners[i],b=corners[(i+1)%4];
        faces.face([[a[0],a[1],3.34],[b[0],b[1],3.34],[b[0],b[1],3.78],[a[0],a[1],3.78]],i===2?0xc9a267:i===0?0x715e4e:0x977c55);
        const k=.89;
        faces.face([[a[0],a[1],3.78],[b[0],b[1],3.78],[b[0]*k,b[1]*k,3.78],[a[0]*k,a[1]*k,3.78]],0xcfaa6f);
    }
    // The three pale diagonal inspection marks follow the broad flat side.
    for(const side of [-1,1])for(let j=0;j<3;j++){
        const z=-1.27+j*.27,x=side*1.167;
        faces.face([[x,-.15,z],[x,-.15,z+.13],[x,.15,z+.30],[x,.15,z+.17]],0xe1d6a2);
    }
    return faces.mesh();
}

export function makeBombCradle():Mesh {
    const f=new Faces();
    for(const z of [-1.38,1.14])for(const side of [-1,1]){
        const upper=side*.37,lower=side*.61,inner=lower-side*.15;
        const a:Point=[upper,-.68,z],b:Point=[upper,-.68,z+.48],
              c:Point=[lower,-1.34,z+.40],d:Point=[lower,-1.34,z+.11];
        f.face([a,b,c,d],side<0?0xa2a99d:0x718087);
        f.face([a,d,[inner,-1.34,z+.11],[upper-side*.15,-.68,z]],0x4d5961);
        f.face([d,c,[inner,-1.34,z+.40],[inner,-1.34,z+.11]],0x303f49);
    }
    return f.mesh();
}
