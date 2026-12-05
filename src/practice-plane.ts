import { fleetLayout, phantomFlameInset } from "./fleet-layout";
import { ColorSequence, NumberRange, NumberSequence, ParticleEmitter, scene } from "clay";
import { Color, Quaternion, Vector2, DoubleSide, Group, Mesh, MeshBasicMaterial, RingGeometry, Sprite, SpriteMaterial, Vector3 } from "three";
import { clips, playWorldSound } from "./world-sound";
import { damage, markDamage, resetDamage } from "./aircraft-damage";
import { aircraftContact } from "./air-contact";
import { makeAirframe, makePlume, Panels } from "./airframe";
import { BreakawayWing } from "./breakaway-wing";
import { angleDifference, clamp, crash, flight, opponentWorldContact, worldContactPoint, queueAirCollision } from "./flight";
import { fragment } from "./wreckage";
import { clearPanelDamage, markPanelHit, paintPanelDamage } from "./airframe-hit-effects";
import { brush } from "./particle-brush";
import { explodeAirframe, strike } from "./impact";
import { groundHeight, terrainHeight } from "./world";

const wingPanels = [new Panels(), new Panels()];
const plane = makeAirframe(true, undefined, wingPanels);
const enginePlumes = [makePlume(),makePlume()];
for (let i=0;i<2;i++) {
    const plume=enginePlumes[i];
    plume.position.set(i===0 ? -1.17 : 1.17,-.09,fleetLayout[0].engineZ-phantomFlameInset);
    plane.add(plume);
}
plane.name = "Practice aircraft";
plane.visible = false;
scene.add(plane);
export const opponentRotation = new Quaternion();
let turnRate = 0, bankAngle = 0, breakup = true;
const wreck = makeAirframe(false);
wreck.name = "Wingless wreck";
wreck.visible = false;
plane.add(wreck);
// The ray is already in aircraft-local coordinates. Share the painted geometry at the origin.
const paintedSkin = plane.children[1] as Mesh, brokenSkin = wreck.children[1] as Mesh;
const intactCollider = new Mesh(paintedSkin.geometry, paintedSkin.material);
const wreckCollider = new Mesh(brokenSkin.geometry, brokenSkin.material);
const wings = [new BreakawayWing(wingPanels[0], -1, plane, intactCollider),
    new BreakawayWing(wingPanels[1], 1, plane, intactCollider)];
export function collisionSkin(): Mesh | undefined {
    if (!plane.visible) return undefined;
    return falling && breakup ? wreckCollider : intactCollider;
}
export function missingWings(): boolean { return falling && breakup; }

export const opponent = { locked: false, fire: false, yaw: 0, pitch: 0, speed: 140, boost: 0 };

export const seeker = { enabled: false, locked: false, hits: 0, impacts: 0, generation: 0 };
export const targetPosition = new Vector3();
export const lockCosine = .92;
export const lockRange = 850;
const searchRadius = Math.sqrt(1 - lockCosine * lockCosine);
const searchArea = new Group();
searchArea.name = "Seeker search circle";
searchArea.visible = false;
scene.add(searchArea);

function ring(width: number, color: number, order: number): void {
    const band = new Mesh(new RingGeometry(searchRadius - width, searchRadius + width, 128),
        new MeshBasicMaterial({color, side: DoubleSide, depthTest: false, depthWrite: false, toneMapped: false}));
    band.position.z = -lockCosine;
    band.renderOrder = order;
    searchArea.add(band);
}
ring(.0028, 0x51454b, 900);
ring(.0015, 0xffe1ac, 901);

function updateSearchArea(distance: number): void {
    searchArea.visible = seeker.enabled;
    if (!seeker.enabled) return;
    searchArea.position.set(flight.x, flight.y, flight.z);
    searchArea.rotation.set(flight.pitch, -flight.heading, 0, "YXZ");
    // Draw the cone boundary at the target's distance so it lines up in chase view too.
    searchArea.scale.setScalar(Math.max(1, distance));
}

