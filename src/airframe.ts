import { canopyGlazing } from "./canopy-glass";
import { assets } from "clay";
import { BoxGeometry, BufferGeometry, Color, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, ShaderMaterial, SRGBColorSpace, Vector2, Vector3 } from "three";

// The airframe is drawn as one batch of faceted, hand-coloured panels.
// Coordinates are metres, port is -X and the pointed nose is -Z.
export type Point = [number, number, number];
export function p(x: number, y: number, z: number): Point { return [x, y, z]; }
const ink = 0x272b38, deep = 0x36404c, slate = 0x596473, mid = 0x859398;
const skin = 0xb6c2bc, light = 0xe1dfc6;
const colors = new Map<number, Color>();
// Negative tints modulate the camouflage map. Solid colours sample its white swatch.
const livery = assets.texture("assets/graphics/phantom-camouflage.png");
livery.colorSpace = SRGBColorSpace;
const paint = new MeshBasicMaterial({map: livery, vertexColors: true, side: DoubleSide, toneMapped: false});
const pixelSize = {value: new Vector2(2 / 610, 2 / 340)};
const outline = new ShaderMaterial({
    side: DoubleSide, uniforms: {pixelSize},
    vertexShader: `uniform vec2 pixelSize;
        void main() { vec4 v=projectionMatrix*modelViewMatrix*vec4(position,1.);
        v.xy += uv * pixelSize * v.w; v.z *= .7; gl_Position=v; }`,
    fragmentShader: `void main(){gl_FragColor=vec4(.020,.023,.038,1.);
        #include <colorspace_fragment>
        }`
});

export function setInkResolution(width: number, height: number): void {
    pixelSize.value.set(2 / width, 2 / height);
}

export class Panels {
    pos: number[] = [];
    rgb: number[] = [];
    uv: number[] = [];
    tri(a: Point, b: Point, c: Point, tint: number): void {
        let shade = colors.get(tint);
        if (shade === undefined) { shade = new Color(Math.abs(tint)); colors.set(tint, shade); }
        for (const v of [a,b,c]) {
            this.pos.push(v[0],v[1],v[2]);
            this.rgb.push(shade.r,shade.g,shade.b);
            if (tint < 0) this.uv.push(.5+(v[0]+v[1]*1.2)/22, .5+(v[2]-.45*v[1])/23);
            else this.uv.push(.02,.02);
        }
    }
    face(vertices: Point[], color: number): void {
        for (let i = 1; i + 1 < vertices.length; i++) this.tri(vertices[0], vertices[i], vertices[i+1], color);
    }
    mesh(): Mesh {
        const geom = new BufferGeometry();
        geom.setAttribute("position", new Float32BufferAttribute(this.pos, 3));
        geom.setAttribute("uv", new Float32BufferAttribute(this.uv, 2));
        geom.setAttribute("color", new Float32BufferAttribute(this.rgb, 3));
        geom.computeVertexNormals();
        return new Mesh(geom, paint);
    }
    inkMesh(): Mesh {
        const vertices:number[]=[], offsets:number[]=[];
        const directions: number[][]=[[1,0],[-1,0],[0,1],[0,-1]];
        for(const d of directions){
            for(let i=0;i<this.pos.length;i+=3){
                vertices.push(this.pos[i], this.pos[i+1], this.pos[i+2]);
                offsets.push(d[0],d[1]);
            }
        }
        const geom=new BufferGeometry();
        geom.setAttribute("position", new Float32BufferAttribute(vertices,3));
        geom.setAttribute("uv",new Float32BufferAttribute(offsets,2));
        return new Mesh(geom,outline);
    }
}

