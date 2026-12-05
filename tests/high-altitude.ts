import "../main";
import type { Page } from "clay/render";
import { advanceFlight, angleDifference, crash, flight } from "../src/flight";
import { centerAim, pilot } from "../src/pilot";
import { loadPatrolMap, setPatrolCourse } from "../src/world";

export default async function run(page:Page):Promise<void>{
    await page.waitForFunction(()=>flight.elapsed>.2);
    await page.keyboard.press("Enter");
    loadPatrolMap(1);
    flight.y=1200; flight.bank=0; flight.pitch=.9; centerAim();
    pilot.mouseCourse=true; pilot.aimPitch=.9;
    const heading=flight.heading;
    setPatrolCourse(flight.x,flight.z,heading);
    let peak=flight.y;
    for(let i=0;i<7000;i++){
        const pitch=flight.pitch;
        advanceFlight(.06,pilot);
        peak=Math.max(peak,flight.y);
        if(Math.abs(flight.pitch-pitch)>.035 || Math.abs(angleDifference(flight.heading,heading))>.03 || crash.active)
            throw new Error("High-altitude climb snapped the aircraft away from its course");
        if(flight.climb < -2 && flight.stall>.5)break;
    }
    const slow=flight.speed;
    if(peak<5500 || slow>52 || flight.climb>=0)throw new Error("The climb did not develop a high-altitude stall");
    pilot.aimPitch=-.48;
    for(let i=0;i<650;i++)advanceFlight(.06,pilot);
    if(flight.speed<slow+18 || flight.stall>.18 || crash.active)throw new Error("Lowering the nose failed to recover airspeed");
    console.log("Peak altitude (m), stall and recovered speeds (m/s)",peak,slow,flight.speed);
}
