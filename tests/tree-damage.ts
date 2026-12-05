import type { Page } from "clay/render";
import { camera } from "../src/cameras";
import { presentFrame } from "../src/display";
import { clearStrikes, explodeAirframe, impactSerial, strike, updateStrikes } from "../src/impact";
import { buildWorldStep, groundHeight, paintWorld, readStandingTree, terrainHeight } from "../src/world";

const hillX = 304, hillZ = -471;
const remoteX = -383, remoteZ = -847;
const waterX = 610, waterZ = 72;
const cellSize = 16, tileWidth = 6144;
const root = { x: 0, y: 0, z: 0, kind: 0 };
let ready = false;
let anchorX = hillX, anchorZ = hillZ;

export function update(dt: number): void {
    if (!ready) ready = buildWorldStep() >= 1;
    paintWorld(4, anchorX, 283, anchorZ, 0, false);
    presentFrame(dt, ready);
}

interface Tree {
    ix: number;
    iz: number;
    x: number;
    y: number;
    z: number;
    kind: number;
}

function stand(x: number, z: number, inner: number, outer: number): Tree[] {
    const occupants: Tree[] = [];
    for (let iz = Math.floor((z - outer) / cellSize); iz <= Math.floor((z + outer) / cellSize); iz++) {
        for (let ix = Math.floor((x - outer) / cellSize); ix <= Math.floor((x + outer) / cellSize); ix++) {
            if (!readStandingTree(ix, iz, root)) continue;
            const range = Math.hypot(root.x - x, root.z - z);
            if (range >= inner && range <= outer) {
                occupants.push({ ix, iz, x: root.x, y: root.y, z: root.z, kind: root.kind });
            }
        }
    }
    return occupants;
}

function removed(trees: Tree[]): Tree[] {
    return trees.filter(tree => !readStandingTree(tree.ix, tree.iz, root));
}

function intact(trees: Tree[], where: string): void {
    if (trees.length === 0) throw new Error("Invalid empty forest fixture at " + where);
    for (const tree of trees) {
        if (!readStandingTree(tree.ix, tree.iz, root) || root.x !== tree.x ||
            root.y !== tree.y || root.z !== tree.z || root.kind !== tree.kind) {
            throw new Error("Undamaged tree changed at " + where);
        }
    }
}

function stayCleared(trees: Tree[]): void {
    if (removed(trees).length !== trees.length) throw new Error("A destroyed tree grew back");
}

function age(seconds: number): void {
    const steps = Math.round(seconds * 60);
    for (let i = 0; i < steps; i++) updateStrikes(1 / 60);
}

async function frame(page: Page, path: string, x: number, z: number,
                     dx: number, dy: number, dz: number): Promise<void> {
    const y = groundHeight(x, z);
    anchorX = x;
    anchorZ = z;
    camera.position.set(x + dx, y + dy, z + dz);
    camera.up.set(0, 1, 0);
    camera.lookAt(x, y + 7, z);
    await page.step(2);
    await page.screenshot({ path: path + ".png" });
}

export default async function verifyTreeDamage(page: Page): Promise<void> {
    await page.waitForFunction(() => ready);
    camera.fov = 50;
    camera.updateProjectionMatrix();

    const hillside = stand(hillX, hillZ, 0, 65);
    const surrounding = stand(hillX, hillZ, 80, 180);
    const otherIsland = stand(remoteX, remoteZ, 0, 65);
    const repeatedTile = stand(hillX + tileWidth, hillZ, 0, 65);
    if (hillside.length < 8 || otherIsland.length < 8 || repeatedTile.length !== hillside.length) {
        throw new Error("The test needs two wooded island sites and their repeated landscape");
    }
    if (terrainHeight(waterX, waterZ) > -15 || stand(waterX, waterZ, 0, 35).length > 0) {
        throw new Error("The water fixture must be clear of trees");
    }

    await frame(page, "trees-hillside-before", hillX, hillZ, -75, 85, 100);
    await frame(page, "trees-reverse-before", hillX, hillZ, 85, 117, -61);
    await frame(page, "trees-distant-before", remoteX, remoteZ, 2, 140, 8);
    await frame(page, "trees-adjacent-before", hillX + tileWidth, hillZ, -75, 85, 100);

    const serial = impactSerial();
    anchorX = hillX;
    anchorZ = hillZ;
    await page.step(2);
    strike(hillX, hillZ, false, 195, -210, -280);
    age(0.42);
    await frame(page, "trees-hillside-impact", hillX, hillZ, -75, 85, 100);
    const clearing = removed(hillside);
    if (impactSerial() !== serial + 1 || clearing.length < 3 || clearing.length === hillside.length) {
        throw new Error("Expected a localized missile clearing within the wooded hillside");
    }

    // All smoke, ground effects and thrown branches have finished. These views
    // isolate persistent vegetation damage from the temporary blast artwork.
    age(22);
    clearStrikes();
    await frame(page, "trees-hillside-after", hillX, hillZ, -75, 85, 100);
    await frame(page, "trees-reverse-after", hillX, hillZ, 85, 117, -61);
    await frame(page, "trees-distant-after", remoteX, remoteZ, 2, 140, 8);
    await frame(page, "trees-adjacent-after", hillX + tileWidth, hillZ, -75, 85, 100);
    intact(surrounding, "the surrounding hillside");
    intact(otherIsland, "the other island");
    intact(repeatedTile, "the next world tile");
    stayCleared(clearing);

    await frame(page, "trees-water-before", waterX, waterZ, 0, 125, 7);
    strike(waterX, waterZ, true, -250, -180, -220);
    age(22);
    clearStrikes();
    await frame(page, "trees-water-after", waterX, waterZ, 0, 125, 7);
    intact(otherIsland, "forest after a deep-water hit");
    if (removed(hillside).length !== clearing.length) throw new Error("A water impact altered the hillside");

    await frame(page, "trees-hillside-return", hillX, hillZ, -75, 85, 100);
    stayCleared(clearing);
    explodeAirframe(remoteX, groundHeight(remoteX, remoteZ), remoteZ, 0.1, false, 84, -45, -120);
    const wreckClearing = removed(otherIsland);
    if (wreckClearing.length < 3) throw new Error("A ground crash did not clear the second grove");
    intact(repeatedTile, "the repeated hillside after both impacts");
    stayCleared(clearing);
    console.log("TREE_DAMAGE_PASS missile", clearing.length, "of", hillside.length,
                "crash", wreckClearing.length, "of", otherIsland.length, "unaffected neighbors", surrounding.length);
}
