// Fraction along a frame's relative movement where it enters a game hit volume.
export function aircraftContact(x:number,y:number,z:number,dx:number,dy:number,dz:number,radius:number):number {
    const clearance = x*x+y*y+z*z-radius*radius;
    if (clearance <= 0) return 0;
    const toward = x*dx+y*dy+z*dz;
    if (toward >= 0) return 2;
    const span = dx*dx+dy*dy+dz*dz;
    const discriminant = toward*toward-span*clearance;
    if (discriminant < 0) return 2;
    const t = clearance/(-toward+Math.sqrt(discriminant));
    return t <= 1 ? t : 2;
}
