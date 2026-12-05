import "../main";
import type { Page } from "clay/render";
import { flight } from "../src/flight";
import { match } from "../src/match-flight";

export default async function verify(page:Page):Promise<void> {
    await page.waitForFunction(()=>flight.elapsed>.1);
    await page.locator("#multi-mode").click();
    await page.locator("#join-room").click();
    const field=document.getElementById("room-address");
    if(field instanceof HTMLInputElement)field.value="invalid";
    await page.locator("#room-submit").click();
    if (document.getElementById("room-feedback")!.textContent!=="Enter the host’s relay IPv4 address.")
        throw new Error("Join Room did not validate the relay address");
    await page.screenshot({path:"join-room.png"});
    await page.locator("#back-to-modes").click();
    await page.locator("#create-room").click();
    if (document.getElementById("room-address-label")!.getBoundingClientRect().height>0 ||
        document.getElementById("room-submit")!.textContent!=="Create Room") throw new Error("Create Room opened the guest form");
    await page.locator("#back-to-modes").click();
    await page.screenshot({path:"multiplayer-room-actions.png"});
    await page.locator("#local-launch").click();
    if (!match.active) throw new Error("Local match unavailable after leaving room setup");
}
