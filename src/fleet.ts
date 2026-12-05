import { canopyGlazing } from "./canopy-glass";
import { Group, Mesh, Vector3 } from "three";
import { Panels, PanelSeam, closeRing, connectRing, insignia, p, section } from "./airframe";
import type { Point, Section } from "./airframe";

import { aircraftNames, sweepPivotX, sweepPivotZ } from "./fleet-layout";
const silver=[0xb8b5b5,0xada8a9,0xd2c6bb,0xeee2cf,0xd6c9bc,0xaaa5a6,0xbcb8b8,0xd4d1cd];
const violet=[0x514e61,0x373645,0x343341,0x44404c,0x363542,0x454352,0x595569,0x646071];
const navy=[0x505b80,0x38405f,0x2c304b,0x343850,0x343850,0x414969,0x646e91,0x7882a1];
const nozzle=[0x53505c,0x494753,0x393844,0x4c4951,0x393742,0x5a5661,0x73707a,0x8a8489];

function shell(b:Panels, rings:Section[], palette:number[], sides=8):void {
    for(let i=1;i<rings.length;i++) connectRing(b,rings[i-1],rings[i],sides,palette);
    closeRing(b,rings[0],sides,palette[0]);
    closeRing(b,rings[rings.length-1],sides,palette[0]);
}

function batch(parent:Group,b:Panels):void { parent.add(b.inkMesh()); parent.add(b.mesh()); }

function outlet(b:Panels,x:number,y:number,z:number,r:number):void {
    const rings=[section(z-1,x,y,r*1.08,r*1.05),section(z-.82,x,y,r*1.03,r),
        section(z-.73,x,y,r*1.07,r*1.04),section(z-.28,x,y,r,r*.98),
        section(z-.22,x,y,r*1.03,r),section(z,x,y,r*.95,r*.93),section(z+.004,x,y,r*.80,r*.78)];
    for(let i=1;i<rings.length;i++) connectRing(b,rings[i-1],rings[i],16,i===2 || i===4?[0x36343b]:nozzle);
    const throat=section(z-.19,x,y,r*.62,r*.60);
    connectRing(b,rings[6],throat,16,[0x342e31,0x50413e]);
    closeRing(b,throat,16,0x30292a);
}

// A closed airfoil between spanwise stations. Camber peaks behind the leading edge.
type Rib={x:number,y:number,front:number,back:number,depth:number};
function rib(x:number,y:number,front:number,back:number,depth:number):Rib {return {x,y,front,back,depth};}
function chord(r:Rib,t:number):number {return r.front+(r.back-r.front)*t;}
function skinPoint(r:Rib,s:number,t:number):Point {
    const crown=t<.25?t*4:(1-t)/.75;
    return p(s*r.x,r.y+crown*r.depth,chord(r,t));
}
function foil(b:Panels,s:number,a:Rib,c:Rib,colors:number[]):void {
    for(const t of [0,.25]){
        const end=t===0?.25:1;
        b.face([skinPoint(a,s,t),skinPoint(c,s,t),skinPoint(c,s,end),skinPoint(a,s,end)],colors[t===0?0:1]);
    }
    foilLower(b,s,a,c,colors);
}
function foilLower(b:Panels,s:number,a:Rib,c:Rib,colors:number[]):void {
    const l=p(s*a.x,a.y-.10,chord(a,.25)),r=p(s*c.x,c.y-.10,chord(c,.25));
    b.face([skinPoint(a,s,0),skinPoint(c,s,0),r,l],colors[2]);
    b.face([l,r,skinPoint(c,s,1),skinPoint(a,s,1)],colors[2]);
    b.face([skinPoint(c,s,0),skinPoint(c,s,.25),skinPoint(c,s,1),r],colors[3]);
}
function between(a:Rib,c:Rib,t:number):Rib {
    return rib(a.x+(c.x-a.x)*t,a.y+(c.y-a.y)*t,a.front+(c.front-a.front)*t,
        a.back+(c.back-a.back)*t,a.depth+(c.depth-a.depth)*t);
}
function stripe(b:Panels,s:number,a:Rib,c:Rib,start:number,end:number,width:number,tint:number):void {
    const vertices=[skinPoint(a,s,start),skinPoint(c,s,end),skinPoint(c,s,end+width),skinPoint(a,s,start+width)];
    for(const v of vertices)v[1]+=.014;
    b.face(vertices,tint);
}