// Split painted triangles at the hinge once, keeping the outline and markings
// on the same moving panel as the skin beneath them.
export class PanelSeam extends Panels {
    constructor(readonly fixed: Panels, readonly moving: Panels, readonly distance: (v: Point) => number) { super(); }
    tri(a: Point, b: Point, c: Point, tint: number): void {
        const front: Point[] = [], back: Point[] = [];
        let prev = c, prior = this.distance(c);
        for (const v of [a,b,c]) {
            const d = this.distance(v);
            if (prior*d < 0) {
                const t = prior/(prior-d);
                const cut = p(prev[0]+(v[0]-prev[0])*t,prev[1]+(v[1]-prev[1])*t,prev[2]+(v[2]-prev[2])*t);
                front.push(cut); back.push(cut);
            }
            if (d <= 0) front.push(v);
            if (d >= 0) back.push(v);
            prev = v; prior = d;
        }
        this.fixed.face(front,tint);
        this.moving.face(back,tint);
    }
}

export type Section = {z:number, x:number, y:number, w:number, h:number};
export function section(z:number, x:number, y:number, w:number, h:number):Section{return {z,x,y,w,h};}
function ringVertex(r:Section,i:number,n:number):Point {
    const angle=(i+.5)*2*Math.PI/n;
    return p(r.x+Math.sin(angle)*r.w,r.y+Math.cos(angle)*r.h,r.z);
}
export function connectRing(b:Panels,a:Section,c:Section,facets:number,swatch:number[]):void {
    for(let i=0;i<facets;i++){
        b.face([ringVertex(a,i,facets),ringVertex(a,i+1,facets),ringVertex(c,i+1,facets),ringVertex(c,i,facets)],swatch[i%swatch.length]);
    }
}
export function closeRing(b:Panels,r:Section,facets:number,tint:number):void {
    for(let i=0;i<facets;i++)b.tri(p(r.x,r.y,r.z),ringVertex(r,i,facets),ringVertex(r,i+1,facets),tint);
}
const darkMetal = [slate,deep,ink,ink,deep,slate,mid,mid];
const topcoat = -0xffffff, sunward = -0xeeeeea, sidecoat = -0xcacbc7;
const belly = 0xa9a9a2;
const camouflage = [sunward,sidecoat,0x929490,belly,0x979994,sidecoat,sunward,topcoat];

export function insignia(b:Panels, radius:number, place:(u:number,v:number,lift:number)=>Point):void {
    const blue=0x233341, white=0xf3f0dd;
    function bar(width:number,height:number,lift:number,tint:number):void {
        b.face([place(-width,-height,lift),place(width,-height,lift),
            place(width,height,lift),place(-width,height,lift)],tint);
    }
    const r=radius;
    bar(2.05*r,.38*r,.012,blue);
    bar(1.94*r,.25*r,.017,white);
    bar(1.94*r,.085*r,.022,0xae4436);
    const disc:Point[]=[];
    for(let i=0;i<24;i++){
        const a=i*Math.PI/12;
        disc.push(place(r*Math.sin(a),r*Math.cos(a),.027));
    }
    b.face(disc,blue);
    for(let i=0;i<10;i++){
        const a=i*Math.PI/5, c=(i+1)*Math.PI/5;
        const ra=i%2===0?.92*r:.36*r, rc=i%2===0?.36*r:.92*r;
        b.tri(place(0,0,.034),place(Math.sin(a)*ra,Math.cos(a)*ra,.034),
            place(Math.sin(c)*rc,Math.cos(c)*rc,.034),white);
    }
}