export const targetVelocity = new Vector3();
let opponentLockTime = 0, attackCooldown = 0, passTime = 0;
let course = 0, age = 0, cooldown = 0, acquired = 0;
let falling = false;
let fallAge = 0;
let rollSign = 1;
const wreckVelocity = new Vector3();
const smoke = new ParticleEmitter();
smoke.name = "Falling aircraft smoke";
smoke.texture = brush;
smoke.rate = 135;
smoke.size = new NumberSequence(3.5, 20);
smoke.color = new ColorSequence(new Color(0x392c32), new Color(0x534653));
smoke.transparency = new NumberSequence(.08, 1);
smoke.lifetime = new NumberRange(2.3, 4.1);
smoke.speed = new NumberRange(1, 4);
smoke.enabled = false;
scene.add(smoke);

const fire = new ParticleEmitter();
fire.name = "Practice aircraft fire";
fire.texture = brush;
fire.rate = 28;
fire.size = new NumberSequence(4, 1.4);
fire.color = new ColorSequence(new Color(0xffef9c), new Color(0xf34b19));
fire.transparency = new NumberSequence(0, .94);
fire.lifetime = new NumberRange(.24, .64);
fire.speed = new NumberRange(5, 18);
fire.spreadAngle = new Vector2(180, 180);
fire.enabled = false;
scene.add(fire);

const flash = new Group();
flash.name = "Airborne fireball";
interface BurstPuff { puff: Sprite; material: SpriteMaterial; }
const burstPuffs: BurstPuff[] = [];
for (let i = 0; i < 15; i++) {
    const material = new SpriteMaterial({
        map: brush, color: i < 9 ? 0x3f3238 : i < 12 ? 0xff872f : 0xffda80,
        transparent: true, depthWrite: false, toneMapped: false
    });
    const puff = new Sprite(material);
    puff.renderOrder = i < 9 ? 410 : 411;
    burstPuffs.push({ puff, material });
    flash.add(puff);
}
const burstVelocity = new Vector3();
flash.visible = false;
scene.add(flash);

const fragments = new Group();
const shards: Mesh[] = [];
for (let i = 0; i < 7; i++) {
    const shard = fragment(i % 3 === 0 ? 0xbfc6ae : 0x616b78, 0x494653);
    shards.push(shard);
    fragments.add(shard);
}
scene.add(fragments);
fragments.visible = false;
const fragmentVelocity = new Vector3();