// Closed tapered fin with a narrow highlight along the leading edge.
function fin(b:Panels,s:number,x:number,cant:number,base:number,front:number,back:number,
             height:number,tipFront:number,tipBack:number,body:number,accent:number,cap:boolean):void {
    function v(h:number,z:number,side:number):Point {
        return p(s*(x+cant*h)+side*(.14-.08*h/height),base+h,z);
    }
    for(const side of [-1,1]){
        const a=v(0,front,side),c=v(height,tipFront,side),d=v(height,tipBack,side),e=v(0,back,side);
        b.face([a,c,d,e],body);
        function mark(h:number,z:number):Point {const q=v(h,z,side);q[0]+=.009*side;return q;}
        if(cap)b.face([mark(.88*height,front+(tipFront-front)*.88),mark(height,tipFront),mark(height,tipBack),
            mark(.88*height,back+(tipBack-back)*.88)],accent);
        else b.face([mark(0,front),mark(height,tipFront),mark(height,tipFront+.38),mark(.51*height,(front+tipFront)*.5+.54)],accent);
        b.face([mark(.12*height,back-.46),mark(.80*height,tipBack-.43),
            mark(.80*height,tipBack-.40),mark(.12*height,back-.43)],0x555461);
    }
    b.face([v(0,front,-1),v(0,front,1),v(height,tipFront,1),v(height,tipFront,-1)],accent);
    b.face([v(height,tipFront,-1),v(height,tipFront,1),v(height,tipBack,1),v(height,tipBack,-1)],accent);
    b.face([v(height,tipBack,-1),v(height,tipBack,1),v(0,back,1),v(0,back,-1)],body);
}

function crusaderForebody(b:Panels,body:Section):void {
    const nose=[section(-10.5,0,.48,0,0),section(-9.88,0,.48,.28,.22),
        section(-9.08,0,.49,.63,.50),section(-8.29,0,.50,.87,.67),section(-7.58,0,.50,.96,.73)];
    const noseShades=[0x595765,0x53515f,0x484652,0x403e4a,0x383642,0x33313d,0x2d2b35,0x292731];
    const cowlingShades=[0xd4d1cd,0xd4d1cd,0xbcb8b8,0xb8b5b5,0xada8a9,0xc7c1bd,
        0xd4c9c1,0xe3d7c9,0xe8ddcf,0xe4d8cb,0xd5c9bb,0xc9bdb2];
    function strip(a:Point[],c:Point[],shades:number[]):void {
        for(let i=0;i+1<a.length;i++)b.face([a[i],a[i+1],c[i+1],c[i]],shades[i%shades.length]);
    }
    const lipZ=nose[nose.length-1].z;
    for(const side of [-1,1]){
        let base:Point[]=[];
        for(const ring of nose){
            const row:Point[]=[];
            for(let i=0;i<=8;i++){
                const angle=i*Math.PI/8;
                row.push(p(side*ring.w*Math.sin(angle),ring.y+ring.h*Math.cos(angle),ring.z));
            }
            strip(base,row,noseShades);
            base=row;
        }
        // The lower arc of the radome is also the intake roof. The cheeks wrap around to the keel.
        const cheek=[base[5]];
        for(const xy of [[.97,.07],[1.02,-.20],[1.025,-.46],[.96,-.72],[.78,-.94],[.46,-1.07],[0,-1.11]])
            cheek.push(p(side*xy[0],xy[1],lipZ-.05*(.22-xy[1])));
        const outline=base.slice(0,5).concat(cheek);
        const aft:Point[]=[];
        // Include every corner of the existing octagonal fuselage at the join.
        for(const step of [0,1,2,4,6,7,8,10,11,12,14,15,16]){
            const angle=step*Math.PI/16;
            const radius=Math.cos(Math.PI/8)/Math.cos(angle-Math.round(step/4)*Math.PI/4);
            aft.push(p(side*body.w*radius*Math.sin(angle),body.y+body.h*radius*Math.cos(angle),body.z));
        }
        strip(outline,aft,cowlingShades);

        // The warning chevron follows the actual side panels as they narrow around the chin.
        function marking(i:number,t:number):Point {
            const a=outline[i],c=aft[i];
            return p(a[0]+(c[0]-a[0])*t+side*.012,a[1]+(c[1]-a[1])*t,a[2]+(c[2]-a[2])*t);
        }
        const chevron=[.07,.32,.57,.32,.07];
        for(let i=1;i<chevron.length;i++){
            const j=5+i,t=chevron[i-1],u=chevron[i];
            b.face([marking(j,t),marking(j+1,u),marking(j+1,u+.045),marking(j,t+.045)],0xc44139);
        }
        const mouth=base.slice(5).reverse().concat(cheek.slice(1));
        function inside(width:number,height:number,depth:number):Point[] {
            return mouth.map(v=>p(v[0]*width,-.50+(v[1]+.50)*height,v[2]+depth));
        }
        const rim=inside(.958,.928,.035),bend=inside(.89,.90,.37),throat=inside(.72,.78,1.12);
        strip(mouth,rim,[0xcac1b7]);
        strip(rim,bend,[0x514e54,0x514e54,0x555159,0x676168,0x6e696e,0x777178,0x817a7d,0x878084,0x898286,0x898286]);
        strip(bend,throat,[0x302f38]);
        const center=p(0,-.55,lipZ+1.12);
        for(let i=1;i<throat.length;i++)b.tri(center,throat[i-1],throat[i],0x201f27);
    }
}

