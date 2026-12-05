export interface FlightState {
    x: number; y: number; z: number;
    heading: number; pitch: number; bank: number;
    speed: number; climb: number; turnRate: number; g: number;
    throttle: number; boost: number; elapsed: number; clearance: number; stall: number;
    flaps: number; gear: number; airbrake: number;
}

// The opening leg looks northwest across the long stretch of open water.
export const lakeRoute = { x: 280, z: 360, radiusX: 680, radiusZ: 240 };

export const flight: FlightState = {
    x: lakeRoute.x, y: 283, z: lakeRoute.z,
    heading: Math.atan2(-lakeRoute.radiusX, 2 * lakeRoute.radiusZ),
    pitch: 0, bank: 0,
    speed: 82, climb: 0, turnRate: 0, g: 1, throttle: 1, boost: 0,
    elapsed: 0, clearance: 283, stall:0, flaps: 0, gear: 0, airbrake: 0
};
export const CRASH_SECONDS = 5;
export const crash = { active: false, airborne: false, collision: false, falling: false, fallTime: 0, age: 0, serial: 0, water: false, x: 0, y: 0, z: 0, heading: 0, vx:0, vy:0, vz:0 };

export function clamp(n: number, low: number, high: number): number {
    return Math.max(low, Math.min(high, n));
}

export const MAX_PITCH = Math.PI * .4999;

export function angleDifference(target: number, current: number): number {
    return Math.atan2(Math.sin(target - current), Math.cos(target - current));
}

export interface FlightControls {
    active: boolean;
    aimYaw: number;
    aimPitch: number;
    mouseCourse: boolean;
    mouseYawDelta: number;
    mousePitchDelta: number;
    roll: number;
    elevator: number;
    rudder: number;
    throttle: number;
    flaps: number;
    gear: boolean;
    airbrake: boolean;
    boost: boolean;
}


export const surfaceInput = { roll: 0, pitch: 0, yaw: 0 };
