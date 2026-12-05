import "../main";
import type { Page } from "clay/render";
import { crash, flight } from "../src/flight";
import { centerAim } from "../src/pilot";
import { MatchBot, match, matchAircraft, sightBot } from "../src/match-flight";
import { seeker } from "../src/practice-plane";
import { missileCount, missileThreat } from "../src/aircraft";

function positionBehind(bot:MatchBot, distance:number):void {
    const p=bot.root.position, v=bot.velocity;
    const yaw=Math.atan2(v.x,-v.z);
    flight.heading=yaw;flight.pitch=Math.atan2(v.y,Math.hypot(v.x,v.z));flight.bank=0;
    flight.x=p.x-Math.sin(yaw)*distance;flight.z=p.z+Math.cos(yaw)*distance;
    flight.y=p.y-Math.tan(flight.pitch)*distance;
    flight.speed=88;flight.climb=v.y;
    centerAim();
}

export default async function verify(page:Page):Promise<void> {
    await page.waitForFunction(()=>flight.elapsed>.1);
    await page.locator("#multi-mode").click();
    await page.locator("#bot-more").click();
    await page.locator("#local-launch").click();
    await page.step(2);
    const first=matchAircraft[0],friendly=matchAircraft[1],second=matchAircraft[2];
    const board=document.getElementById("match-scoreboard")!;
    const rows=document.getElementById("scoreboard-rows")!;
    positionBehind(first,210);
    await page.keyboard.down("AltLeft");
    await page.keyboard.press("KeyX");
    await page.keyboard.up("AltLeft");
    await page.step(30);
    if (!seeker.locked || sightBot!==first || document.getElementById("seeker-marker")!.style.display!=="block")
        throw new Error("No lock on the hostile bot ahead");
    await page.keyboard.press("Space");
    if (missileCount()!==3) throw new Error("Guided launch did not leave its rail");
    positionBehind(second,65);
    await page.step(170);
    if (!first.down || second.down || Number(match.kills)!==1) throw new Error("Missile lost its original bot when the player looked away");
    positionBehind(second,58);
    await page.mouse.down({button:"left"});
    for(let i=0;i<40 && !second.down;i++) {
        positionBehind(second,58);
        await page.step(2);
    }
    await page.mouse.up({button:"left"});
    if (!second.down || second.damage.total===0 || Number(match.kills)!==2 || friendly.damage.total!==0)
        throw new Error("Cannon burst failed to damage and score its own target");
    await page.keyboard.down("Tab");
    await page.step(2);
    if (board.style.display!=="block" || rows.children.length!==4 || rows.children[0].textContent!=="You2")
        throw new Error("Held scoreboard did not rank the player first");
    await page.screenshot({path:"bot-match-scoreboard.png"});
    await page.keyboard.up("Tab");
    await page.step(2);
    if (board.style.display==="block") throw new Error("Scoreboard stayed open after Tab was released");
    positionBehind(friendly,0);
    await page.step(3);
    if (!crash.collision || !crash.active || !friendly.down || Number(match.kills)!==2)
        throw new Error("Crossing a friendly aircraft did not crash both without kill credit");
    await page.waitForFunction(()=>!crash.active && !first.down);
    first.cooldown=0;
    first.age=3;
    first.heading=0;
    first.root.position.set(0,630,400);
    first.root.rotation.set(0,0,0,"YXZ");
    first.velocity.set(0,0,-88);
    second.root.visible=false;
    for (let i=0;i<90 && !missileThreat.incoming;i++) {
        positionBehind(first,-240);
        await page.step(2);
    }
    if (!missileThreat.incoming) throw new Error("Hostile bot did not launch at the player");
    await page.step(180);
    if (!crash.active || first.kills!==1) throw new Error("Hostile missile did not credit its pilot once");
    await page.keyboard.down("Tab");
    await page.step(2);
    if (board.style.display!=="block" || rows.children[1].textContent!=="Bot 11")
        throw new Error("Scoreboard missed the bot kill during respawn");
    await page.keyboard.up("Tab");
    match.remaining=.001;
    await page.step(3);
    for(let i=0;i<3;i++) await page.locator("#bot-less").click();
    await page.locator("#local-launch").click();
    await page.keyboard.press("Alt+KeyX");
    await page.step(24);
    if (!seeker.enabled || seeker.locked || document.getElementById("seeker-status")!.textContent!=="IR SEARCH")
        throw new Error("Empty patrol could not search or locked a missing bot");
    await page.keyboard.down("Tab");
    await page.step(2);
    if (Number(rows.children.length)!==1 || String(rows.children[0].textContent)!=="You0")
        throw new Error("Scores carried over to the next match");
    await page.keyboard.up("Tab");
    console.log("Passed bot lock, launch, cannon hits, collision, return fire and held scoreboard");
}