function crusader(b:Panels):Mesh {
    const spine=[section(-4.7,0,-.015,1.19,1.27),
        section(-2.58,0,.10,1.23,1.22),section(.6,0,.08,1.23,1.25),section(3.5,0,.07,1.14,1.12),
        section(5.6,0,.06,1.04,1.02),section(6.74,0,.04,.93,.93)];
    shell(b,spine,silver);
    crusaderForebody(b,spine[0]);
    outlet(b,0,.04,7.43,.94);
    fin(b,1,0,0,.74,1.64,6.99,3.66,6.12,7.52,0xb6b2b3,0xc63e39,true);
    for(let i=1;i<spine.length-1;i++){
        const r=spine[i],e=section(r.z+.025,0,r.y,r.w+.009,r.h+.009);
        connectRing(b,section(r.z,0,r.y,r.w+.009,r.h+.009),e,8,[0x999596]);
    }
    for(const s of [-1,1]){
        insignia(b,.46,(u,v,l)=>p(s*(1.23*.924+l),v+.12,u-2.8));
        // Ejection-seat warning below the canopy.
        b.face([p(s*1.08,.53,-5.25),p(s*1.10,.50,-4.94),p(s*1.12,.22,-5.07)],0xbd3d36);
        // Keep all four letters on one flat side panel, forward of the stabilator pivot.
        function letterPoint(u:number,v:number):Point {
            const z=2.54-s*(u-.73)*1.22,y=-.18+v*1.22;
            const a=spine[2],c=spine[3],t=(z-a.z)/(c.z-a.z);
            return p(s*((a.w+(c.w-a.w)*t)*Math.cos(Math.PI/8)+.018),y,z);
        }
        function stroke(x:number,y:number,x1:number,y1:number):void {
            const length=Math.hypot(x1-x,y1-y);
            const dx=(y1-y)*.040/length,dy=(x-x1)*.040/length;
            b.face([letterPoint(x+dx,y+dy),letterPoint(x1+dx,y1+dy),
                letterPoint(x1-dx,y1-dy),letterPoint(x-dx,y-dy)],0x292933);
        }
        stroke(0,0,0,.45);stroke(0,.45,.25,0);stroke(.25,0,.25,.45);
        stroke(.38,0,.52,.45);stroke(.52,.45,.67,0);stroke(.43,.16,.62,.16);
        stroke(.78,.45,.92,0);stroke(.92,0,1.06,.45);
        stroke(1.16,.45,1.30,.24);stroke(1.30,.24,1.46,.45);stroke(1.30,0,1.30,.24);
    }
    return crusaderCanopy(b);
}

function crusaderCanopy(b:Panels):Mesh {
    // z, half-width, sill, crown, aft rake of the crown. The windshield has
    // separate side lights and a broad forward pane above a painted sill.
    const stations=[
        [-7.42,.21,1.13,1.24,.03],[-7.18,.38,1.10,1.32,.10],
        [-6.62,.55,1.08,1.58,.24],[-6.54,.56,1.08,1.60,.24],
        [-6.09,.60,1.08,1.67,.16],[-5.52,.62,1.08,1.70,.08],
        [-4.95,.61,1.09,1.69,.01],[-4.53,.57,1.10,1.64,-.05],
        [-4.43,.55,1.10,1.62,-.05],[-4.03,.46,1.10,1.48,-.04],
        [-3.53,.30,1.11,1.32,0],[-3.12,.12,1.13,1.20,0]
    ];
    const arch=[[-1,0],[-.96,.30],[-.79,.68],[-.50,.93],[0,1],
        [.50,.93],[.79,.68],[.96,.30],[1,0]];
    const positions:number[]=[],indices:number[]=[];
    let previous:Point[]=[];
    for(let j=0;j<stations.length;j++){
        const [z,w,sill,crown,rake]=stations[j];
        const row=arch.map(([x,h])=>p(x*w,sill+(crown-sill)*h,z+rake*h));
        for(let i=0;i<row.length;i++){
            const q=row[i];positions.push(q[0],q[1],q[2]);
            if(j===0 || i===0)continue;
            const frame=j===3 || j===8;
            const post=j<=2 && (i===3 || i===6);
            if(frame || j>8){
                b.face([previous[i-1],previous[i],q,row[i-1]],frame?0x837e80:i>=3 && i<=6?0xc8c4c2:0xb3aeb0);
            }else{
                const k=j*row.length+i,prior=k-row.length;
                indices.push(prior-1,k-1,k,prior-1,k,prior);
                if(post){
                    const a=previous[i],c=q;
                    const side=i===3?-1:1;
                    b.face([a,c,p(c[0]+side*.021,c[1]-.008,c[2]),p(a[0]+side*.021,a[1]-.008,a[2])],0x797578);
                }
            }
        }
        if(j>0)for(const i of [0,row.length-1]){
            const a=previous[i],c=row[i];
            b.face([a,c,p(c[0],c[1]-.12,c[2]),p(a[0],a[1]-.12,a[2])],0x999496);
        }
        previous=row;
    }
    const glass=canopyGlazing(positions,indices);glass.name="Crusader amber canopy";
    return glass;
}

