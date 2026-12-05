import "../main";
import type { Page } from "clay/render";
import { flight } from "../src/flight";
import { match, matchAircraft, downBot } from "../src/match-flight";
import { outsidePatrol } from "../src/world";

export default async function check(page:Page):Promise<void> {
    await page.waitForFunction(()=>flight.elapsed>.1);
    await page.locator("#single-mode").click();
    if(document.getElementById("solo-bot-count")!.textContent!=="1")throw new Error("Default bot count");
    for(let i=0;i<10;i++)await page.locator("#solo-bot-more").click();
    if(document.getElementById("solo-bot-count")!.textContent!=="9")throw new Error("Bot limit");
    await page.locator("#launch").click();
    if(!match.solo || matchAircraft.length!==9)throw new Error("Singleplayer roster");
    for(const bot of matchAircraft) {
        const p=bot.root.position;
        const forward=(p.x-flight.x)*Math.sin(flight.heading)-(p.z-flight.z)*Math.cos(flight.heading);
        if(forward>0 || outsidePatrol(p.x,p.z))throw new Error("Bot spawned ahead or outside the tile");
    }
    const headings=matchAircraft.map(bot=>bot.heading);
    const turns=matchAircraft.map(bot=>bot.turnRate);
    await page.step(30);
    for(let i=0;i<headings.length;i++){
        const bot=matchAircraft[i];
        if(Math.abs(bot.heading-headings[i])>.181 || Math.abs(bot.turnRate-turns[i])>.29 || bot.speed>112)
            throw new Error("Bot exceeded flight speed or steering limits");
    }
    const victim=matchAircraft[0];
    victim.age=3;
    victim.heading=0;
    victim.root.position.set(0,850,200);
    flight.x=0;flight.y=850;flight.z=115;
    await page.step(1);
    if(victim.breakTime<=0 || Math.abs(victim.root.position.z-200)>5 ||
        Math.abs(victim.root.position.y-850)>1 || Math.abs(victim.heading)>.04)
        throw new Error("Bot snapped during a close pass");
    downBot(victim,true);
    await page.step(4);
    if(!victim.wreck?.visible || !victim.wreckSmoke?.enabled)throw new Error("Missing wreck");
    await page.waitForFunction(()=>matchAircraft.some(bot=>bot.fire));
    await page.waitForFunction(()=>victim.life>1 || matchAircraft.some(bot=>bot.kills>0));
    await page.keyboard.press("Escape");
    await page.locator("#leave-local").click();
    if(match.active || document.getElementById("brief-mode")!.textContent!=="Singleplayer")throw new Error("Solo room cleanup");
    console.log("Solo bot count, separated starts, combat and wreck checked");
}