export function resetPracticePlane(keepWreck: boolean = false): void {
    damage.destroyedUntil = 0;
    damage.feedback = 0;
    opponent.locked = false;
    opponent.fire = false;
    searchArea.visible = false;
    seeker.enabled = false;
    seeker.locked = false;
    acquired = 0;
    if (keepWreck && falling) return;
    clearPanelDamage();
    for (const wing of wings) if (!wing.attached) wing.group.visible = false;
    plane.visible = false;
    fragments.visible = false;
    falling = false;
    fire.enabled = false;
    smoke.enabled = false;
    flash.visible = false;
    fire.clear();
    smoke.clear();
    cooldown = 0;
}
export function damagePracticePlane(part:number,point:Vector3,serial:number): void {
    if (!plane.visible || (part < 2 && !wings[part].attached)) return;
    const lost=markDamage(part);
    markPanelHit(part,point,damage.hits[part],serial);
    if (part < 2 && (damage.wingsLost & (1 << part)) !== 0) {
        wings[part].detach(targetPosition, opponentRotation, targetVelocity);
    }
    paintPanelDamage(plane,0);
    if (!falling && lost) hitPracticePlane(seeker.generation,false,false);
}
export function hitPracticePlane(generation: number, collision: boolean = false, explosive = true): void {
    if (!targetExists(generation)) return;
    seeker.hits++;
    seeker.locked = false;
    acquired = 0;
    falling = true;
    breakup = explosive;
    if (!collision) damage.destroyedUntil = flight.elapsed + 2.5;
    if (explosive) playWorldSound(clips.blast,targetPosition.x,targetPosition.y,targetPosition.z,.9,275);
    opponent.locked = false;
    opponent.fire = false;
    wreckVelocity.copy(targetVelocity);
    if (explosive) {
        for (const wing of wings) wing.detach(targetPosition, opponentRotation, targetVelocity);
        damage.wingsLost = 3;
    }
    for (const part of plane.children) part.visible = explosive ? part === wreck : part !== wreck;
    for (const plume of enginePlumes) plume.visible=false;
    rollSign = damage.wingsLost===2 ? -1 : 1;
    fallAge = 0;
    flash.position.copy(targetPosition);
    flash.scale.setScalar(collision ? 2.15 : 1);
    burstVelocity.copy(wreckVelocity).multiplyScalar(.56);
    if (breakup) paintBurst(0); else flash.visible = false;
    fragments.position.copy(targetPosition);
    fragmentVelocity.copy(wreckVelocity);
    fragments.visible = breakup;
    for (let i=0; i<shards.length; i++) {
        const shard = shards[i];
        shard.position.set(0,0,0);
        shard.rotation.set(i,course+i,0);
        shard.scale.set(2.1,.9,1.2+i%3);
    }
    fire.position.copy(targetPosition);
    smoke.position.copy(targetPosition);
    fire.enabled = breakup;
    smoke.enabled = true;
    if (breakup) fire.emit(collision ? 200 : 110);
    smoke.rate = 135;
    smoke.emit(collision ? 105 : 55);
}
export function targetExists(generation: number): boolean {
    return plane.visible && !falling && generation === seeker.generation;
}
export function practicePlaneVisible():boolean { return plane.visible; }
function paintBurst(dt: number):void {
    flash.visible = fallAge < 1.65;
    if (!flash.visible) return;
    flash.position.addScaledVector(burstVelocity, dt*Math.exp(-fallAge*1.9));
    for (let i=0; i<burstPuffs.length; i++) {
        const { puff, material } = burstPuffs[i];
        const sooty = i < 9;
        const t = fallAge-i*.014;
        const lifetime = sooty ? 1.05+(i%3)*.21 : .38+(i%4)*.055;
        puff.visible = t >= 0 && t < lifetime;
        if (!puff.visible) continue;
        const spread = 1-Math.exp(-t*4.8);
        const angle = i*2.4;
        const radius = sooty ? 13+i%4*2 : 10;
        puff.position.set(Math.cos(angle)*radius*spread, (Math.sin(i*1.9)*radius+t*9)*spread,
            Math.sin(angle)*radius*spread);
        const size = (sooty ? 9+21*spread : 6+14*spread)*(1+.09*(i%4));
        puff.scale.set(size,size*.85,1);
        material.opacity = Math.min(1,t*24)*(1-t/lifetime)*(sooty ? .9 : 1);
    }
}

