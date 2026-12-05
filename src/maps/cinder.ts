import { BufferGeometry, Color, Float32BufferAttribute, Material, BoxGeometry, CylinderGeometry, Group, Mesh } from "three";

// Box dimensions also define collision volumes, including the roofs and runway slab.
const buildings = [
    { x: 960, y: 32.6, z: 1930, w: 40, h: 1.2, l: 536, color: 0x44444a },
    { x: 891, y: 39, z: 1903, w: 57, h: 14, l: 38, color: 0xe4d8af },
    { x: 891, y: 47, z: 1903, w: 61, h: 3, l: 42, color: 0x71777d },
    { x: 895, y: 37, z: 1970, w: 29, h: 10, l: 24, color: 0xf0d6ac },
    { x: 895, y: 43, z: 1970, w: 32, h: 3, l: 28, color: 0xad533c }
];

const tower = [
    { y: 124, h: 7, bottom: 14, top: 13, color: 0x54515a },
    { y: 131, h: 36, bottom: 10, top: 6.5, color: 0xf2ead2 },
    { y: 167, h: 4, bottom: 10, top: 10, color: 0x393b42 },
    { y: 171, h: 8, bottom: 6, top: 6, color: 0xffce74 },
    { y: 179, h: 7, bottom: 9, top: 0, color: 0x944630 }
];

function paintedMesh(geometry:BufferGeometry,tint:number,material:Material):Mesh {
    const c=new Color(tint),colors:number[]=[];
    for(let i=0;i<geometry.getAttribute("position")!.count;i++)colors.push(c.r,c.g,c.b);
    geometry.setAttribute("color",new Float32BufferAttribute(colors,3));
    const mesh=new Mesh(geometry,material);
    mesh.layers.set(1);
    return mesh;
}

export function landmarks(material:Material): Group {
    const group = new Group();
    // The runway is painted in the landscape pass and keeps its original slab collision.
    for (let i=1;i<buildings.length;i++) {
        const b=buildings[i];
        const mesh=paintedMesh(new BoxGeometry(b.w,b.h,b.l),b.color,material);
        mesh.position.set(b.x,b.y,b.z);
        group.add(mesh);
    }
    for (const s of tower) {
        const mesh = paintedMesh(new CylinderGeometry(s.top,s.bottom,s.h,12),s.color,material);
        mesh.position.set(2370, s.y + s.h * 0.5, -495);
        group.add(mesh);
    }
    return group;
}

export function landmarkHit(x: number, y: number, z: number): boolean {
    for (const b of buildings) {
        if (Math.abs(x - b.x) <= b.w * 0.5 && Math.abs(y - b.y) <= b.h * 0.5 && Math.abs(z - b.z) <= b.l * 0.5) return true;
    }
    const dx = x - 2370;
    const dz = z + 495;
    for (const s of tower) {
        if (y < s.y || y > s.y + s.h) continue;
        const r = s.bottom + (s.top - s.bottom) * ((y - s.y) / s.h);
        if (dx * dx + dz * dz <= r * r) return true;
    }
    return false;
}