function addCanopy(b:Panels):Mesh {
    // Each hood shares a sill with the windshield and the rear fairing.
    const hoops=[
        section(-7.0,0,.62,.43,.08), section(-5.55,0,.80,.76,.59),
        section(-5.46,0,.81,.77,.61), section(-4.80,0,.86,.82,.68),
        section(-3.73,0,.89,.83,.70), section(-3.61,0,.90,.83,.70),
        section(-2.70,0,.92,.82,.66), section(-1.85,0,.95,.76,.54),
        section(-1.73,0,.95,.75,.52), section(-.65,0,1.0,.56,.22),
        section(.15,0,.99,.38,.12)
    ];
    const facets=16, stride=facets+1;
    function arch(r:Section,i:number):Point {
        const a=i*Math.PI/facets;
        return p(Math.cos(a)*r.w,r.y+Math.sin(a)*r.h,r.z);
    }
    const positions:number[]=[],indices:number[]=[];
    for(const hoop of hoops){
        for(let i=0;i<=facets;i++){
            const v=arch(hoop,i);
            positions.push(v[0],v[1],v[2]);
        }
    }
    const frame=[sidecoat,0x9d8d64,0xad9970,0xc0ab81,0xc0ab81,0xad9970,0x998c65,sidecoat];
    for(let j=1;j<hoops.length;j++){
        const a=hoops[j-1], c=hoops[j];
        const band=j===2 || j===5 || j===8, fairing=j>=9;
        for(let i=0;i<facets;i++){
            if(band || fairing){
                b.face([arch(a,i),arch(a,i+1),arch(c,i+1),arch(c,i)],fairing?sunward:frame[Math.floor(i/2)]);
            }else{
                const v=(j-1)*stride+i;
                indices.push(v,v+1,v+stride+1,v,v+stride+1,v+stride);
            }
        }
        for(const sign of [-1,1]){
            const a0=p(sign*a.w,a.y,a.z),c0=p(sign*c.w,c.y,c.z);
            b.face([a0,c0,p(sign*c.w,c.y-.10,c.z),p(sign*a.w,a.y-.10,a.z)],0x827955);
        }
    }
    return canopyGlazing(positions,indices);
}

// Sixteen matched stations around the duct let the boxy shoulder blend into
// the circular exhaust without a step between two independently capped meshes.
const ductSection=[
    [1.52,.85],[1.78,.85],[1.96,.79],[2.03,.63],
    [2.045,.055],[2.06,-.52],[1.99,-.68],[1.87,-.77],
    [1.52,-.79],[1.22,-.78],[1.04,-.72],[.99,-.55],
    [.98,.04],[.98,.61],[1.04,.76],[1.21,.83]
];
const ductPaint=[topcoat,topcoat,sunward,sidecoat,sidecoat,-0xbcbcb8,0xa8a8a1,belly,
    belly,0x9b9c94,0x898c84,deep,deep,sidecoat,sunward,topcoat];

