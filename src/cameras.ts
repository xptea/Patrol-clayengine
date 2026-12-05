import { Euler, PerspectiveCamera, Quaternion, Vector3 } from "three";
import { scene } from "clay";
import { flight, clamp, crash } from "./flight";
import { targetPosition } from "./practice-plane";
import { groundHeight } from "./world";
import { elevatorLoop } from "./flight-guidance";

export const camera = new PerspectiveCamera(51, 16/9, 0.12, 16000);
scene.add(camera);
export let orbitHeld = false;
let titleCamera = true;
let briefingTarget=0,briefingBlend=0;
export function setBriefingCamera(open:boolean):void {briefingTarget=open?1:0;}
let inspectionYaw=0,inspectionPitch=0,desiredYaw=0,desiredPitch=0;
const orbitVertical=new Vector3(0,1,0),orbitRight=new Vector3();
const inspectionRotation=new Quaternion(),inspectionTilt=new Quaternion();
export function dragPreview(dx:number,dy:number):void {
    const gain=4.2/Math.max(350,window.innerHeight);
    desiredYaw-=dx*gain;
    desiredPitch=clamp(desiredPitch+dy*gain,-1.55,.98);
}
let fraction = 1;
let oldFov = 51;
let zoomed = false;
let zoomBlend = 0;
const startOffset = new Vector3();
const startRotation = new Quaternion();
const targetOffset = new Vector3();
const targetRotation = new Quaternion();
const loopRotation = new Quaternion(), chaseRotation = new Quaternion();
let followingLoop = false;
const lookAngles = new Euler(0, 0, 0, "YXZ");
let chaseYaw = flight.heading;
let chasePitch = 0;
let chaseBank = 0;
let watchingCrash = false;
let lookYaw = 0, lookPitch = 0, wantedYaw = 0, wantedPitch = 0;
const headRotation = new Quaternion();
const inverseView = new Quaternion();

function beginBlend(): void {
    startOffset.set(camera.position.x - flight.x, camera.position.y - flight.y, camera.position.z - flight.z);
    startRotation.copy(camera.quaternion);
    oldFov = camera.fov;
    fraction = 0;
}
export function returnToBriefingCamera():void {
    titleCamera=true;fraction=1;zoomBlend=0;
    chaseYaw=flight.heading;chasePitch=flight.pitch;chaseBank=0;
}
export function enterFlight(): void {
    if (!titleCamera) return;
    beginBlend();
    titleCamera = false;
}
export function setZoom(enabled: boolean): void {
    zoomed = enabled;
}

