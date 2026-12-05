import { combatCue, emitCombat, onlineCombat, projectileId } from "./combat-sync";
import type { CombatCue } from "./combat-sync";
import { ColorSequence, NumberRange, NumberSequence, ParticleEmitter, scene } from "clay";
import { Color, IcosahedronGeometry, Mesh, MeshBasicMaterial, Vector3 } from "three";
import { brush } from "./particle-brush";
import { clips, playWorldSound } from "./world-sound";

const geometry = new IcosahedronGeometry(.85, 1);
const material = new MeshBasicMaterial({ color: 0xffe1a0, toneMapped: false });

// Arcade contest between a visible flare and the target exhaust. Each
// discharge gives each missile its own repeatable chance to switch.
export function divertsToFlare(launchRoll:number, releaseId:number, flareScore:number, boost:number):boolean {
    const roll=(launchRoll+(releaseId-1)*.381966)%1;
    return roll < flareScore*(1-.55*boost);
}

export class Flare {
    readonly glow = new Mesh(geometry, material);
    readonly trail = new ParticleEmitter();
    readonly velocity = new Vector3();
    age = 4;
    releaseId = 0;
    constructor() {
        this.glow.visible = false;
        this.glow.name = "Countermeasure flare";
        this.trail.enabled = false;
        this.trail.texture = brush;
        this.trail.rate = 50;
        this.trail.size = new NumberSequence(2.5, 7);
        this.trail.color = new ColorSequence(new Color(0xffc77a), new Color(0xafa2a4));
        this.trail.transparency = new NumberSequence(.1, 1);
        this.trail.lifetime = new NumberRange(.4, 1.45);
        scene.add(this.glow);
        scene.add(this.trail);
    }
    drop(x:number, y:number, z:number, heading:number, speed:number, spread:number): void {
        this.age = 0;
        this.glow.visible = true;
        this.glow.position.set(x - Math.sin(heading)*8 + Math.cos(heading)*spread, y-2,
            z + Math.cos(heading)*8 + Math.sin(heading)*spread);
        this.trail.position.copy(this.glow.position);
        playWorldSound(clips.flare,this.glow.position.x,this.glow.position.y,this.glow.position.z,.52,55);
        const sideways = spread * 12;
        this.velocity.set(Math.sin(heading)*speed*.62 + sideways*Math.cos(heading), -18 - 2*Math.abs(spread),
            -Math.cos(heading)*speed*.62 + sideways*Math.sin(heading));
        this.trail.enabled = true;
        this.trail.emit(12);
    }
    update(dt:number): void {
        if (this.age >= 4) return;
        this.age += dt;
        this.glow.visible = this.age < 2.1;
        this.trail.enabled = this.glow.visible;
        this.velocity.y -= 13 * dt;
        this.glow.position.addScaledVector(this.velocity, dt);
        this.glow.scale.setScalar(1.4 + .35 * Math.sin(this.age * 67));
        this.trail.position.copy(this.glow.position);
    }
    reset(): void {
        this.age = 4;
        this.glow.visible = false;
        this.trail.enabled = false;
        this.trail.clear();
    }
}
class FlareRack {
    readonly flares: Flare[] = [];
    cooldown = 0;
    serial = 0;
    remaining: number;

    constructor(count: number, readonly reloadSeconds: number, private readonly broadcast=false) {
        this.remaining = count;
        for (let i = 0; i < count; i++) this.flares.push(new Flare());
    }

    drop(x: number, y: number, z: number, heading: number, speed: number): void {
        if (this.cooldown > 0) return;
        const index = this.flares.length - this.remaining;
        const spread=index%2===0?-2:2;
        this.flares[index].releaseId = this.serial + 1;
        this.flares[index].drop(x,y,z,heading,speed,spread);
        if(this.broadcast && onlineCombat)emitCombat(combatCue("flare",projectileId(),x,y,z,speed,0,0,spread,heading,0,this.serial+1));
        this.remaining--;
        this.serial++;
        if (this.remaining === 0) this.cooldown = this.reloadSeconds;
    }

    update(dt: number): void {
        this.cooldown = Math.max(0,this.cooldown-dt);
        if (this.cooldown <= .000001 && this.remaining === 0) {
            this.cooldown = 0;
            this.remaining = this.flares.length;
        }
        for (const flare of this.flares) flare.update(dt);
    }

    reset(): void {
        this.cooldown = 0;
        this.remaining = this.flares.length;
        for (const flare of this.flares) flare.reset();
    }
}
export const playerFlares = new FlareRack(5,30,true);
export const opponentFlares = new FlareRack(1,3.5);

export const remoteFlares=Array.from({length:8},()=>new FlareRack(5,30));
export function receiveFlare(seat:number,c:CombatCue):void {
    const rack=remoteFlares[seat];
    rack.serial=c.detail;
    const flare=rack.flares[(rack.serial-1)%rack.flares.length];
    flare.releaseId=rack.serial;
    flare.drop(c.x,c.y,c.z,c.yaw,c.vx,c.pitch);
}