function addDuct(b:Panels,s:number):void {
    function body(i:number,z:number):Point {
        const v=ductSection[i];return p(s*v[0],v[1],z);
    }
    function inlet(i:number,depth:number,scale:number):Point {
        const v=ductSection[i];
        const x=1.73+(v[0]-1.52)*.76*scale;
        const y=.035+(v[1]-.035)*scale;
        return p(s*x,y,-3.78+depth+.65*(x-1.73)+.25*y);
    }
    function round(i:number,z:number,width:number,height:number):Point {
        const a=i*Math.PI/8;
        return p(s*(1.17+width*Math.sin(a)),-.09+height*Math.cos(a),z);
    }
    const back:Point[]=[];
    for(let i=0;i<16;i++){
        const k=(i+1)%16, upper=i<4 || i>12;
        const lead=inlet(i,0,.967),next=inlet(k,0,.967);
        b.face([body(i,-2.16),body(k,-2.16),inlet(k,.13,1),inlet(i,.13,1)],ductPaint[i]);
        b.face([inlet(i,.13,1),inlet(k,.13,1),next,lead],upper?sunward:sidecoat);
        b.face([lead,next,inlet(k,.025,.925),inlet(i,.025,.925)],upper?0xaaa48a:0x868571);
        b.face([inlet(i,.025,.925),inlet(k,.025,.925),inlet(k,.28,.87),inlet(i,.28,.87)],
            upper?0x333831:i>8?0x515348:0x45483f);
        b.face([inlet(i,.28,.87),inlet(k,.28,.87),inlet(k,1.09,.79),inlet(i,1.09,.79)],
            upper?0x202624:0x292e2a);
        back.push(inlet(i,1.09,.79));
        b.face([body(i,-2.16),body(k,-2.16),body(k,4.55),body(i,4.55)],ductPaint[i]);

        // The painted nacelle narrows onto a heat-stained sheet-metal collar.
        const midI=round(i,5.52,.95,.86),midK=round(k,5.52,.95,.86);
        b.face([body(i,4.55),body(k,4.55),midK,midI],ductPaint[i]);
        b.face([midI,midK,round(k,5.94,.894,.835),round(i,5.94,.894,.835)],ductPaint[i]);
        const collar=[0x87817a,0x777470,0x65666a,0x53545b,0x4d4f57,0x58595e,0x656264,0x73706b];
        b.face([round(i,5.94,.894,.835),round(k,5.94,.894,.835),
            round(k,6.30,.866,.812),round(i,6.30,.866,.812)],collar[Math.floor(i/2)]);
        b.face([round(i,6.30,.866,.812),round(k,6.30,.866,.812),
            round(k,6.37,.847,.796),round(i,6.37,.847,.796)],0x46464c);
        // Recessed backing is visible between individual overlapping nozzle petals.
        b.face([round(i,6.37,.847,.796),round(k,6.37,.847,.796),
            round(k,7.37,.712,.657),round(i,7.37,.712,.657)],0x35353b);
        const topness=(1+Math.cos((i+.5)*Math.PI/8))*.5;
        const band=Math.min(3,Math.floor(topness*4));
        const lit=[0x55535a,0x626068,0x747075,0x88817e];
        const dim=[0x494951,0x54555c,0x656369,0x746e70];
        const flat=[0x504f55,0x5d5b61,0x6c686c,0x7a7272];
        const q0=round(i+.028,6.37,.854,.803),q1=round(i+.97,6.37,.854,.803);
        const r0=round(i+.048,6.72,.846,.786),r1=round(i+.95,6.72,.846,.786);
        const ridge=round(i+.50,6.75,.853,.795);
        const t0=round(i+.085,7.35,.733,.677),t1=round(i+.91,7.35,.733,.677);
        const tip=round(i+.50,7.395,.740,.685);
        b.face([q0,q1,r1,ridge,r0],flat[band]);
        b.face([r0,ridge,tip,t0],lit[band]);b.face([ridge,r1,t1,tip],dim[band]);
        const lip0=round(i,7.36,.656,.598),lip1=round(k,7.36,.656,.598);
        b.face([round(i,7.37,.712,.657),t0,tip,t1,round(k,7.37,.712,.657),lip1,lip0],0x85807d);
        b.face([lip0,lip1,round(k,7.13,.595,.542),round(i,7.13,.595,.542)],0x49434a);
        b.face([round(i,7.13,.595,.542),round(k,7.13,.595,.542),
            round(k,6.72,.48,.45),round(i,6.72,.48,.45)],i%2===0?0x342e34:0x302c31);
        b.tri(round(i,6.72,.48,.45),round(k,6.72,.48,.45),p(s*1.17,-.09,6.69),0x463735);
    }
    b.face(back,0x131917);
    // Map the insignia onto the very slightly sloped outer wall.
    function panel(z:number,y:number,h:number):Point {return p(s*(2.03+(.63-y)*.03/1.15+h),y,z);}
    insignia(b,.36,(u,v,h)=>panel(2.94+u,v+.21,h));
    for(const z of [-1.76,.25,3.98]){
        b.face([panel(z,-.49,.006),panel(z+.018,-.49,.006),
            panel(z+.018,.60,.006),panel(z,.60,.006)],0x494c3d);
    }
    for(let i=0;i<3;i++){
        const z=-2.35+i*.115;
        b.face([panel(z,.38,.009),panel(z+.044,.38,.009),panel(z+.085,.53,.009),panel(z+.04,.53,.009)],0x45493c);
    }

}