export function setOrbitInput(held:boolean,dx:number=0,dy:number=0):void {
    orbitHeld = held && !crash.active;
    if (!orbitHeld) {
        wantedYaw = 0;
        wantedPitch = 0;
        return;
    }
    const sensitivity = 3.6 / Math.max(350, window.innerHeight);
    wantedYaw -= dx * sensitivity;
    wantedPitch = clamp(wantedPitch - dy * sensitivity, -1.35, 1.35);
}
function observeImpact():void {
    // Pull clear of a bank or ridgeline and look back across the actual contact point.
    // The slight pan continues even when the aircraft and the instruments have stopped.
    const collisionView = crash.collision && crash.falling ? Math.exp(-crash.fallTime*1.25) : 0;
    const x = crash.x + (targetPosition.x-crash.x)*.42*collisionView;
    const z = crash.z + (targetPosition.z-crash.z)*.42*collisionView;
    const yaw=crash.heading+.38+Math.min(crash.age,3)*.075+.79*collisionView;
    const back=100+crash.age*5+56*collisionView;
    const dx=-Math.sin(yaw)*back, dz=Math.cos(yaw)*back;
    const focusHeight=crash.y+(targetPosition.y-crash.y)*.42*collisionView+12+Math.min(13,crash.age*10);
    let lift=43+crash.age*2;
    for(let i=1;i<=14;i++){
        const part=i/14;
        const ground=groundHeight(x+dx*part,z+dz*part);
        lift=Math.max(lift,(ground+3.5-focusHeight)/part);
    }
    camera.position.set(x+dx,focusHeight+lift,z+dz);
    camera.lookAt(x,focusHeight,z);
    if(camera.fov!==61){camera.fov=61;camera.updateProjectionMatrix();}
    watchingCrash=true;
}
export function positionCamera(dt: number, pullingOnCourse = false, autoOrbit = false): void {
    const f = flight;
    briefingBlend+=(briefingTarget-briefingBlend)*(1-Math.exp(-5*dt));
    if(crash.active){followingLoop=false;orbitHeld=false;lookYaw=0;lookPitch=0;wantedYaw=0;wantedPitch=0;observeImpact();return;}
    if(watchingCrash){
        chaseYaw=f.heading;chasePitch=f.pitch;chaseBank=0;fraction=1;
        watchingCrash=false;
    }
    const yawError = Math.atan2(Math.sin(f.heading - chaseYaw), Math.cos(f.heading - chaseYaw));
    // Keep the nose near the middle during a sustained keyboard turn.
    const yawResponse = titleCamera ? 1.2 : pullingOnCourse ? 26 : 6.2;
    const pitchResponse = titleCamera ? 1.2 : pullingOnCourse ? 26 : 5.6;
    chaseYaw += yawError * (1 - Math.exp(-yawResponse * dt));
    chasePitch += (f.pitch - chasePitch) * (1 - Math.exp(-pitchResponse * dt));
    chaseBank += (Math.sin(f.bank) * 0.15 - chaseBank) * (1 - Math.exp(-4.4 * dt));
    zoomBlend += ((zoomed ? 1 : 0) - zoomBlend) * (1 - Math.exp(-10 * dt));
    const width = window.innerWidth / Math.max(1, window.innerHeight);
    const titleSide = width < 0.92 ? 0.48 : 1;
    const side = titleCamera ? (7.5+12*briefingBlend)*titleSide : -0.55;
    const back = titleCamera ? 41+(width<.92?11:-9)*briefingBlend : 32 + 3.5 * f.boost;
    const height = titleCamera ? 14 : 7.6 - zoomBlend * 2.8;
    const cosPitch = Math.cos(chasePitch), sinPitch = Math.sin(chasePitch);
    const aft = titleCamera ? back : back * cosPitch + height * sinPitch;
    targetOffset.set(side * Math.cos(chaseYaw) - aft * Math.sin(chaseYaw),
        height * cosPitch - back * sinPitch,
        side * Math.sin(chaseYaw) + aft * Math.cos(chaseYaw));
    const pan = titleCamera ? -.12*titleSide-briefingBlend*(width<.92?.13:.42+Math.min(2.4,width)*.14) : 0.002;
    // In play the centered sight points along the nose at distance, while
    // the vertical camera offset keeps the aircraft in the lower frame.
    const cameraPitch = titleCamera ? -.25-(width<.92?.19:.17)*briefingBlend + chasePitch * 0.74 : chasePitch - Math.atan2(height, back + 280);
    lookAngles.set(cameraPitch, -chaseYaw - pan, -chaseBank, "YXZ");
    if (!titleCamera && (elevatorLoop || followingLoop)) {
        // Follow the body through vertical. Level-horizon yaw has no unique
        // direction at the top of a climb or the bottom of a dive.
        lookAngles.set(chasePitch, -chaseYaw, -chaseBank, "YXZ");
        chaseRotation.setFromEuler(lookAngles);
        if (!followingLoop) loopRotation.copy(chaseRotation);
        if (elevatorLoop) {
            lookAngles.set(f.pitch, -f.heading, -f.bank, "YXZ");
            chaseRotation.setFromEuler(lookAngles);
        }
        loopRotation.slerp(chaseRotation, 1 - Math.exp(-(elevatorLoop ? 10 : 3.5) * dt));
        followingLoop = elevatorLoop || loopRotation.angleTo(chaseRotation) > .015;
        targetOffset.set(side, height, back).applyQuaternion(loopRotation);
        lookAngles.set(-Math.atan2(height, back + 280), -pan, 0, "YXZ");
        chaseRotation.setFromEuler(lookAngles).premultiply(loopRotation);
        lookAngles.setFromQuaternion(chaseRotation, "YXZ");
    }
    const fov = titleCamera ? 52-(width<.92?0:13)*briefingBlend : 52 + 5 * f.boost;
    targetRotation.setFromEuler(lookAngles);
    if(titleCamera){
        if(autoOrbit)desiredYaw+=dt*(2*Math.PI/90);
        const smoothing=1-Math.exp(-23*dt);
        inspectionYaw+=(desiredYaw-inspectionYaw)*smoothing;
        inspectionPitch+=(desiredPitch-inspectionPitch)*smoothing;
        orbitRight.set(targetOffset.z,0,-targetOffset.x).normalize();
        inspectionTilt.setFromAxisAngle(orbitRight,-inspectionPitch);
        inspectionRotation.setFromAxisAngle(orbitVertical,inspectionYaw).multiply(inspectionTilt);
        targetOffset.applyQuaternion(inspectionRotation);
        targetRotation.premultiply(inspectionRotation);
    }
    const response = 1 - Math.exp(-(orbitHeld ? 19 : 11) * dt);
    lookYaw += Math.atan2(Math.sin(wantedYaw - lookYaw), Math.cos(wantedYaw - lookYaw)) * response;
    lookPitch += (wantedPitch - lookPitch) * response;
    lookAngles.set(lookPitch, lookYaw, 0, "YXZ");
    headRotation.setFromEuler(lookAngles);
    inverseView.copy(targetRotation).invert();
    targetRotation.multiply(headRotation);
    targetOffset.applyQuaternion(inverseView).applyQuaternion(targetRotation);
    fraction = Math.min(1, fraction + dt / .98);
    const smooth = fraction * fraction * (3 - 2 * fraction);
    camera.position.set(f.x + targetOffset.x * smooth + startOffset.x * (1 - smooth),
        f.y + targetOffset.y * smooth + startOffset.y * (1 - smooth),
        f.z + targetOffset.z * smooth + startOffset.z * (1 - smooth));
    camera.quaternion.slerpQuaternions(startRotation,targetRotation,smooth);
    camera.position.y = Math.max(camera.position.y, groundHeight(camera.position.x, camera.position.z) + 2.4);
    const requestedFov = oldFov * (1 - smooth) + fov * (1 - zoomBlend * 0.43) * smooth;
    if (Math.abs(camera.fov - requestedFov) > 0.01) {
        camera.fov = requestedFov;
        camera.updateProjectionMatrix();
    }
}
