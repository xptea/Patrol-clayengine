// Arcade hit regions in the local coordinates of Rook's mesh.
import { Object3D, Raycaster, Vector3, Quaternion } from "three";
import { aircraftContact } from "./air-contact";

import { regions, damage } from "./hit-regions";
export { damage, newAirframeDamage, resetDamage, markDamage } from "./hit-regions";
const inverse = new Quaternion(), start = new Vector3(), delta = new Vector3();
const panelRay = new Raycaster(), direction = new Vector3();
export const struckPart = { index:-1, fraction:2, point:new Vector3() };
export function sweepAirframe(x:number,y:number,z:number,dx:number,dy:number,dz:number,rotation:Quaternion,skin:Object3D,hullOnly:boolean,lostWings=damage.wingsLost):void {
    struckPart.index=-1; struckPart.fraction=2;
    if (aircraftContact(x,y,z,dx,dy,dz,12)>1) return;
    inverse.copy(rotation).invert();
    start.set(x,y,z).applyQuaternion(inverse);
    delta.set(dx,dy,dz).applyQuaternion(inverse);
    for (let i=hullOnly ? 3 : 0;i<regions.length;i++) {
        if (i < 2 && (lostWings & (1 << i)) !== 0) continue;
        const r=regions[i];
        const t=aircraftContact((start.x-r.x)/r.width,(start.y-r.y)/r.height,(start.z-r.z)/r.depth,
            delta.x/r.width,delta.y/r.height,delta.z/r.depth,1);
        if (t < struckPart.fraction) { struckPart.index=i; struckPart.fraction=t; }
    }
    // Thin panels such as the fin caps and swept wingtips extend beyond the game hit volumes.
    if(struckPart.fraction<=1)struckPart.point.copy(start).addScaledVector(delta,struckPart.fraction);
    const length = delta.length();
    if (length < .0001 || struckPart.fraction === 0) return;
    panelRay.set(start, direction.copy(delta).divideScalar(length));
    panelRay.far = length * Math.min(1, struckPart.fraction);
    const hits = panelRay.intersectObject(skin, true);
    if (hits.length === 0) return;
    const point = hits[0].point;
    struckPart.point.copy(point);
    struckPart.fraction = hits[0].distance / length;
    if (hullOnly || (Math.abs(point.x) < 2.1 && point.y < 1.8)) struckPart.index = 3;
    else if (point.z > 4.9 || point.y > 1.8) struckPart.index = 2;
    else struckPart.index = point.x < 0 ? 0 : 1;
}