// Faceted wedge intakes have an inset lip and a black rear wall.
function scoop(b:Panels,s:number,x:number,y:number,z:number,w:number,h:number,rear:number,palette:number[]):void {
    const shape=[[-.46,.43],[.49,.44],[.43,-.42],[-.43,-.48]];
    function at(i:number,scale:number,dist:number):Point{
        const v=shape[i];
        return p(s*(x+v[0]*w*scale),y+v[1]*h*scale,z+v[0]*w*.53+dist);
    }
    const hole:Point[]=[];
    for(let i=0;i<4;i++){
        const k=(i+1)%4;
        b.face([at(i,1,0),at(k,1,0),at(k,.84,.01),at(i,.84,.01)],palette[i===0?7:0]);
        b.face([at(i,.84,.01),at(k,.84,.01),at(k,.70,.42),at(i,.70,.42)],i===2?0x45424a:0x292932);
        hole.push(at(i,.70,.42));
        b.face([at(i,1,0),at(k,1,0),at(k,.94,rear),at(i,.94,rear)],palette[i===0?6:i]);
    }
    b.face(hole,0x1c1c25);
}

function fittedCanopy(b:Panels,hull:Section[],hoops:number[][],name:string,rearFrame:number,trim:number[],middleFrame=-1):Mesh {
    const positions:number[]=[],indices:number[]=[];
    let lastRim:Point[]=[],lastRow:Point[]=[];
    const facets=16, rim=.105;
    for(let i=0;i<hoops.length;i++){
        const [z,width,rise]=hoops[i];
        let bay=1;
        while(hull[bay].z<z)bay++;
        const a=hull[bay-1],c=hull[bay],t=(z-a.z)/(c.z-a.z);
        const w=a.w+(c.w-a.w)*t,h=a.h+(c.h-a.h)*t,y=a.y+(c.y-a.y)*t;
        function point(angle:number):Point {
            const x=width*Math.cos(angle);
            const deck=y+h*Math.min(.92388,1.30656-Math.abs(x)/w);
            return p(x,deck+.013+rise*Math.sin(angle),z);
        }
        const row:Point[]=[];
        for(let k=0;k<=facets;k++){
            const v=point(rim+(Math.PI-2*rim)*k/facets);
            row.push(v);positions.push(v[0],v[1],v[2]);
            if(i>0 && k>0){
                const d=i*(facets+1)+k,previous=d-facets-1;
                if(i===4 || i===middleFrame || i>=rearFrame){
                    const crown=k>4 && k<12;
                    const shade=i<=rearFrame?(crown?trim[0]:trim[1]):(crown?trim[2]:trim[3]);
                    b.face([lastRow[k-1],lastRow[k],row[k],row[k-1]],shade);
                }else indices.push(previous-1,previous,d,previous-1,d,d-1);
            }
        }
        const edge=[point(0),row[0],row[facets],point(Math.PI)];
        if(i>0){
            b.face([lastRim[0],lastRim[1],edge[1],edge[0]],0x34333e);
            b.face([lastRim[2],lastRim[3],edge[3],edge[2]],0x34333e);
        }
        lastRim=edge;lastRow=row;
        if(i===0 || i===hoops.length-1)b.face(row,0x46414a);
    }
    const canopy=canopyGlazing(positions,indices);canopy.name=name;
    return canopy;
}

function manta(b:Panels):Mesh {
    const hull=[section(-7.88,0,-.04,.22,.12),section(-7.42,0,-.03,.62,.25),section(-5.58,0,.02,1.04,.51),
        section(-3.32,0,.03,1.32,.77),section(-.32,0,.04,1.49,.86),
        section(2.8,0,.05,1.41,.72),section(4.46,0,.04,.74,.38)];
    shell(b,hull,violet);
    for(const s of [-1,1]){
        shell(b,[section(-1.75,s*1.17,.06,.36,.39),section(.22,s*1.17,.07,.82,.77),
            section(2.63,s*1.17,.09,.90,.78),section(4.36,s*1.17,.07,.67,.65)],violet);
        outlet(b,s*1.17,.07,5.09,.68);
    }
    const hoops=[[-5.68,.13,.04],[-5.51,.33,.12],[-5.12,.56,.30],[-4.50,.75,.52],[-4.45,.758,.53],
        [-3.79,.83,.62],[-3.12,.84,.60],[-2.58,.78,.52],[-2.10,.67,.38],
        [-1.72,.54,.25],[-1.38,.40,.14],[-1.32,.375,.127],[-1.07,.25,.065],[-.81,.09,.018]];
    return fittedCanopy(b,hull,hoops,"Manta amber canopy",hoops.length-3,
        [0x574d4f,0x35323a,0x514e60,0x514e60]);
}

