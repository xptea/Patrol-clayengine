import "../main";
import type { Page } from "clay/render";
import { flight } from "../src/flight";
import { centerAim } from "../src/pilot";
import { hitPracticePlane, seeker } from "../src/practice-plane";

function check(id:string, expected:string):void {
    const row=document.getElementById(id)!;
    if(row.textContent!==expected || row.getBoundingClientRect().width<=0)
        throw new Error(`Expected visible ${expected}, got ${row.textContent}`);
}

export default async function verify(page:Page):Promise<void>{
    await page.waitForFunction(()=>flight.elapsed>.2);
    await page.locator("#single-mode").click();
    await page.locator("#launch").click();
    flight.y=1100;flight.pitch=0;centerAim();
    await page.step(2);
    check("missile-stock","MSL 4/4");
    check("flare-status","FLR 5/5");
    check("bomb-stock","BOMB 1/1");
    seeker.enabled=true;
    hitPracticePlane(seeker.generation);
    await page.step(1);
    if(document.getElementById("seeker-status")!.textContent!=="")throw new Error("Stale seeker message");
    await page.keyboard.press("Digit1");
    await page.step(65);
    await page.keyboard.press("Digit1");
    check("missile-stock","MSL 2/4 · 4s 5s");
    await page.keyboard.press("Digit2");
    check("bomb-stock","BOMB 0/1");
    check("bomb-state","30s");
    for(let i=0;i<5;i++)await page.keyboard.press("KeyX");
    check("flare-status","FLR 0/5 · 30s");
    await page.screenshot({path:"stores-reloading.png"});
    await page.waitForFunction(()=>document.getElementById("missile-stock")!.textContent==="MSL 4/4");
    await page.waitForFunction(()=>document.getElementById("flare-status")!.textContent==="FLR 0/5 · 1s");
    check("bomb-stock","BOMB 0/1");
    check("bomb-state","1s");
    await page.waitForFunction(()=>document.getElementById("flare-status")!.textContent==="FLR 5/5");
    check("bomb-stock","BOMB 1/1");
}
