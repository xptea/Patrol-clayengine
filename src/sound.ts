import { enemyLock, match, matchAircraft } from "./match-flight";
import { assets, audio, scene, time } from "clay";
import type { AudioBuffer } from "clay";
import { Audio, PositionalAudio } from "three";
import { camera } from "./cameras";
import { gun } from "./gun";
import { bomb } from "./bomb";

import { fleetState, aircraftNames } from "./fleet-layout";
import { aircraftAudioPosition, missileThreat } from "./aircraft";
import { opponent, seeker, targetExists, targetPosition } from "./practice-plane";

import { flight, outsideSeconds } from "./flight";
import { clips, listener, playWorldSound, stopWorldSounds } from "./world-sound";
import { muzzle } from "./gun-feedback";

const areaBuzz = assets.audio("assets/sound/area-buzz.wav");
let previousAreaSecond = 0;
const chirp = assets.audio("assets/sound/seeker.wav");
let searchDelay = 0;
let warningPhase = 0;
let warningMode = 0;
camera.add(listener);
export const lockTone = new Audio(listener);
lockTone.setBuffer(assets.audio("assets/sound/seeker-lock.wav")).setLoop(true);
const engines=[
    assets.audio("assets/sound/phantom-engine.wav"),assets.audio("assets/sound/crusader-engine.wav"),
    assets.audio("assets/sound/manta-engine.wav"),assets.audio("assets/sound/interceptor-engine.wav")
];
const exhaustBeds=[
    assets.audio("assets/sound/phantom-burner.wav"),assets.audio("assets/sound/crusader-burner.wav"),
    assets.audio("assets/sound/manta-burner.wav"),assets.audio("assets/sound/interceptor-burner.wav")
];
let engineIndex=0,engineGain=1;
const flyby = new PositionalAudio(listener);
flyby.name = "Rook engine";
flyby.setDistanceModel("inverse").setRefDistance(90).setRolloffFactor(1.3);
flyby.setBuffer(engines[0]).setLoop(true);
scene.add(flyby);
function engineLoop(name:string,clip:AudioBuffer):PositionalAudio {
    const source=new PositionalAudio(listener);
    source.name=name;
    source.setBuffer(clip).setLoop(true).setVolume(0);
    source.setDistanceModel("inverse").setRefDistance(45).setRolloffFactor(.8);
    scene.add(source);
    return source;
}
const motors=engines.map((clip,i)=>engineLoop(aircraftNames[i]+" engine",clip));
const burners=exhaustBeds.map((clip,i)=>engineLoop(aircraftNames[i]+" afterburner",clip));
const otherEngines=Array.from({length:10},(_,i)=>engineLoop("Match engine "+i,engines[0]));
const otherTypes=Array.from({length:10},()=>0);
function mixMatchEngines():void {
    for(let i=0;i<otherEngines.length;i++){
        const voice=otherEngines[i], craft=matchAircraft.find(p=>p.seat===i);
        if(!match.active || !craft || craft.down || !craft.root.visible ||
            Math.hypot(craft.root.position.x-flight.x,craft.root.position.y-flight.y,craft.root.position.z-flight.z)>1900){
            if(voice.isPlaying)voice.stop();
            continue;
        }
        if(otherTypes[i]!==craft.type){
            if(voice.isPlaying)voice.stop();
            voice.setBuffer(engines[craft.type]);otherTypes[i]=craft.type;
        }
        const boost=craft.pose?.boost ?? 0;
        voice.position.copy(craft.root.position);
        voice.setPlaybackRate(.78+Math.min(1,(craft.pose?.speed ?? craft.velocity.length())/350)*.36+.3*boost);
        voice.setVolume((.53+.22*boost));
        if(!voice.isPlaying)voice.play();
    }
}
let motor=motors[0],burner=burners[0];
const brakeWind=new PositionalAudio(listener);
brakeWind.name="Airbrake airflow";
const gunLoop = new PositionalAudio(listener);
for (const source of [brakeWind, gunLoop]) {
    source.setDistanceModel("inverse").setRefDistance(45).setRolloffFactor(.8);
    scene.add(source);
}
brakeWind.setBuffer(assets.audio("assets/sound/airbrake-wind.wav")).setLoop(true);
gunLoop.setBuffer(assets.audio("assets/sound/gatling-loop.wav")).setLoop(true);
const fallWhistle = new PositionalAudio(listener);
fallWhistle.name = "Falling bomb whistle";
fallWhistle.setDistanceModel("inverse").setRefDistance(90).setRolloffFactor(.38);
fallWhistle.setBuffer(assets.audio("assets/sound/fall-whistle.wav")).setLoop(true).setVolume(0);
scene.add(fallWhistle);
let previousShot = 0;
let previousVent = 0;
let burstShots = 0;
let previousDrop = 0;
let releaseVerticalSpeed = 0;
export let soundOn = true;
let suspended = false;
audio.muted = false;


function stopSeeker(): void {
    searchDelay = 0;
    if (lockTone.isPlaying) lockTone.stop();
}

function stopFallWhistle(): void {
    if (fallWhistle.isPlaying) fallWhistle.stop();
    fallWhistle.setVolume(0);
}