function addHull(b:Panels):void {
    const spine=[
        section(-10.5,0,-.03,.012,.014),section(-9.89,0,-.01,.058,.065),
        section(-9.77,0,.00,.20,.15),section(-9.14,0,.01,.58,.46),
        section(-8.35,0,.03,.84,.67),section(-7.61,0,.05,.95,.76),
        section(-6.2,0,.08,1.03,.82),section(-3.1,0,.09,1.20,.94),
        section(.4,0,.16,1.47,1.06),section(3.90,0,.13,1.42,.99),
        section(6.2,0,.13,.98,.72),section(6.66,0,.17,.54,.59),section(7.12,0,.18,.43,.47),
        section(7.62,0,.24,.32,.27),section(7.82,0,.23,.21,.19)
    ];
    const radome=[0x363539,0x28292a,0x242526,0x262627,0x242527,0x303033,0x454345,0x535053];
    const tailMetal=[0x6b6765,0x575556,0x4b484c,0x414046,0x4c494e,0x575558,0x716d69,0x85807a];
    for(let i=1;i<spine.length;i++)connectRing(b,spine[i-1],spine[i],8,
        i===1?[mid]:i<=5?radome:spine[i].z>=6.66?tailMetal:camouflage);
    closeRing(b,spine[spine.length-1],8,0x48454a);
    // Access panel outlines follow the forward fuselage facets.
    for(const z of [-6.75,-5.31]){
        const t=(z+7.61)/1.41;
        const r=z < -6.2 ? section(z,0,.05+.03*t,.95+.08*t,.76+.06*t)
            : section(z,0,.083,1.03+.17*(z+6.2)/3.1,.82+.12*(z+6.2)/3.1);
        const edge=section(z+.022,0,r.y,r.w+.005,r.h+.005);
        r.w+=.005; r.h+=.005;
        connectRing(b,r,edge,8,[0x555840,0x494d3c,0x787b72,0x878982,0x787b72,0x494d3c,0x555840,0x62654a]);
    }
    addDuct(b,-1); addDuct(b,1);
}