function interceptor(b:Panels):Mesh {
    const hull=[section(-11.55,0,.02,.012,.015),section(-9.65,0,.07,.38,.23),section(-7.14,0,.10,.76,.46),
        section(-4.46,0,.10,1.03,.78),section(-1.55,0,.09,1.32,.94),section(1.68,0,.08,1.43,.91),
        section(4.9,0,.06,1.18,.73),section(6.28,0,.05,.78,.51)];
    shell(b,hull,navy);
    for(const s of [-1,1]){
        shell(b,[section(-2.3,s*1.17,-.07,.50,.60),section(-.68,s*1.17,-.08,.89,.84),
            section(3.59,s*1.17,-.09,.95,.84),section(6.60,s*1.17,-.09,.74,.71)],navy);
        scoop(b,s,1.79,-.06,-3.20,1.52,1.37,3.74,navy);
        outlet(b,s*1.17,-.09,7.4,.73);
    }
    fin(b,1,0,0,.58,1.21,6.64,3.70,6.16,7.32,0x414b6c,0x828ca9,false);
    const hoops=[[-7.35,.045,.015],[-7.03,.22,.095],[-6.62,.39,.22],[-6.16,.54,.36],
        [-6.11,.55,.37],[-5.61,.626,.45],[-5.10,.66,.48],[-4.61,.675,.48],
        [-4.55,.675,.479],[-4.01,.65,.45],[-3.50,.60,.39],[-2.98,.52,.30],
        [-2.56,.425,.21],[-2.51,.412,.20],[-2.12,.30,.12],[-1.75,.17,.055],[-1.37,.045,.008]];
    return fittedCanopy(b,hull,hoops,"Interceptor amber canopy",13,
        [0x535c76,0x373e54,navy[7],navy[6]],8);
}

function wingRibs(index:number):Rib[] {
    if(index===1)return [rib(.66,1.10,-2.72,1.68,.12),rib(7.46,.43,3.28,4.30,.055),rib(7.78,.41,3.56,4.23,.038)];
    if(index===2)return [rib(.64,.11,-5.12,4.36,.64),rib(2.66,.03,-3.14,4.20,.62),
        rib(5.26,.01,-1.09,3.78,.32),rib(7.20,.01,.48,3.98,.18),rib(8.99,.02,2.37,4.36,.075)];
    return [rib(2.36,.08,-1.54,2.37,.22),rib(8.67,.04,3.63,4.27,.045)];
}
function wingStation(ribs:Rib[],x:number):Rib {
    for(let i=1;i<ribs.length;i++){
        if(x<=ribs[i].x)return between(ribs[i-1],ribs[i],(x-ribs[i-1].x)/(ribs[i].x-ribs[i-1].x));
    }
    return ribs[ribs.length-1];
}

function lowerPoint(r:Rib,s:number,t:number):Point {
    const camber=t<.25?t*4:(1-t)/.75;
    return p(s*r.x,r.y-.10*camber,chord(r,t));
}

function mantaInlet(b:Panels,s:number,ribs:Rib[]):void {
    const inner=wingStation(ribs,1.14),outer=ribs[1];
    const left=lowerPoint(inner,s,0),right=lowerPoint(outer,s,0);
    const rim=[left,right,p(right[0]-s*.13,right[1]-.72,right[2]+.19),
        p(left[0]+s*.09,left[1]-.75,left[2]+.21)];
    function inset(t:number,depth:number):Point[] {
        const cx=(left[0]+right[0])*.5,cy=(left[1]+right[1])*.5-.36,cz=(left[2]+right[2])*.5+.10;
        return rim.map(v=>p(cx+(v[0]-cx)*t,cy+(v[1]-cy)*t,cz+(v[2]-cz)*t+depth));
    }
    const lip=inset(.86,.025),throat=inset(.71,.44);
    const bevel=[0x726c7a,0x514c5c,0x5c5767,0x474352];
    for(let i=0;i<4;i++){
        const next=(i+1)%4;
        b.face([rim[i],rim[next],lip[next],lip[i]],bevel[i]);
        b.face([lip[i],lip[next],throat[next],throat[i]],i===2?0x413e4b:0x262631);
    }
    b.face(throat,0x1d1c26);
    // The wing underside forms the roof. Both cheeks follow its leading edge and camber crest.
    const a=lowerPoint(inner,s,.25),c=lowerPoint(outer,s,.25);
    const floorA=p(a[0]+s*.09,a[1]-.47,a[2]),floorC=p(c[0]-s*.13,c[1]-.41,c[2]);
    const endA=lowerPoint(inner,s,.60),endC=lowerPoint(outer,s,.60);
    b.face([left,rim[3],floorA,a],0x413d4d);
    b.face([right,rim[2],floorC,c],0x4c4859);
    b.face([rim[3],rim[2],floorC,floorA],0x34323f);
    b.face([a,floorA,endA],0x413d4d);
    b.face([c,floorC,endC],0x4c4859);
    b.face([floorA,floorC,endC,endA],0x393643);
}

