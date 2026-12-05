import "../main";
import { scene } from "clay";
import type { Page } from "clay/render";
import { camera } from "../src/cameras";
import { updateAim } from "../src/interface";
import { pilot } from "../src/pilot";
import { match, matchAircraft } from "../src/match-flight";
import { spawnSlot, stationPosition, flight } from "../src/flight";

export default async function verify(page:Page):Promise<void>{
    await page.waitForFunction(()=>flight.elapsed>.1);
    await page.locator("#multi-mode").click();
    await page.locator("#rule-team").click();
    await page.locator("#rule-time").click();
    for(let i=0;i<3;i++)await page.locator("#rule-slots").click();
    for(let i=0;i<7;i++)await page.locator("#bot-more").click();
    if(document.getElementById("start-count")!.textContent!=="10 of 10 starts reserved")throw new Error("Incorrect full lineup");
    await page.screenshot({path:"local-match-settings.png"});
    for(let map=0;map<4;map++){
        await page.step(2);
        const x=flight.x,y=flight.y,z=flight.z, station=spawnSlot;
        await page.locator("#local-launch").click();
        if(!match.active || Math.abs(match.remaining-1200)>1)throw new Error("Match timer");
        const labels=document.querySelectorAll(".match-aircraft-label");
        if(labels.length!==9 || document.querySelectorAll(".match-aircraft-label.friendly-pilot").length!==4 ||
            document.querySelectorAll(".match-aircraft-label.hostile-pilot").length!==5)
            throw new Error("Team patrol needs one relative team marker per bot");
        if(spawnSlot!==station || Math.hypot(flight.x-x,flight.y-y,flight.z-z)>9)
            throw new Error("Local multiplayer moved the player away from the preview");
        const occupied=[station];
        for(const bot of matchAircraft){
            const start=stationPosition(bot.station), p=bot.root.position;
            if(occupied.includes(bot.station) || Math.hypot(start.x-p.x,start.z-p.z)>9)throw new Error("Overlapping or incorrect start");
            occupied.push(bot.station);
        }
        for(let seat=1;seat<=2;seat++){
            const p=scene.getObjectByName("Patrol bot "+seat)!.position;
            camera.lookAt(p.x,p.y,p.z);
            updateAim(pilot);
            const label=labels[seat-1];
            if(label.getBoundingClientRect().width<=0 || !label.textContent.startsWith("Bot "+seat+" · "))
                throw new Error("Visible aircraft is missing its callsign and distance");
        }
        const bot=scene.getObjectByName("Patrol bot 1")!,botZ=bot.position.z;
        await page.step(16);
        if(botZ-bot.position.z<10 || !document.getElementById("patrol-mission")!.textContent.includes("Gold"))throw new Error("Bot flight or team display");
        if(map===0){
            await page.keyboard.press("Escape");
            await page.locator("#leave-local").click();
        }else{
            match.remaining=.01;
            await page.step(3);
        }
        if(document.querySelectorAll(".match-aircraft-label").length!==0)throw new Error("Stale aircraft markers");
        if(match.active || scene.getObjectByName("Patrol bot 1"))throw new Error("Round cleanup");
        await page.locator("#map-choice").click();
    }
    for(let mode=1;mode<=2;mode++){
        await page.locator("#rule-mode").click();
        await page.locator("#local-launch").click();
        const relation=mode===1?".hostile-pilot":".friendly-pilot";
        if(document.querySelectorAll(".match-aircraft-label"+relation).length!==9)
            throw new Error("Incorrect formation or free-for-all markers");
        if(mode===1 && document.getElementById("patrol-mission")!.textContent!=="20:00")
            throw new Error("Timed free-for-all should show only the clock");
        match.remaining=.01;
        await page.step(3);
    }
    for(let i=0;i<9;i++)await page.locator("#bot-less").click();
    await page.locator("#local-launch").click();
    if(!match.active || scene.getObjectByName("Patrol bot 1"))throw new Error("Zero-bot flight");
}
