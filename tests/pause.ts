import "../main";
import type { Page } from "clay/render";
import { missileCount } from "../src/aircraft";
import { flight } from "../src/flight";
import { soundOn } from "../src/sound";
import { gun } from "../src/gun";
import { bomb } from "../src/bomb";

function visible(node: HTMLElement): boolean {
    let current: HTMLElement | undefined = node;
    while (current !== undefined) {
        const style = window.getComputedStyle(current);
        if (style.display === "none" || style.visibility === "hidden") return false;
        current = current.parentElement;
    }
    const box = node.getBoundingClientRect();
    return box.width > 0 && box.height > 0;
}

function checkFlightScreen(): void {
    if (visible(document.getElementById("pause-menu")!)) throw new Error("Pause menu covers gameplay");
    if (!visible(document.getElementById("pause-button")!)) throw new Error("Pause control is missing");
    for (const selector of [".strip", ".hint", ".key", ".guide-row", "#resume-key", "#sound", "#roll-btn", "#boost-btn", "#fire-btn", "#gun-btn", "#bomb-btn"]) {
        for (const node of document.querySelectorAll(selector)) {
            if (visible(node)) throw new Error("Control legend or menu button visible in flight: " + selector);
        }
    }
}

export default async function checkPause(page: Page): Promise<void> {
    await page.waitForFunction(() => flight.elapsed > 0.1);
    await page.keyboard.press("Enter");
    await page.step(65);
    checkFlightScreen();
    await page.keyboard.press("Escape");
    const menu = document.getElementById("pause-menu")!;
    if (!visible(menu)) throw new Error("Escape did not open the pause menu");
    if (document.activeElement?.id !== "resume") throw new Error("Resume did not receive keyboard focus");
    const guide = document.getElementById("desktop-guide")!;
    const rows = guide.querySelectorAll(".guide-row");
    if (!visible(guide) || visible(document.getElementById("touch-guide")!) || rows.length !== 13) {
        throw new Error("Pause did not reveal the desktop flight controls");
    }
    let bombBinding = false, orbitBinding = false, flareBinding = false;
    for (const row of rows) {
        if (row.querySelector("span")?.textContent === "Drop flares" && row.querySelector("b")?.textContent === "X") flareBinding = true;
        if (!visible(row)) throw new Error("A pause guide row is hidden");
        if (row.querySelector("span")?.textContent === "Manual missile / bomb" && row.querySelector("b")?.textContent === "1 / 2") bombBinding = true;
        if (row.querySelector("span")?.textContent === "Look around" && row.querySelector("b")?.textContent === "HOLD C + MOUSE") orbitBinding = true;
    }
    if (!flareBinding) throw new Error("Pause guide is missing the flare key");
    if (!bombBinding) throw new Error("Pause guide is missing the bomb key");
    if (!orbitBinding) throw new Error("Pause guide is missing the freelook binding");
    const savedTime = flight.elapsed, x = flight.x, y = flight.y, z = flight.z;
    const bank = flight.bank, heading = flight.heading, stores = missileCount();
    const shots = gun.serial, drops = bomb.drops;
    await page.screenshot({ path: "pause.png" });
    await page.locator("#sound").click();
    if (soundOn) throw new Error("Paused sound control failed to mute");
    await page.locator("#sound").click();
    if (!soundOn) throw new Error("Paused sound control did not restore audio");
    const soundBox = document.getElementById("sound")!.getBoundingClientRect();
    await page.mouse.click(soundBox.left + soundBox.width / 2, soundBox.top + soundBox.height / 2, { button: "right" });
    await page.keyboard.press("Digit1");
    await page.keyboard.press("Space");
    await page.waitForTimeout(1000);
    if (flight.elapsed !== savedTime || flight.x !== x || flight.y !== y || flight.z !== z ||
        flight.bank !== bank || flight.heading !== heading || missileCount() !== stores || bomb.drops !== drops) {
        throw new Error("Simulation or weapons changed while paused");
    }
    await page.locator("#resume").click();
    await page.step(24);
    checkFlightScreen();
    if (flight.elapsed <= savedTime || (flight.x === x && flight.z === z)) throw new Error("Flight failed to resume");
    if (missileCount() !== stores || gun.serial !== shots || Math.abs(flight.bank) > 1.4 || flight.boost > 0.1) {
        throw new Error("A menu click reached the aircraft controls");
    }
    const pauseButton=document.getElementById("pause-button")!.getBoundingClientRect();
    await page.touchscreen.tap(pauseButton.left+pauseButton.width/2,pauseButton.top+pauseButton.height/2);
    if (!visible(menu)) throw new Error("The pause button failed to open the menu");
    const secondPause = flight.elapsed;
    await page.step(15);
    if (flight.elapsed !== secondPause) throw new Error("Simulation continued behind the pause button menu");
    await page.keyboard.press("Escape");
    await page.step(24);
    checkFlightScreen();
    if (flight.elapsed <= secondPause || Math.abs(flight.bank) > 1.4 || missileCount() !== stores || gun.serial !== shots) {
        throw new Error("Escape resume or pause-click input routing failed");
    }
    await page.keyboard.press("Escape");
    if(!visible(document.getElementById("quit-game")!))throw new Error("Quit Game is missing");
    await page.locator("#main-menu").click();
    if(visible(menu) || !visible(document.getElementById("mode-screen")!) || visible(document.getElementById("pause-button")!))
        throw new Error("Pause Main Menu failed to leave the flight");
    await page.keyboard.press("Enter");
    await page.step(24);
    checkFlightScreen();
    console.log("Pause passed for Escape, menu clicks, focus, sound, frozen simulation and flight controls");
}