class WingHinge {
    readonly pivot=new Group();
    private readonly axis:Vector3;
    constructor(wing:Group,name:string,a:Point,c:Point,panel:Panels){
        const side=c[0]>a[0]?1:-1;
        this.axis=new Vector3(side*(c[0]-a[0]),side*(c[1]-a[1]),side*(c[2]-a[2])).normalize();
        this.pivot.name=name;
        this.pivot.position.set(a[0],a[1],a[2]);
        const local=new Group();
        local.position.set(-a[0],-a[1],-a[2]);
        batch(local,panel);
        this.pivot.add(local);
        wing.add(this.pivot);
    }
    pose(angle:number):void {this.pivot.quaternion.setFromAxisAngle(this.axis,angle);}
}

const swingFlapChord=.76;
function interceptorFlap(wing:Group,skin:Panels,s:number,root:Rib,tip:Rib):WingHinge {
    const flap=new Panels();
    // Both skins share one straight upper hinge edge all the way to the tip.
    const cuts=[0,.25,swingFlapChord,1],upperColors=[0x677398,0x515c80,0x4c577a];
    for(let i=1;i<cuts.length;i++){
        const from=cuts[i-1],to=cuts[i],panel=from===swingFlapChord?flap:skin;
        const top=[skinPoint(root,s,from),skinPoint(tip,s,from),skinPoint(tip,s,to),skinPoint(root,s,to)];
        const bottom=[lowerPoint(root,s,from),lowerPoint(tip,s,from),lowerPoint(tip,s,to),lowerPoint(root,s,to)];
        panel.face(top,upperColors[i-1]);
        panel.face(bottom,0x373e58);
        panel.face([top[1],top[2],bottom[2],bottom[1]],0x939bb0);
        panel.face([top[0],top[3],bottom[3],bottom[0]],0x373e58);
    }
    const inner=skinPoint(root,s,swingFlapChord),outer=skinPoint(tip,s,swingFlapChord);
    const seam=[inner,outer,lowerPoint(tip,s,swingFlapChord),lowerPoint(root,s,swingFlapChord)];
    skin.face(seam,0x373e58);
    flap.face(seam,0x373e58);
    stripe(skin,s,root,tip,.415,.58,.071,0xe25747);
    stripe(skin,s,root,tip,.74,.74,.008,0x434558);
    return new WingHinge(wing,s<0?"Port swing-wing flap":"Starboard swing-wing flap",inner,outer,flap);
}

function mantaPaint(b:Panels,s:number,a:Rib,c:Rib,startA:number,startC:number,endA:number,endC:number,
    limitA:number,limitC:number,base:number,flash:number):void {
    // Wherever a stripe crosses the camber crest, both slopes must meet at the same span station.
    const cuts=[0,1];
    for(const boundary of [[startA,startC],[endA,endC]]){
        if((boundary[0]-.25)*(boundary[1]-.25)<0)cuts.push((.25-boundary[0])/(boundary[1]-boundary[0]));
    }
    cuts.sort((x,y)=>x-y);
    for(let i=1;i<cuts.length;i++){
        const from=cuts[i-1],to=cuts[i];
        const r=between(a,c,from),t=between(a,c,to);
        for(const low of [0,.25]){
            function bands(f:number):number[]{
                const high=low===0?.25:limitA+(limitC-limitA)*f;
                return [low,Math.max(low,Math.min(high,startA+(startC-startA)*f)),
                    Math.max(low,Math.min(high,endA+(endC-endA)*f)),high];
            }
            const root=bands(from),tip=bands(to);
            for(let band=0;band<3;band++){
                b.face([skinPoint(r,s,root[band]),skinPoint(t,s,tip[band]),
                    skinPoint(t,s,tip[band+1]),skinPoint(r,s,root[band+1])],band===1?flash:base);
            }
        }
    }
}

