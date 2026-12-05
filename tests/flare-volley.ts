import "../main";
import type { Page } from "clay/render";
import { fireMissile, missileThreat } from "../src/aircraft";
import { divertsToFlare, opponentFlares, playerFlares } from "../src/flares";
import { flight } from "../src/flight";
import { opponent, seeker, targetExists, targetPosition } from "../src/practice-plane";
import { centerAim } from "../src/pilot";

export default async function flareVolley(page: Page): Promise<void> {
    await page.waitForFunction(()=>flight.elapsed > .15);
    flight.y = 1000;
    flight.pitch = 0;
    centerAim();
    await page.keyboard.press("Enter");
    await page.waitForFunction(()=>targetExists(seeker.generation));
    if (!fireMissile(true)) throw new Error("First rocket failed to launch");
    await page.step(13);
    if (!fireMissile(true)) throw new Error("Second rocket failed to launch");
    await page.step(38);
    opponentFlares.drop(targetPosition.x,targetPosition.y,targetPosition.z,opponent.yaw,opponent.speed);
    await page.waitForFunction(()=>missileThreat.decoys === 1 && seeker.hits === 1);
    let cruise=0, burner=0;
    for (let sample=0;sample<100;sample++) {
        if (divertsToFlare(sample/100,3,.55,0)) cruise++;
        if (divertsToFlare(sample/100,3,.55,1)) burner++;
    }
    if (burner<=0 || burner>=cruise) throw new Error("Afterburner failed to change the decoy odds");
    const first = playerFlares.serial;
    for (let n=1; n<=5; n++) {
        await page.keyboard.press("KeyX");
        let visible=0;
        for (const flare of playerFlares.flares) if (flare.glow.visible) visible++;
        if (visible !== n || playerFlares.remaining !== 5-n || playerFlares.serial !== first+n)
            throw new Error("Each press must eject exactly one flare");
        if (n < 5 && playerFlares.cooldown > 0) throw new Error("Rack began reloading early");
    }
    playerFlares.update(29);
    await page.keyboard.press("KeyX");
    if (playerFlares.serial !== first+5 || playerFlares.cooldown <= 0)
        throw new Error("Rack rearmed before 30 seconds");
    playerFlares.update(1.05);
    await page.keyboard.press("KeyX");
    if (playerFlares.serial !== first+6 || playerFlares.remaining !== 4)
        throw new Error("Rack failed to refill");
}
