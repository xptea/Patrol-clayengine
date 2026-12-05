import { Euler, Vector3 } from "three";
import { camera } from "./cameras";
import { angleDifference, clamp, flight, MAX_PITCH } from "./flight";
import type { FlightControls } from "./flight";
import { muzzle } from "./gun-feedback";

export const SIGHT_DISTANCE = 350;
const target = new Vector3();
const cameraAngles = new Euler(0, 0, 0, "YXZ");
const courseScreen = new Vector3();
const noseScreen = new Vector3();


function focalLength(): number {
    return window.innerHeight / (2*Math.tan(camera.fov*Math.PI/360));
}

export function projectSight(point: Vector3, screen: Vector3): void {
    screen.copy(point);
    camera.worldToLocal(screen);
    const focal = focalLength() / Math.max(.01,-screen.z);
    screen.x *= focal * window.innerWidth / (window.innerHeight * camera.aspect);
    screen.y *= -focal;
}

function projectDirection(yaw: number, pitch: number, screen: Vector3): void {
    const horizontal = Math.cos(pitch);
    target.set(Math.sin(yaw)*horizontal, Math.sin(pitch),
        -Math.cos(yaw)*horizontal).multiplyScalar(SIGHT_DISTANCE).add(muzzle.position);
    projectSight(target,screen);
}

export function projectCourse(pilot: FlightControls, screen: Vector3): void {
    projectDirection(pilot.aimYaw,pilot.aimPitch,screen);
    screen.x = clamp(screen.x,-window.innerWidth*.47,window.innerWidth*.47);
    screen.y = clamp(screen.y,-window.innerHeight*.46,window.innerHeight*.46);
}

export function steerCourse(pilot: FlightControls, dx: number, dy: number): void {
    projectCourse(pilot,courseScreen);
    projectDirection(flight.heading,flight.pitch,noseScreen);
    const radius = Math.min(1,Math.hypot(
        (courseScreen.x-noseScreen.x+dx*.5)/(window.innerWidth*.38),
        (courseScreen.y-noseScreen.y+dy*.5)/(window.innerHeight*.37)));
    const edgeGain = radius * radius * (3 - 2 * radius);
    const offsetX = courseScreen.x - noseScreen.x;
    const offsetY = courseScreen.y - noseScreen.y;
    const alignment = (offsetX * dx + offsetY * dy) /
        Math.max(1, Math.hypot(offsetX, offsetY) * Math.hypot(dx, dy));
    const gain = 1.34 + edgeGain * (.86 - 1.04 * Math.max(0, -alignment));
    // Accumulate raw movement on the world course. The projected ring can
    // reach the monitor edge long before the requested heading is reached.
    cameraAngles.setFromQuaternion(camera.quaternion, "YXZ");
    const roll = cameraAngles.z;
    const horizontal = dx * Math.cos(roll) + dy * Math.sin(roll);
    const vertical = dx * Math.sin(roll) - dy * Math.cos(roll);
    const radiansPerPixel = gain / focalLength();
    const yawOffset = angleDifference(pilot.aimYaw, flight.heading);
    pilot.aimYaw = flight.heading + clamp(yawOffset + horizontal * radiansPerPixel, -2.55, 2.55);
    pilot.aimPitch = clamp(pilot.aimPitch + vertical * radiansPerPixel, -MAX_PITCH, MAX_PITCH);
}