function mantaWing(wing:Group,skin:Panels,s:number,ribs:Rib[]):WingHinge[]{
    const brakeEnd=between(ribs[2],ribs[3],.74);
    const stations=[ribs[0],ribs[1],ribs[2],brakeEnd,ribs[3],ribs[4]];
    const starts=[.04,.15,.11,.11+(.035-.11)*.74,.035,0];
    const ends=[.06,.29,.25,.25+(.51-.25)*.74,.51,1];
    const colors=[0x5a5667,0x514e61,0x484757,0x484757,0x514e60];
    const flash=[0xf1d3a9,0xf1d3a9,0xd59a58,0xd59a58,0xe5a04d];
    const hinges:WingHinge[]=[],label=s<0?"Port ":"Starboard ";
    function hingeT(r:Rib):number{
        const sweep=Math.max(0,(r.x-ribs[2].x)/(brakeEnd.x-ribs[2].x));
        return (2.87+.30*sweep-r.front)/(r.back-r.front);
    }
    for(let i=0;i+1<stations.length;i++){
        const a=stations[i],c=stations[i+1],moving=i===1 || i===2;
        const tA=moving?hingeT(a):1,tC=moving?hingeT(c):1;
        mantaPaint(skin,s,a,c,starts[i],starts[i+1],ends[i],ends[i+1],tA,tC,colors[i],flash[i]);
        const highA=skinPoint(a,s,tA),highC=skinPoint(c,s,tC);
        const lowA=lowerPoint(a,s,tA),lowC=lowerPoint(c,s,tC);
        const tipA=skinPoint(a,s,1),tipC=skinPoint(c,s,1);
        const tailA=i===2?skinPoint(between(a,c,.16),s,1):tipA;
        const tailC=i===2?skinPoint(between(a,c,.91),s,1):tipC;
        const bellyA=lowerPoint(a,s,.25),bellyC=lowerPoint(c,s,.25);
        skin.face([lowerPoint(a,s,0),lowerPoint(c,s,0),bellyC,bellyA],0x373645);
        skin.face([bellyA,bellyC,lowC,lowA],0x373645);
        if(moving){
            const midA=p(highA[0],(highA[1]+lowA[1])*.5,highA[2]);
            const midC=p(highC[0],(highC[1]+lowC[1])*.5,highC[2]);
            skin.face([highA,highC,lowC,lowA],0x393744);
            const upper=new Panels(),lower=i===2?new Panels():upper;
            upper.face([highA,highC,tailC,tailA],i===1?0x4d4a5b:0x454452);
            lower.face([lowA,lowC,tailC,tailA],0x383644);
            upper.face([highA,midA,tailA],0x4b4656);upper.face([highC,midC,tailC],0x4b4656);
            lower.face([lowA,midA,tailA],0x403d49);lower.face([lowC,midC,tailC],0x403d49);
            upper.face([highA,highC,midC,midA],0x55505e);
            lower.face([lowA,lowC,midC,midA],0x494451);
            if(i===1){
                hinges.push(new WingHinge(wing,label+"elevon",midA,midC,upper));
            }else{
                // Fixed corner webs complete the trailing edge on either side of the tapered doors.
                skin.face([highA,tailA,tipA],colors[i]);skin.face([lowA,tailA,tipA],0x373645);
                skin.face([highA,lowA,tailA],0x494451);
                skin.face([highC,tailC,tipC],colors[i]);skin.face([lowC,tailC,tipC],0x373645);
                skin.face([highC,lowC,tailC],0x494451);
                function inside(u:number,v:number):Point{
                    const q:Point=[0,0,0];
                    for(let k=0;k<3;k++){
                        const hinge=midA[k]+(midC[k]-midA[k])*u,tip=tailA[k]+(tailC[k]-tailA[k])*u;
                        q[k]=hinge+(tip-hinge)*v;
                    }
                    return q;
                }
                const divisions=[0,.12,.43,.51,.88,1];
                for(let k=1;k<divisions.length;k++){
                    const u=divisions[k-1],v=divisions[k];
                    const strip=[inside(u,0),inside(v,0),inside(v,1),inside(u,1)];
                    upper.face(strip,k%2===0?0x3c3946:0x484451);
                    lower.face(strip,k%2===0?0x55515e:0x655e69);
                }
                hinges.push(new WingHinge(wing,label+"upper split brake",highA,highC,upper));
                hinges.push(new WingHinge(wing,label+"lower split brake",lowA,lowC,lower));
            }
        }else if(i===0 || i===3){
            const end=i===0?c:a,t=hingeT(end);
            skin.face([skinPoint(end,s,t),lowerPoint(end,s,t),skinPoint(end,s,1)],0x43404e);
        }
    }
    const tip=ribs[ribs.length-1];
    skin.face([skinPoint(tip,s,0),skinPoint(tip,s,.25),skinPoint(tip,s,1),lowerPoint(tip,s,.25)],0xc88a43);
    mantaInlet(skin,s,ribs);
    fin(skin,s,7.06,.12,.008,1.25,3.94,2.43,3.92,4.97,0x444452,0xe2a04d,false);
    return hinges;
}

export class FleetModel {
    readonly root=new Group();
    readonly wings:Group[]=[];
    readonly tails:Group[]=[];
    readonly mounts:Point[]=[];
    private readonly mantaControls:WingHinge[][]=[];
    private readonly wingFlaps:WingHinge[]=[];
    constructor(readonly index:number,intact:boolean) {
        this.root.name=aircraftNames[index];
        const body=new Panels();
        const glazing=index===2?manta(body):index===1?crusader(body):interceptor(body);
        this.root.add(glazing);
        const ribs=wingRibs(index);
        const outer=index===2?4.62:5.72;
        for(const x of [-outer,outer,-3.49,3.49]){
            const r=wingStation(ribs,Math.abs(x));
            this.mounts.push(p(x,r.y-.50,chord(r,index===2?.32:.55)));
        }
        if(intact)for(const s of [-1,1])this.addWing(body,s,ribs);
        batch(this.root,body);
    }

