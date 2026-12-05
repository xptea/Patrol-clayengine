import type { Page } from "clay/render";
import { scene } from "clay";
import { camera } from "../src/cameras";
import { missileCount, updateAircraft } from "../src/aircraft";
import { presentFrame } from "../src/display";
import { exhaustState } from "../src/exhaust-shimmer";
import { closeTitle, showLoading, updateDeck } from "../src/interface";
import { crash, flight } from "../src/flight";
import { buildWorldStep, paintWorld } from "../src/world";

let ready = false;

export function update(dt: number): void {
    if (!ready) {
        const progress = buildWorldStep();
        showLoading(progress);
        ready = progress >= 1;
    }
    presentFrame(dt, ready);
}

function aircraft(dt: number, boost: number, visible: boolean): void {
    flight.boost = boost;
    updateAircraft(dt, flight.x, flight.y, flight.z, flight.heading, flight.pitch, flight.bank, boost, visible);
}

function setExhaust(port: boolean, starboard: boolean): void {
    const left = scene.getObjectByName("Port exhaust shimmer");
    const right = scene.getObjectByName("Starboard exhaust shimmer");
    if (!left || !right) throw new Error("Missing exhaust meshes");
    left.visible = port;
    right.visible = starboard;
}

async function photograph(page: Page, name: string): Promise<void> {
    await page.step(2);
    await page.screenshot({ path: name + ".png" });
}

// Motion, world time, camera and aircraft stay frozen between each pair.
// Differences therefore isolate the refracted scenery from the animated flame.
async function pair(page: Page, name: string): Promise<void> {
    setExhaust(false, false);
    await photograph(page, name + "-off");
    setExhaust(true, true);
    await photograph(page, name + "-on");
}

function quarterView(): void {
    camera.position.set(flight.x - 30, flight.y + 13, flight.z + 29);
    camera.lookAt(flight.x, flight.y, flight.z + 3);
}

export default async function heatHaze(page: Page): Promise<void> {
    await page.waitForFunction(() => ready);
    await page.waitForFunction(() => document.getElementById("loader") !== undefined);
    showLoading(1);
    closeTitle();
    flight.x = 164;
    flight.y = 117;
    flight.z = -470;
    flight.pitch = 0;
    flight.bank = 0;
    flight.heading = 0;
    flight.elapsed = 17;
    flight.speed = 134;
    flight.clearance = 100;
    camera.fov = 48;
    camera.updateProjectionMatrix();
    quarterView();
    let previousSpeed=0;
    for (const throttle of [0,.5,1,1.1]) {
        flight.throttle=throttle;
        const boost=throttle>1?1:0;
        const before=exhaustState.value.x;
        aircraft(0,boost,true);
        if (exhaustState.value.x!==before) throw new Error("Changing throttle jumped the heat waves");
        aircraft(.12,boost,true);
        const speed=(exhaustState.value.x-before)/.12;
        if (speed<=previousSpeed) throw new Error("Shimmer failed to accelerate with throttle and boost");
        previousSpeed=speed;
    }
    flight.throttle=0;
    aircraft(.38, 0, true);
    updateDeck(missileCount());
    paintWorld(17, flight.x, flight.y, flight.z, 0, true);
    await page.step(12);

    await pair(page, "haze-idle");
    flight.throttle=1.1;
    aircraft(0, 1, true);
    await pair(page, "haze-boost");
    setExhaust(true, false);
    await photograph(page, "haze-port");
    setExhaust(false, true);
    await photograph(page, "haze-starboard");
    setExhaust(true, true);

    const jet = scene.getObjectByName("Patrol | Kestrel 07");
    if (!jet) throw new Error("Missing aircraft");
    jet.visible = false;
    await photograph(page, "haze-background");
    jet.visible = true;

    aircraft(.27, 1, true);
    await pair(page, "haze-next-phase");
    flight.throttle=1;
    aircraft(.12,0,true);
    camera.position.set(flight.x-.55, flight.y+7.6, flight.z+32);
    camera.lookAt(flight.x,flight.y,flight.z-280);
    camera.fov=52;
    camera.updateProjectionMatrix();
    await pair(page, "haze-chase");

    quarterView();
    crash.active = true;
    crash.x = flight.x;
    crash.y = flight.y;
    crash.z = flight.z;
    aircraft(0, 1, true);
    updateDeck(missileCount());
    if (jet.visible) throw new Error("The destroyed aircraft still emits exhaust");
    await pair(page, "haze-crash");
}
