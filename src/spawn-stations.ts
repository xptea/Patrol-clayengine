// Lake Country starts spread across the southern half of the original tile,
// with separate northbound departure corridors.
const lakeStartEast=[-2340,-1820,-1300,-780,-260,260,780,1300,1820,2340];
const startEast=[0,-540,540,-1080,1080,-1620,1620,-2160,2160,2700];
const startNorth=[
    [1820,1240,2200,1120,2040,1580,2180,1050,1820,1390],
    [2250,1440,960,2020,-940,600,-1550,1600,-1920,-420],
    [2250,1930,1450,820,400,1700,-640,1050,-820,700],
    [2250,1780,1200,2010,1650,-580,-1100,850,-1740,240]
];
export function patrolStartDeals(matchSeed:number):number[][] {
    let seed=1+Math.floor(Math.abs(matchSeed))%2147483646;
    const deals:number[][]=[];
    for(let map=0;map<startNorth.length;map++){
        const deal=[0,1,2,3,4,5,6,7,8,9];
        for(let i=deal.length-1;i>0;i--){
            seed=seed*16807%2147483647;
            const other=Math.floor(seed/2147483647*(i+1)), first=deal[i];
            deal[i]=deal[other];deal[other]=first;
        }
        deals.push(deal);
    }
    return deals;
}

export function stationCoordinates(map:number,station:number,scattered:boolean):{x:number,z:number,heading:number} {
    const angle=(station+.25)*Math.PI/5;
    return {
        x:scattered?2050*Math.sin(angle):(map===0?lakeStartEast:startEast)[station],
        z:scattered?-2050*Math.cos(angle):startNorth[map][station],
        heading:scattered?angle:0
    };
}

export function chooseFreePatrolStation(map:number,scattered:boolean,last:number,occupied:(x:number,z:number)=>boolean):number {
    const free:number[]=[];
    for(let station=0;station<startEast.length;station++){
        if(station===last)continue;
        const p=stationCoordinates(map,station,scattered);
        if(!occupied(p.x,p.z))free.push(station);
    }
    return free.length ? free[Math.floor(Math.random()*free.length)] : -1;
}

export function nearPatrolStation(x:number,z:number,otherX:number,otherZ:number):boolean {
    return Math.hypot(otherX-x,otherZ-z)<140;
}