    addWing(body:Panels,s:number,ribs:Rib[]):void {
        const index=this.index,wing=new Group();
        wing.name=(s<0?"Port ":"Starboard ")+(index===3?"swing wing":"wing");
        wing.position.set(index===3?s*sweepPivotX:0,0,index===3?sweepPivotZ:0);
        this.root.add(wing); this.wings.push(wing);
        const local=new Group(); local.position.copy(wing.position).multiplyScalar(-1);wing.add(local);
        const skin=new Panels();
        for(const mount of this.mounts){
            if(mount[0]*s<0)continue;
            const x=mount[0],y=mount[1],z=mount[2];
            const palette=index===1?silver:index===2?violet:navy;
            // The pylon ends ahead of the swing-wing flap even at full deflection.
            const aft=index===3?Math.min(z+.62,chord(wingStation(ribs,Math.abs(x)),swingFlapChord)-.12):z+.62;
            shell(skin,[section(z-.60,x,y+.32,.05,.18),section(z-.25,x,y+.30,.11,.22),
                section(aft,x,y+.32,.09,.19)],palette);
        }
        if(index===2){
            this.mantaControls.push(mantaWing(local,skin,s,ribs));
            batch(local,skin);
            return;
        }
        if(index===3){
            // Start the fixed glove behind the recessed intake throat on both sides.
            foil(body,s,rib(.70,.37,-3.08,3.15,.54),rib(2.52,.31,-2.16,2.92,.35),[0x697493,0x586587,0x363d55,0x555d79]);
            foil(body,s,rib(2.52,.31,-2.16,2.92,.35),rib(3.24,.28,-.56,2.48,.16),[0x8992a9,0x677291,0x3c425b,0x4a5169]);
            this.wingFlaps.push(interceptorFlap(local,skin,s,ribs[0],ribs[1]));
            batch(local,skin);
            return;
        }
        const edge=new Panels(),first=ribs[0],last=ribs[ribs.length-1];
        const a=chord(first,.76), slope=(chord(last,.76)-a)/(last.x-first.x);
        const panels=new PanelSeam(skin,edge,v=>v[2]-a-(Math.abs(v[0])-first.x)*slope);
        const palette=[0xcac6c3,0xbcb8b8,0xc5bbb3,0xc9423b];
        for(let i=1;i<ribs.length;i++){
            const root=ribs[i-1],tip=ribs[i];
            foil(panels,s,root,tip,palette);
            stripe(panels,s,root,tip,.74,.74,.008,0x989396);
        }
        if(index===1){
            const cap=between(ribs[1],last,.46);
            foil(panels,s,cap,last,[0xe65a4b,0xcc473d,0xa34039,0xd1493d]);
            insignia(panels,.38,(u,v,l)=>{
                const r=wingStation(ribs,5.33+u),t=.59-v/(r.back-r.front);
                const q=skinPoint(r,s,t);q[1]+=.026+l;return q;
            });
        }
        batch(local,skin);
        const inner=skinPoint(first,s,.76),outer=skinPoint(last,s,.76);
        this.wingFlaps.push(new WingHinge(local,s<0?"Port Crusader flap":"Starboard Crusader flap",inner,outer,edge));
        if(index===1){
            const tail=new Group(), tailSkin=new Panels();
            tail.name=(s<0?"Port":"Starboard")+" Crusader stabilator";
            // A short fixed shoulder carries the pivot outside the fuselage skin.
            foil(body,s,rib(.86,-.06,4.80,5.81,.13),rib(1.12,-.06,5.12,5.54,.08),
                [0xbfbabd,0xb6b1b4,0xcac0b8,0x9d999b]);
            tail.position.set(s*1.10,-.05,5.32);
            foil(tailSkin,s,rib(0,.0,-1.18,.90,.10),rib(2.40,-.31,.62,1.66,.04),
                [0xbfbabd,0xb6b1b4,0xcac0b8,0x9d999b]);
            // Close the exposed inner edge when the stabilator deflects.
            tailSkin.face([p(0,0,-1.18),p(0,.10,-.66),p(0,0,.90),p(0,-.10,-.66)],0xa6a1a3);
            batch(tail,tailSkin);this.root.add(tail);this.tails.push(tail);
        }
    }
    pose(sweep:number,roll:number,pitch:number,flaps:number,brake=0):void{
        for(let i=0;i<this.wings.length;i++){
            const s=i===0?-1:1;
            this.wings[i].rotation.y=this.index===3?-s*sweep:0;
            const deflection=.25*flaps-s*.32*roll-(this.index===1?0:.27*pitch);
            if(this.index===2){
                const [elevon,upperBrake,lowerBrake]=this.mantaControls[i];
                elevon.pose(deflection);upperBrake.pose(-.73*brake);lowerBrake.pose(.74*brake);
            }else this.wingFlaps[i].pose(deflection);
        }
        for(const tail of this.tails)tail.rotation.x=-.40*pitch;
    }
}
