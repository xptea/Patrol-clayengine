import "../main";
import { centerAim } from "../src/pilot";
import type { Page } from "clay/render";
import { bomb } from "../src/bomb";
import { missileCount } from "../src/aircraft";
import { flight } from "../src/flight";
import { gun } from "../src/gun";

function element(id: string): HTMLElement { return document.getElementById(id)!; }
function readStatus(): void {
    const label = element("bomb-state");
    const expected = bomb.cooldown > 0 ? String(Math.ceil(bomb.cooldown)) + "s" : "READY";
    if (label.textContent !== expected || label.getBoundingClientRect().width <= 0 ||
        element("bomb-btn").getAttribute("aria-disabled") !== (bomb.cooldown > 0 ? "true" : "false"))
        throw new Error("Bomb rack expected " + expected + ", got " + label.textContent + ", width " + label.getBoundingClientRect().width + ", button disabled " + String(element("bomb-btn").getAttribute("aria-disabled")));
}
function checkBottomRight(w: number, h: number): void {
    const station = element("stores").getBoundingClientRect();
    if (station.top < h*.5 ||
        station.bottom > h*.96 || station.right > w*.96)
        throw new Error("Weapon readouts must sit in the bottom right");
    let bottom = station.top;
    for (const id of ["gun-meter","flare-status","missile-stock","bomb-status"]) {
        const rect = element(id).getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0 || rect.top < bottom-.5 || rect.right > station.right+.5)
            throw new Error("Missing or overlapping weapon row: " + id);
        bottom = rect.bottom;
    }
    const icons = element("stores").querySelectorAll("img");
    if (icons.length !== 7) throw new Error("Missing weapon artwork");
    for (const icon of icons) {
        if (icon.getBoundingClientRect().width < 1) throw new Error("Hidden weapon artwork");
    }
}
async function tap(page: Page, id: string): Promise<void> {
    const r = element(id).getBoundingClientRect();
    await page.touchscreen.tap(r.left + r.width / 2, r.top + r.height / 2);
}

export default async function checkBombHUD(page: Page): Promise<void> {
    const viewport = page.viewportSize(), w = viewport.width, h = viewport.height;
    const suffix = "-" + w + "x" + h + ".png";
    await page.waitForFunction(() => flight.elapsed > .2);
    await page.locator("#single-mode").click();
    await page.locator("#launch").click();
    flight.y = 2000;
    flight.pitch = 0; centerAim();
    await page.waitForTimeout(1150);
    readStatus();
    checkBottomRight(w, h);
    const readyLeft = element("bomb-status").getBoundingClientRect().left;
    await page.screenshot({path: "bomb-hud-ready" + suffix});

    const start = bomb.drops, shots = gun.serial, rails = missileCount();
    await page.keyboard.press("Space");
    if (bomb.drops !== start + 1 || element("bomb-state").textContent !== "30s") throw new Error("Space did not start the thirty-second reload");
    readStatus();
    if(Math.abs(element("bomb-status").getBoundingClientRect().left-readyLeft)>1)
        throw new Error("The bomb readout moves when its countdown begins");
    await page.keyboard.press("Space");
    await page.touchscreen.tap(w / 2, h / 2);
    const button = element("bomb-btn").getBoundingClientRect();
    const msl = element("fire-btn").getBoundingClientRect();
    if (button.left < 1 || button.width < 39 || button.height < 39 || msl.right > w ||
        button.right > element("gun-btn").getBoundingClientRect().left || button.bottom >= element("stores").getBoundingClientRect().top)
        throw new Error("Touch bomb control overlaps another control or readout");
    await tap(page, "bomb-btn");
    if (bomb.drops !== start + 1) throw new Error("Repeated inputs restarted bomb reloading");
    await page.screenshot({path: "bomb-hud-touch" + suffix});
    await tap(page, "pause-button");
    const saved = bomb.cooldown;
    const touchGuide = element("touch-guide");
    let foundBinding = false;
    for (const row of touchGuide.querySelectorAll(".guide-row")) {
        if (row.querySelector("span")?.textContent === "Drop bomb / flare" && row.querySelector("b")?.textContent === "TAP BOMB / FLR") foundBinding = true;
    }
    const resume = element("resume").getBoundingClientRect();
    if (!foundBinding || touchGuide.getBoundingClientRect().height < 1 ||
        resume.bottom > h || element("in-flight-hud").style.display !== "none") throw new Error("Touch pause guide layout failed");
    await page.screenshot({path: "bomb-hud-guide" + suffix});
    if (bomb.cooldown !== saved) throw new Error("Bomb timer advanced while paused");
    await tap(page, "resume");
    flight.y = 1000;
    flight.pitch = 0;
    centerAim();
    await page.waitForFunction(() => bomb.cooldown <= 1);
    if (element("bomb-state").textContent !== "1s")
        throw new Error("Last second is missing from the countdown: " + element("bomb-state").textContent + ", rack " + String(bomb.cooldown));
    readStatus();
    await page.waitForFunction(() => bomb.cooldown === 0);
    readStatus();
    await tap(page, "bomb-btn");
    readStatus();
    if (bomb.drops !== start + 2 || gun.serial !== shots || missileCount() !== rails || flight.boost > .1)
        throw new Error("Touch release did not independently drop the rearmed bomb");
    console.log("Bomb HUD passed with keyboard, touch, pause and full reload", w, h);
}
