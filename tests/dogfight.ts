import "../main";
import { scene } from "clay";
import type { Page } from "clay/render";
import { impactSerial, fireMissile, missileThreat } from "../src/aircraft";
import { flight, crash } from "../src/flight";
import { playerFlares } from "../src/flares";
import { opponent, seeker, targetExists, targetPosition, targetVelocity } from "../src/practice-plane";
import { centerAim } from "../src/pilot";

export default async function dogfight(page: Page): Promise<void> {
    await page.waitForFunction(() => flight.elapsed > .15);
    flight.y = 1050;
    flight.pitch = 0;
    centerAim();
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => targetExists(seeker.generation) && targetVelocity.length() > 135);
    await page.step(48);
    const label = document.getElementById("aircraft-label")!;
    if (label.style.display !== "block" || !label.textContent.endsWith(" km"))
        throw new Error("Expected a visible aircraft name and distance without a lock");
    await page.screenshot({path:"dogfight-label.png"});
    await page.waitForFunction(() => opponent.locked);
    const warning = document.getElementById("threat-warning")!;
    if (!warning.textContent.startsWith("ENEMY LOCK")) throw new Error("Enemy lock warning did not appear");
    await page.waitForFunction(() => missileThreat.incoming);
    if (!warning.textContent.startsWith("MISSILE INCOMING")) throw new Error("Incoming warning did not appear");
    await page.step(1);
    const bearing=document.getElementById("bearing-line")!.getBoundingClientRect();
    if(warning.getBoundingClientRect().top<=bearing.bottom)throw new Error("Warning top "+warning.getBoundingClientRect().top+" compass bottom "+bearing.bottom);
    await page.screenshot({path:"dogfight-incoming.png"});
    // Wait until the active rocket closes far enough to see the flare.
    await page.waitForFunction(() => {
        for (const obj of scene.children) {
            if (obj.name === "Fired missile" && obj.visible &&
                Math.hypot(obj.position.x-flight.x,obj.position.y-flight.y,obj.position.z-flight.z) < 290) return true;
        }
        return false;
    });
    const beforeFlare=impactSerial();
    await page.keyboard.press("KeyX");
    let visibleFlares = 0;
    for (const flare of playerFlares.flares) if (flare.glow.visible) visibleFlares++;
    if (visibleFlares !== 1 || playerFlares.remaining !== 4 || seeker.enabled)
        throw new Error("X must deploy one flare");
    await page.waitForFunction(() => missileThreat.decoys > 0);
    await page.waitForFunction(()=>impactSerial()>beforeFlare && !playerFlares.flares[0].glow.visible);
    await page.step(8);
    if (missileThreat.incoming || crash.active) throw new Error("A diverted missile kept threatening the pilot");
    await page.screenshot({path:"dogfight-flare.png"});
    // Set up a head-on pass closer than the rocket's safe separation.
    const heading = flight.heading;
    targetPosition.set(flight.x+25*Math.sin(heading)+16*Math.cos(heading),flight.y,
        flight.z-25*Math.cos(heading)+16*Math.sin(heading));
    opponent.yaw = heading+Math.PI;
    opponent.pitch = 0;
    const hits = seeker.hits;
    if (!fireMissile(true)) throw new Error("Could not set up a close head-on launch");
    await page.step(74);
    if (seeker.hits !== hits || crash.active) throw new Error("Rocket hit before arming or turned back after passing the opponent");
    targetPosition.set(flight.x+25*Math.sin(heading),flight.y,flight.z-25*Math.cos(heading));
    opponent.yaw = heading+Math.PI;
    opponent.pitch = 0;
    await page.waitForFunction(() => crash.falling);
    const pilotWreck = scene.getObjectByName("Falling player wreck")!;
    const enemyWreck = scene.getObjectByName("Wingless wreck")!;
    if (!pilotWreck.visible || !enemyWreck.visible || targetExists(seeker.generation))
        throw new Error("Collision did not break up both jets");
    const startY = crash.y, initialTargetY = targetPosition.y;
    await page.step(30);
    if (crash.y >= startY-1 || targetPosition.y >= initialTargetY-1 || Math.abs(crash.age-.5)>.04)
        throw new Error("Both wrecks must fall during the countdown");
    await page.screenshot({path:"dogfight-collision.png"});
    await page.waitForFunction(() => !crash.falling && seeker.impacts > 0);
    await page.waitForFunction(() => !crash.active);
    console.log("Passed faster opponent, name and range, enemy lock, hostile launch, flare diversion close-range miss and two-aircraft collision");
}
