export const phantomFlameInset=.32;
export const aircraftNames=["F-4C Phantom II","F-8E Crusader","Manta","Swing-wing Interceptor"];
// Nozzle spacing, tips and contact probes use aircraft-local metres.
export const fleetLayout=[
    {engineX:1.17,engineY:-.09,engineZ:7.40,tipX:7.76,tipY:.46,tipZ:4.31,nose:-10.47,finX:0,finY:4.31,finZ:7.48},
    {engineX:0,engineY:.04,engineZ:7.43,tipX:7.76,tipY:.42,tipZ:4.23,nose:-10.5,finX:0,finY:4.40,finZ:7.52},
    {engineX:1.17,engineY:.07,engineZ:5.09,tipX:8.94,tipY:.03,tipZ:4.33,nose:-7.88,finX:7.35,finY:2.55,finZ:4.97},
    {engineX:1.17,engineY:-.09,engineZ:7.40,tipX:8.67,tipY:.04,tipZ:4.27,nose:-11.55,finX:0,finY:4.28,finZ:7.32}
];
export const fleetState={index:0,sweep:0};
export const sweepPivotX=2.62, sweepPivotZ=.20;
export function sweptPoint(x:number,z:number,angle:number):[number,number,number] {
    const side=x<0?-1:1, dx=Math.abs(x)-sweepPivotX, dz=z-sweepPivotZ;
    return [side*(sweepPivotX+dx*Math.cos(angle)-dz*Math.sin(angle)),0,
        sweepPivotZ+dx*Math.sin(angle)+dz*Math.cos(angle)];
}