function fall(dt: number): void {
    fallAge += dt;
    fragments.visible = breakup && fallAge < 2;
    if (fragments.visible) {
        fragments.position.addScaledVector(fragmentVelocity,dt);
        const spread = 1 - Math.exp(-fallAge);
        for (let i=0; i<shards.length; i++) {
            const shard = shards[i];
            const direction = course + i*2.4;
            shard.position.set(Math.cos(direction)*(19+i)*spread,
                (6+i*2)*spread - 13*fallAge*fallAge, Math.sin(direction)*(21+i)*spread);
            shard.rotation.x += (2+i)*dt;
            shard.rotation.z += (4-i)*dt;
            shard.scale.multiplyScalar(Math.exp(-dt*2*Math.max(0,fallAge-1)));
        }
    }
    if (breakup) paintBurst(dt);
    if(damage.wingsLost===1 || damage.wingsLost===2) {
        const turn=rollSign*.52*dt, vx=wreckVelocity.x, vz=wreckVelocity.z;
        wreckVelocity.x=(vx*Math.cos(turn)-vz*Math.sin(turn))*Math.exp(-.16*dt);
        wreckVelocity.z=(vx*Math.sin(turn)+vz*Math.cos(turn))*Math.exp(-.16*dt);
        plane.rotation.y=-Math.atan2(wreckVelocity.x,-wreckVelocity.z);
    }
    const dx=wreckVelocity.x*dt, dy=wreckVelocity.y*dt-14*dt*dt, dz=wreckVelocity.z*dt;
    plane.rotation.z += rollSign*(breakup?2.1:5.8)*(1-Math.exp(-5*(fallAge+.08)))*dt;
    plane.rotation.x = Math.atan2(wreckVelocity.y, Math.hypot(wreckVelocity.x,wreckVelocity.z));
    const hit=opponentWorldContact(targetPosition.x,targetPosition.y,targetPosition.z,dx,dy,dz,
        -plane.rotation.y,plane.rotation.x,-plane.rotation.z);
    targetPosition.x+=dx*Math.min(1,hit);targetPosition.y+=dy*Math.min(1,hit);targetPosition.z+=dz*Math.min(1,hit);
    plane.position.copy(targetPosition);
    wreckVelocity.y -= 28 * dt;
    opponentRotation.setFromEuler(plane.rotation);
    targetVelocity.copy(wreckVelocity);
    smoke.position.copy(targetPosition);
    fire.position.copy(targetPosition);
    if(hit<=1) finishImpact(worldContactPoint.x,worldContactPoint.y,worldContactPoint.z);
}
function finishImpact(x:number,y:number,z:number):void {
    if (y<=0 && terrainHeight(x,z)<=0) strike(x,z,true,wreckVelocity.x,wreckVelocity.y,wreckVelocity.z);
    else explodeAirframe(x,y,z,-plane.rotation.y,false,wreckVelocity.x,wreckVelocity.y,wreckVelocity.z);
    flash.visible = false;
    seeker.impacts++;
    fragments.visible = false;
    falling = false;
    plane.visible = false;
    smoke.enabled = false;
    fire.enabled = false;
    cooldown = 2.5;
}
export function updatePracticePlane(dt: number, playerX: number, playerY: number, playerZ: number): void {
    opponent.fire = false;
    for (const wing of wings) wing.step(dt);
    if (falling) {
        fall(dt);
        if(falling)paintPanelDamage(plane,dt);else clearPanelDamage();
        updateSearchArea(850);
        return;
    }
    if (crash.active) return;
    if (!plane.visible) {
        cooldown -= dt;
        if (cooldown > 0) {
            updateSearchArea(850);
            return;
        }
        resetDamage(); turnRate=0; bankAngle=0;
        for (const wing of wings) if (!wing.attached) wing.attach();
        course = flight.heading;
        opponent.yaw = course;
        opponent.pitch = 0;
        opponent.speed = 140;
        opponent.boost = 0;
        opponent.locked = false;
        opponentLockTime = 0;
        attackCooldown = 0;
        passTime = 0;
        age = 0;
        const x = flight.x + 265 * Math.sin(course);
        const z = flight.z - 265 * Math.cos(course);
        targetPosition.set(x, Math.max(flight.y+12, groundHeight(x,z)+75), z);
        for (const part of plane.children) part.visible = part !== wreck;
        plane.visible = true;
        seeker.generation++;
    }
    age += dt;
    attackCooldown = Math.max(0, attackCooldown-dt);
    passTime = Math.max(0, passTime-dt);
    const toPlayerX = flight.x-targetPosition.x, toPlayerZ = flight.z-targetPosition.z;
    const separation = Math.hypot(toPlayerX,toPlayerZ);
    if (age > 6 && separation < 110 && passTime === 0) passTime = 3.4;
    const pursuing = age > 6 && passTime === 0;
    const desiredYaw = pursuing ? Math.atan2(toPlayerX,-toPlayerZ) : course;
    damage.feedback=Math.max(0,damage.feedback-dt);
    const yawError = angleDifference(desiredYaw,opponent.yaw);
    const turnLimit=.72/(1+.075*(damage.hits[0]+damage.hits[1])+.11*damage.hits[2]);
    const requestedTurn=clamp(yawError*1.7,-turnLimit,turnLimit);
    turnRate += clamp(requestedTurn-turnRate,-1.25*dt,1.25*dt);
    opponent.yaw += turnRate*dt;
    const bankTarget=clamp(turnRate*1.55+.04*(damage.hits[1]-damage.hits[0]),-1.2,1.2);
    bankAngle += (bankTarget-bankAngle)*(1-Math.exp(-3.8*dt));
    opponent.boost += ((pursuing ? 1 : 0)-opponent.boost)*(1-Math.exp(-3*dt));
    opponent.speed += ((140 + 11*opponent.boost - 2.8*damage.hits[3])-opponent.speed)*(1-Math.exp(-1.6*dt));

    for (const plume of enginePlumes) plume.scale.set(.8,.8,.3+1.4*opponent.boost);
    const forwardX = Math.sin(opponent.yaw), forwardZ = -Math.cos(opponent.yaw);
    const aheadFloor = Math.max(groundHeight(targetPosition.x+forwardX*90,targetPosition.z+forwardZ*90),
        groundHeight(targetPosition.x+forwardX*240,targetPosition.z+forwardZ*240));
    const desiredY = Math.max(flight.y+(pursuing ? 12 : 5),aheadFloor+100);
    const desiredPitch = clamp(Math.atan2(desiredY-targetPosition.y,Math.max(140,separation)), -.38,.52);
    opponent.pitch += (desiredPitch-opponent.pitch)*(1-Math.exp(-3*dt/(1+.25*damage.hits[2])));
    targetVelocity.set(forwardX*Math.cos(opponent.pitch),Math.sin(opponent.pitch),
        forwardZ*Math.cos(opponent.pitch)).multiplyScalar(opponent.speed);
    const playerDx = flight.x-playerX, playerDy = flight.y-playerY, playerDz = flight.z-playerZ;
    const contact = aircraftContact(targetPosition.x-playerX,targetPosition.y-playerY,targetPosition.z-playerZ,
        targetVelocity.x*dt-playerDx,targetVelocity.y*dt-playerDy,targetVelocity.z*dt-playerDz,11);
    const surface=opponentWorldContact(targetPosition.x,targetPosition.y,targetPosition.z,
        targetVelocity.x*dt,targetVelocity.y*dt,targetVelocity.z*dt,opponent.yaw,opponent.pitch,bankAngle);
    if(surface<=1 && surface<=contact) {
        targetPosition.addScaledVector(targetVelocity,dt*surface);
        wreckVelocity.copy(targetVelocity);
        opponent.fire=false;opponent.locked=false;seeker.locked=false;acquired=0;
        finishImpact(worldContactPoint.x,worldContactPoint.y,worldContactPoint.z);
        clearPanelDamage();
        return;
    }
    if (contact <= 1) {
        targetPosition.addScaledVector(targetVelocity,dt*contact);
        plane.position.copy(targetPosition);
        hitPracticePlane(seeker.generation,true);
        queueAirCollision(playerX+playerDx*contact,playerY+playerDy*contact,playerZ+playerDz*contact);
        return;
    }
    targetPosition.addScaledVector(targetVelocity,dt);
    plane.position.copy(targetPosition);
    plane.rotation.set(opponent.pitch,-opponent.yaw,-bankAngle,"YXZ");

    opponentRotation.setFromEuler(plane.rotation);
    paintPanelDamage(plane,dt);
    const dx = targetPosition.x-flight.x, dy = targetPosition.y-flight.y, dz = targetPosition.z-flight.z;
    const distanceToPlayer = Math.hypot(dx,dy,dz);
    const hasShot = pursuing && attackCooldown === 0 && distanceToPlayer>130 && distanceToPlayer<760 &&
        -(dx*targetVelocity.x+dy*targetVelocity.y+dz*targetVelocity.z) > .97*distanceToPlayer*opponent.speed;
    opponentLockTime = hasShot ? opponentLockTime+dt : 0;
    opponent.locked = opponentLockTime > .35;
    if (opponentLockTime > 2.1) {
        opponent.fire = true;
        opponent.locked = false;
        opponentLockTime = 0;
        attackCooldown = 10.5;
    }
    updateSeekerLock(dt,distanceToPlayer,seekerAlignment(dx,dy,dz,distanceToPlayer));
}

export function seekerAlignment(dx:number,dy:number,dz:number,distance:number):number {
    const ahead=(dx*Math.sin(flight.heading)-dz*Math.cos(flight.heading))*Math.cos(flight.pitch)+dy*Math.sin(flight.pitch);
    return ahead/Math.max(.001,distance);
}
export function updateSeekerLock(dt:number,distance:number,alignment:number,changed=false):void {
    updateSearchArea(distance);
    if (changed) acquired=0;
    const inZone=seeker.enabled && distance<lockRange && alignment>lockCosine;
    acquired=inZone?acquired+dt:0;
    seeker.locked=acquired>=.32;
}