const fold=5.62;
export function wingY(x:number):number {
    return -.17+.016*Math.abs(x)+.235*Math.max(0,Math.abs(x)-fold);
}
function addWing(fixed:Panels,s:number,controls?:AirframeControls,mainWing:Panels=fixed):void {
    const flap=new Panels(), aileron=new Panels(), tail=new Panels(), rudder=new Panels();
    let b = controls ? new PanelSeam(mainWing,new PanelSeam(flap,aileron,v=>s*v[0]-fold),
        v=>v[2]-2.71-.21*s*v[0]) : mainWing;
    const stations=[[1.22,-2.56,3.42],[fold,1.19,4.59],[7.78,3.18,4.43],[7.84,3.40,4.34]];
    for(let i=1;i<stations.length;i++){
        const inboard=stations[i-1],outboard=stations[i];
        function rib(v:number[],chord:number,offset:number):Point {
            return p(s*v[0],wingY(v[0])+offset,v[1]+(v[2]-v[1])*chord);
        }
        const a=rib(inboard,0,-.055),c=rib(outboard,0,-.055);
        const d=rib(outboard,.12,0),e=rib(inboard,.12,0);
        const f=rib(outboard,1,0),g=rib(inboard,1,0);
        b.face([a,c,d,e],sunward);
        b.face([e,d,f,g],i===2?sunward:topcoat);
        b.face([a,c,rib(outboard,1,-.10),rib(inboard,1,-.10)],belly);
        b.face([g,f,rib(outboard,1,-.10),rib(inboard,1,-.10)],0x71726b);
        if(i===3)b.face([c,d,f,rib(outboard,1,-.10)],sidecoat);
    }
    // Chordwise wing-fold joint and the trailing control-surface seam.
    function wingPoint(x:number,z:number,lift:number):Point {return p(s*x,wingY(x)+lift,z);}
    b.face([wingPoint(fold,1.59,.009),wingPoint(fold+.024,1.62,.009),
        wingPoint(fold+.024,4.58,.009),wingPoint(fold,4.58,.009)],0x585b46);
    for(const x of [1.9,fold]){
        const end=x===fold?7.52:fold;
        b.face([wingPoint(x,2.71+.21*x,.009),wingPoint(end,2.71+.21*end,.009),
            wingPoint(end,2.735+.21*end,.009),wingPoint(x,2.735+.21*x,.009)],0x575a46);
    }
    insignia(b,.49,(u,v,h)=>wingPoint(4.43+u,2.47-v,h));
    // The wedge-shaped pylons descend from the wing skin to each missile's rail.
    for(const station of [3.49,5.72]){
        const start=station<4?.26:1.73,end=start+1.72,top=wingY(station)-.12;
        const left=p((station-.1)*s,top,start),right=p((station+.1)*s,top,start);
        const a=p((station-.1)*s,-.54,start+.26),d=p((station+.1)*s,-.54,start+.26);
        const btmL=p((station-.1)*s,-.54,end-.17),btmR=p((station+.1)*s,-.54,end-.17);
        const endL=p((station-.1)*s,top,end),endR=p((station+.1)*s,top,end);
        b.face([left,a,btmL,endL],slate);b.face([right,d,btmR,endR],mid);
        b.face([left,right,d,a],light);b.face([endL,btmL,btmR,endR],deep);b.face([a,d,btmR,btmL],deep);
    }
    // The Phantom's all-moving stabilators droop outboard.
    b = controls ? tail : fixed;
    const stabilizer=[p(1.89*s,.02,4.68),p(4.12*s,-.98,7.18),
        p(4.05*s,-1.00,7.84),p(1.89*s,.02,6.02)];
    b.face(stabilizer,sunward);
    const lower:Point[]=[];
    for(const v of stabilizer)lower.push(p(v[0],v[1]-.10,v[2]));
    b.face(lower,belly);
    for(let i=0;i<4;i++){
        const k=(i+1)%4;
        b.face([stabilizer[i],stabilizer[k],lower[k],lower[i]],i===0?0xa8a995:0x646457);
    }

    // The two skins meet on the centreline and rotate about a common rudder hinge.
    b = controls ? new PanelSeam(fixed,rudder,v=>v[2]-6.18-.27*v[1]) : fixed;
    function fin(y:number,z:number):Point {return p(s*(.21-.035*y),y,z);}
    const finSide=[fin(.71,1.40),fin(1.15,2.55),fin(4.16,5.76),fin(4.31,6.03),
        fin(4.31,7.48),fin(.65,7.10)];
    b.face(finSide,sunward);
    for(let i=0;i<finSide.length;i++){
        const a=finSide[i],c=finSide[(i+1)%finSide.length];
        b.face([a,c,p(0,c[1],c[2]),p(0,a[1],a[2])],i<3?topcoat:sidecoat);
    }
    function hingeMark(y:number,offset:number):Point {
        return p(s*(.218-.035*y),y,6.18+.27*y+offset);
    }
    b.face([hingeMark(1.05,0),hingeMark(3.99,0),hingeMark(3.99,.034),hingeMark(1.05,.034)],0x575a46);
    if (controls) {
        const label = s < 0 ? "Port " : "Starboard ";
        controls.addSurface(flap,label+"flap",p(s*3.3,wingY(3.3),2.71+.21*3.3),p(1,s*.016,s*.21));
        controls.addSurface(aileron,label+"aileron",p(s*6,wingY(6),2.71+.21*6),p(1,s*.251,s*.21));
        controls.addSurface(tail,label+"tailplane",p(s*2,-.03,5.61),p(1,-s*.46,0));
        controls.addSurface(rudder,label+"rudder",p(0,1,6.45),p(0,1,.27));
    }
}

export function makeAirframe(intact:boolean=true, controls?:AirframeControls, separateWings?:Panels[]):Group {
    const b=new Panels();
    addHull(b);
    const glass=addCanopy(b);
    if (intact) {
        addWing(b,-1,controls,separateWings?.[0]);
        addWing(b,1,controls,separateWings?.[1]);
    }
    const group=new Group(); group.add(b.inkMesh()); group.add(b.mesh());
    glass.name="Tandem canopy glazing";
    group.add(glass);
    return group;
}