function mixFallWhistle(): void {
    const dt = Math.min(.08, time.delta);
    if (bomb.airborne) {
        fallWhistle.position.set(bomb.x, bomb.y, bomb.z);
        // The short upper register gives every release a high opening note.
        // The slower glide below it continues down towards 270 Hz on a long fall.
        const fallSpeedGain = Math.max(0, releaseVerticalSpeed - bomb.vy);
        const upperRegister = 1.38 * Math.exp(-fallSpeedGain / 27);
        fallWhistle.setPlaybackRate(.44 + 1.50 * Math.exp(-fallSpeedGain / 80) + upperRegister);
        if (!fallWhistle.isPlaying) fallWhistle.play();
        const gain = fallWhistle.getVolume();
        fallWhistle.setVolume(gain + (.29 - gain) * (1 - Math.exp(-22 * dt)));
    } else if (fallWhistle.isPlaying) {
        const tail = fallWhistle.getVolume() * Math.exp(-45 * dt);
        if (tail < .003) stopFallWhistle();
        else fallWhistle.setVolume(tail);
    }
}

export function suspendSound(paused: boolean): void {
    suspended = paused;
    audio.muted = suspended || !soundOn;
    if (paused) {
        if(brakeWind.isPlaying)brakeWind.stop();
        stopWorldSounds();
        if (gunLoop.isPlaying) gunLoop.stop();
        if (flyby.isPlaying) flyby.stop();
        stopFallWhistle();
        stopSeeker();
    }
}
export function toggleSound(): void {
    soundOn = !soundOn;
    audio.muted = suspended || !soundOn;
    if (!soundOn) {
        if(brakeWind.isPlaying)brakeWind.stop();
        stopWorldSounds();
        if(motor.isPlaying)motor.stop();
        if(burner.isPlaying)burner.stop();
        if(gunLoop.isPlaying) gunLoop.stop();
        if (flyby.isPlaying) flyby.stop();
        stopFallWhistle();
        stopSeeker();
    }
}
export function mixSound(boost: number, speed: number, wrecked: boolean): void {
    const shots = gun.serial - previousShot;
    const dropped = bomb.drops !== previousDrop;
    if (dropped) releaseVerticalSpeed = bomb.vy;
    const overheated = previousVent !== gun.ventSerial;
    previousShot = gun.serial;
    previousVent = gun.ventSerial;
    previousDrop = bomb.drops;
    burstShots = gun.firing ? burstShots + shots : 0;
    const areaSecond = Math.ceil(outsideSeconds);
    const buzz = areaSecond > 0 && areaSecond !== previousAreaSecond;
    previousAreaSecond = areaSecond;
    if (!soundOn || suspended) { warningMode=0; warningPhase=0; return; }
    if (!seeker.enabled || wrecked) {
        stopSeeker();
    } else if (seeker.locked) {
        lockTone.setVolume(.17);
        if (!lockTone.isPlaying) lockTone.play();
        searchDelay = 0;
    } else {
        if (lockTone.isPlaying) lockTone.stop();
        searchDelay -= time.delta;
        if (searchDelay <= 0) {
            audio.playOneShot(chirp, .22);
            searchDelay = 1.2;
        }
    }
    const threat = wrecked ? 0 : missileThreat.incoming ? 2 : (enemyLock || opponent.locked) ? 1 : 0;
    if (threat !== 0) {
        const interval = threat === 2 ? .10 + .46 * Math.min(1,missileThreat.distance/800) : .63;
        warningPhase = threat !== warningMode ? 1 : warningPhase + time.delta/interval;
        if (warningPhase >= 1) {
            audio.playOneShot(chirp,.36,undefined,threat === 2 ? 1.65 : .71);
            warningPhase %= 1;
        }
    } else warningPhase=0;
    warningMode = threat;
    if (!match.active && !wrecked && targetExists(seeker.generation)) {
        flyby.position.copy(targetPosition);
        flyby.setPlaybackRate(.93+.25*opponent.boost);
        flyby.setVolume((.48+.22*opponent.boost));
        if (!flyby.isPlaying) flyby.play();
    } else if (flyby.isPlaying) flyby.stop();
    mixFallWhistle();
    mixMatchEngines();
    if(engineIndex!==fleetState.index){
        engineIndex=fleetState.index;
        if(motor.isPlaying)motor.stop();
        if(burner.isPlaying)burner.stop();
        motor=motors[engineIndex];burner=burners[engineIndex];
        engineGain=0;
    }
    engineGain=Math.min(1,engineGain+time.delta*6);
    motor.position.copy(aircraftAudioPosition);
    burner.position.copy(motor.position);
    gunLoop.position.copy(muzzle.position);
    motor.setVolume(wrecked ? 0 : (.20+.065*flight.throttle+.075*boost)*engineGain);
    motor.setPlaybackRate(.70+.22*flight.throttle+.0019*speed);
    burner.setPlaybackRate(.90+.19*boost);
    brakeWind.position.copy(motor.position);
    if(flight.airbrake>.025 && !wrecked){
        brakeWind.setVolume(.32*flight.airbrake*Math.min(1.5,speed/100));
        brakeWind.setPlaybackRate(.84+speed*.0023);
        if(!brakeWind.isPlaying)brakeWind.play();
    }else if(brakeWind.isPlaying)brakeWind.stop();
    burner.setVolume(wrecked ? 0 : boost*.70*engineGain);
    if(!wrecked){
        if(!motor.isPlaying)motor.play();
    }else if(motor.isPlaying)motor.stop();
    if(!wrecked && boost>.001){
        if(!burner.isPlaying)burner.play();
    }else if(burner.isPlaying)burner.stop();
    if (buzz) audio.playOneShot(areaBuzz,.34);
    if (burstShots > 1) {
        gunLoop.setVolume(.77);
        if (!gunLoop.isPlaying) gunLoop.play();
    } else {
        if (gunLoop.isPlaying) gunLoop.stop();
        if (shots>0 && !gun.locked) playWorldSound(clips.cannon,muzzle.position.x,muzzle.position.y,muzzle.position.z,.65,55);
    }
    if (overheated) playWorldSound(clips.vent,muzzle.position.x,muzzle.position.y,muzzle.position.z,.73,45);
}
