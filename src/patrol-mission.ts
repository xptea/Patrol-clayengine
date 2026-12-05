import { crash, flight } from "./flight-state";
import { seeker } from "./practice-plane";

let stage = "intercept";
let startHits = 0;
let resultTime = 0;
export let missionText = "";

export function updateMission(dt: number, active: boolean, incoming: boolean): void {
    if (!active || crash.active) {
        startHits = seeker.hits;
        stage = "intercept";
        resultTime = 0;
        missionText = "";
        return;
    }
    if (stage === "intercept" && seeker.hits > startHits) stage = "return";
    const rangeHome = Math.hypot(flight.x,flight.z);
    if (stage === "return" && rangeHome < 125 && !incoming) {
        stage = "complete";
        resultTime = 5;
    }
    if (stage === "complete") {
        missionText = "PATROL COMPLETE";
        resultTime -= dt;
        if (resultTime <= 0) { stage = "intercept"; startHits = seeker.hits; }
        return;
    }
    missionText = "";
}