export class AirframeControls {
    readonly root = new Group();
    readonly surfaces: { hinge: Group; axis: Vector3 }[] = [];
    addSurface(panels: Panels, name: string, pivot: Point, axis: Point): void {
        const hinge = new Group();
        hinge.name = name;
        hinge.position.set(pivot[0],pivot[1],pivot[2]);
        for (const mesh of [panels.inkMesh(),panels.mesh()]) {
            mesh.position.copy(hinge.position).multiplyScalar(-1);
            hinge.add(mesh);
        }
        this.root.add(hinge);
        this.surfaces.push({hinge,axis:new Vector3(axis[0],axis[1],axis[2]).normalize()});
    }
    readonly gear = new Group();

    constructor() {
        const metal = new MeshBasicMaterial({color:slate});
        const rubber = new MeshBasicMaterial({color:ink});
        const wheel = new CylinderGeometry(.42,.42,.25,10);
        for (const station of [p(-1.1, -.62, 1.62), p(1.1, -.62, 1.62), p(0, -.65, -6.05)]) {
            const leg = new Group();
            leg.position.set(station[0], station[1], station[2]);
            const strut = new Mesh(new BoxGeometry(.15,1.15,.17), metal);
            strut.position.y = -.57;
            const tyre = new Mesh(wheel, rubber);
            tyre.rotation.z = Math.PI * .5;
            tyre.position.y = -1.08;
            leg.add(strut);
            leg.add(tyre);
            this.gear.add(leg);
        }
        this.root.add(this.gear);
        this.update(0, 0);
    }
    update(flaps: number, gear: number, roll=0, pitch=0, yaw=0): void {
        for (let i=0;i<this.surfaces.length;i++) {
            const s = this.surfaces[i];
            const side = i < 4 ? -1 : 1;
            const angles = [flaps*.28, -side*roll*.48, -pitch*.46, yaw*.48];
            s.hinge.quaternion.setFromAxisAngle(s.axis,angles[i%4]);
        }
        this.gear.visible = gear > .025;
        this.gear.position.y = (1 - gear) * 1.42;
    }
}

export function buildMissile():Mesh {
    const b=new Panels();
    const r=[section(-2.31,0,0,.01,.01),section(-1.48,0,0,.18,.18),section(-1.20,0,0,.21,.20),
        section(-.68,0,0,.21,.20),section(-.47,0,0,.21,.20),section(1.54,0,0,.21,.20),section(1.66,0,0,.16,.17)];
    for(let i=1;i<r.length;i++)connectRing(b,r[i-1],r[i],6,i<2?darkMetal:i===4?[0xc18850]:[skin,mid,slate,mid,light,light]);
    closeRing(b,r[r.length-1],6,deep);
    for(let i=0;i<4;i++){
        const x=Math.cos(i*Math.PI*.5),y=Math.sin(i*Math.PI*.5);
        b.face([p(x*.14,y*.14,.48),p(x*.52,y*.52,1.23),p(x*.49,y*.49,1.67),p(x*.14,y*.14,1.51)],i%2===0?skin:slate);
    }
    return b.mesh();
}

export function makePlume():Mesh {
    const b=new Panels(),base=section(0,0,0,.53,.43);
    const midFlame=section(.58,0,0,.43,.36),tail=section(2.7,0,0,.015,.015);
    connectRing(b,base,midFlame,8,[0xffe28d,0xffc779,0xe58a58,0xdc7856,0xffab68,0xffda88,0xfff4b3,0xfff2b6]);
    connectRing(b,midFlame,tail,8,[0xffd68d,0xf9b174,0xd56f55,0xc65749,0xffbb7e,0xffcf85,0xffe4a1,0xffe4a1]);
    // A hot axial tongue remains visible from rear and oblique angles.
    const white=section(1.13,0,.035,.29,.25);
    connectRing(b,white,section(3.01,0,.035,.006,.006),8,[0xfff2cd,0xffecc4,0xffd99e,0xffdfae,0xffe9b5,0xfff2cd]);
    return b.mesh();
}
