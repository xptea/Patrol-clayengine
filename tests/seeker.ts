import "../main";
import { lockTone } from "../src/sound";
import { scene } from "clay";
import type { Page } from "clay/render";
import { flight } from "../src/flight";
import { pilot, centerAim } from "../src/pilot";
import { seeker, targetPosition, targetExists } from "../src/practice-plane";
import { missileCount } from "../src/aircraft";
import { bomb } from "../src/bomb";
import { gun } from "../src/gun";

export default async function run(page: Page): Promise<void> {
    await page.waitForFunction(() => flight.elapsed > .15);
    flight.y = 750;
    await page.keyboard.press("Enter");
    await page.keyboard.down("AltLeft");
    await page.keyboard.press("KeyX");
    await page.keyboard.up("AltLeft");
    await page.waitForFunction(() => seeker.locked);
    if (!lockTone.isPlaying || !lockTone.getLoop() || lockTone.getVolume() > .2) throw new Error("Expected a quiet sustained lock tone");
    const marker = document.getElementById("seeker-marker")!;
    if (marker.style.display !== "block") throw new Error("Confirmed lock has no target marker");
    const circle = scene.getObjectByName("Seeker search circle")!;
    if (!circle.visible) throw new Error("Seeker enabled without its search circle");
    await page.screenshot({path:"seeker-circle.png"});
    const x = flight.x;
    flight.x += 1500;
    await page.step(2);
    if (seeker.locked || marker.style.display === "block") throw new Error("Out-of-range target retained its lock");
    if (lockTone.isPlaying) throw new Error("Lock tone remained active during search");
    flight.x = x;
    await page.waitForFunction(() => seeker.locked);
    const stores = bomb.drops;
    const launchTime = flight.elapsed;
    await page.keyboard.press("Space");
    if (missileCount() !== 3 || bomb.drops !== stores) throw new Error("Locked launch used the wrong store");
    await page.waitForFunction(() => seeker.hits === 1);
    if (document.getElementById("combat-result")!.textContent !== "Aircraft destroyed")
        throw new Error("Missile kill did not show an aircraft destruction confirmation");
    if (flight.elapsed - launchTime < 1.0) throw new Error("Locked shot arrived too quickly");
    const wreck = scene.getObjectByName("Practice aircraft")!;
    const initialHeight = targetPosition.y;
    if (!wreck.visible || targetExists(seeker.generation)) throw new Error("Hit aircraft must fall and stop accepting locks");
    const wingless = scene.getObjectByName("Wingless wreck")!;
    if (!wingless.visible) throw new Error("The damaged aircraft kept its wings");
    for (const piece of wreck.children) {
        if (piece !== wingless && piece.visible) throw new Error("Intact airframe visible during the fall");
    }
    await page.step(10);
    await page.screenshot({path:"practice-plane-hit.png"});
    await page.keyboard.press("Space");
    if (missileCount() !== 3 || bomb.drops !== stores) throw new Error("Unlocked launch consumed a missile");
    await page.keyboard.press("Digit1");
    if (missileCount() !== 2 || seeker.locked) throw new Error("Manual release during search failed");
    await page.keyboard.press("Digit2");
    if (bomb.drops !== stores + 1) throw new Error("2 failed to drop the big bomb with the seeker on");
    await page.keyboard.down("AltLeft");
    await page.keyboard.press("KeyX");
    await page.keyboard.up("AltLeft");
    await page.keyboard.press("Space");
    if (bomb.drops !== stores + 1 || seeker.enabled || circle.visible) throw new Error("Bomb selection failed");
    const shots = gun.serial;
    await page.keyboard.down("Digit2");
    await page.step(6);
    await page.keyboard.up("Digit2");
    await page.step(10);
    await page.keyboard.press("Digit1");
    if (missileCount() !== 1 || gun.serial !== shots) throw new Error("Quick launch fired the wrong weapon");
    flight.pitch = 0;
    centerAim();
    await page.keyboard.down("ControlLeft");
    await page.step(145);
    await page.keyboard.up("ControlLeft");
    if (pilot.throttle !== 0 || document.getElementById("throttle")!.textContent !== "THR 0%")
        throw new Error("Throttle did not reach idle");
    await page.mouse.wheel(0,-100);
    if (pilot.throttle !== 0) throw new Error("Wheel changed the throttle");
    await page.keyboard.down("ShiftRight");
    await page.waitForFunction(() => pilot.throttle === 1);
    await page.step(6);
    if (document.getElementById("throttle")!.textContent !== "THR 100%")
        throw new Error("Full dry throttle was skipped");
    await page.step(90);
    if (Number(pilot.throttle) !== 1.1 || flight.boost < .95 || document.getElementById("throttle")!.textContent !== "THR 110% WEP")
        throw new Error("Full afterburner or percentage display failed");
    await page.keyboard.up("ShiftRight");
    await page.step(1);
    if (Number(pilot.throttle) !== 1 || document.getElementById("throttle")!.textContent !== "THR 100%")
        throw new Error("Releasing Shift did not immediately return WEP to full dry throttle");
    await page.waitForFunction(() => seeker.impacts === 1);
    if (wreck.visible || targetPosition.y >= initialHeight - 20) throw new Error("Wreck failed to descend to impact");
    const wreckId = seeker.generation;
    await page.waitForFunction(() => seeker.generation > wreckId);
    console.log("Passed target lock, hit, unlocked launch rejection, bomb selection, throttle and WEP");
}
