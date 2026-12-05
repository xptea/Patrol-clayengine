import "../main";
import type { Page } from "clay/render";
import { scene } from "clay";
import { Vector3 } from "three";
import { flight, spawnPatrolPlayer, stationForPlayer } from "../src/flight";
import { loadPatrolMap, groundHeight, hitsLandmark, outsidePatrol } from "../src/world";
import { damagePracticePlane, opponent, resetPracticePlane, seeker, targetExists, targetPosition, updatePracticePlane } from "../src/practice-plane";

export default async function verifyStartsAndCrashes(page:Page):Promise<void> {
    await page.waitForFunction(()=>flight.elapsed>0);
    for(let map=0;map<4;map++) {
        loadPatrolMap(map);
        const lanes:number[]=[], stations:number[]=[];
        for(let seat=0;seat<10;seat++) {
            spawnPatrolPlayer(seat);
            const station=stationForPlayer(map,seat);
            if(stations.includes(station)) throw new Error("Two pilots received the same start");
            stations.push(station);
            for(const lane of lanes) if(Math.abs(lane-flight.x)<500) throw new Error("Overlapping approach lanes");
            lanes.push(flight.x);
            for(let ahead=0;ahead<=640;ahead+=10) {
                const z=flight.z-ahead;
                if(map===0 && outsidePatrol(flight.x,z))throw new Error("Lake departure leaves the playable tile");
                if(flight.y-groundHeight(flight.x,z)<42 || hitsLandmark(flight.x,flight.y,z))
                    throw new Error("Blocked departure corridor");
            }
        }
        await page.step();
    }
    loadPatrolMap(2);
    flight.x=0;flight.y=1100;flight.z=2900;flight.heading=0;
    resetPracticePlane();
    const dt=1/60;
    updatePracticePlane(dt,flight.x,flight.y,flight.z);
    targetPosition.set(0,195,1673);
    opponent.yaw=0;opponent.pitch=0;
    const impacts=seeker.impacts;
    for(let i=0;i<45 && targetExists(seeker.generation);i++) updatePracticePlane(dt,flight.x,flight.y,flight.z);
    if(seeker.impacts!==impacts+1 || targetExists(seeker.generation)) throw new Error("Rook flew through the arch");

    resetPracticePlane();
    updatePracticePlane(dt,flight.x,flight.y,flight.z);
    targetPosition.set(0,360,1000);
    const root=scene.getObjectByName("Practice aircraft")!;
    const initialRoll=root.rotation.z;
    for(let i=0;i<6;i++) damagePracticePlane(0,new Vector3(-5,0,2),i+1);
    for(let i=0;i<30;i++) updatePracticePlane(dt,flight.x,flight.y,flight.z);
    if(targetExists(seeker.generation) || Math.abs(root.rotation.z-initialRoll)<1)
        throw new Error("Rook retained controlled flight after losing a wing");
    for(let i=0;i<500 && root.visible;i++) updatePracticePlane(dt,flight.x,flight.y,flight.z);
    if(root.visible || seeker.impacts!==impacts+2) throw new Error("Spinning aircraft never hit the surface");
}
