import { bindLanContacts, stepLanGame } from "./src/lan-game";
import { match, rules, startLocalMatch, endLocalMatch, playerRespawned, playerRespawnStation, advanceLocalMatch } from "./src/match-flight";
import { lobbyPilotStation } from "./src/lobby";
import { updateMission } from "./src/patrol-mission";
import { seeker, resetPracticePlane, updatePracticePlane } from "./src/practice-plane";
import { playerFlares, opponentFlares, remoteFlares } from "./src/flares";
import { input, time } from "clay";
import { preloadPatrolMaps, paintWorld, setPatrolCourse, loadPatrolMap, activeMap } from "./src/world";
import { flight, crash, CRASH_SECONDS, advanceFlight, manualPitchRate, startMapPreview, placePatrolStart, freeForAllSpawn, spawnSlot, respawnPatrolPlayer } from "./src/flight";
import { enterFlight, returnToBriefingCamera, positionCamera } from "./src/cameras";
import { resetAircraftEffects, updateAircraft, launchOpponentMissile, updateOpponentWeapons, fireMissile, missileCount, missileThreat } from "./src/aircraft";
import { updateGun, resetGun, releaseGunTrigger } from "./src/gun";
import { resetBomb, dropBomb, updateBomb } from "./src/bomb";
import { presentFrame } from "./src/display";
import { controls, onlineRoom, localPilot, singleplayerBots, localSetupSelected, returnToMatchSetup, selectedMap, previewOrbitIdle, menuLaunchRequested, closeTitle, showLoading, showPause, updateDeck, updateAim } from "./src/interface";
import { captureFlightMouse, centerAim, followManualAxes, pilot, readPilot, releasePilot, resetPilot, weapons } from "./src/pilot";
import { mixSound, suspendSound } from "./src/sound";

bindLanContacts();
let ready = false;
let paused = false;
let fullscreenRequested = false;
let previewRoomPilot=-1;

function engage(): void {
    if (pilot.active) return;
    const room=onlineRoom();
    if(room?.inFlight)startLocalMatch(room,localPilot);
    else if(localSetupSelected())startLocalMatch();
    else if(singleplayerBots()>0)startLocalMatch(undefined,-1,singleplayerBots());
    pilot.active = true;
    setPatrolCourse(flight.x, flight.z, flight.heading);
    centerAim();
    closeTitle();
    enterFlight();
    captureFlightMouse();
}
function releaseControls(): void {
    releasePilot();
    releaseGunTrigger();
}
window.addEventListener("blur", releaseControls);

export function update(unscaledDt: number): void {
    const dt = Math.min(0.08, Math.max(0.0001,unscaledDt));
    if (!ready) {
        if (!fullscreenRequested && document.fullscreenEnabled) {
            fullscreenRequested = true;
            document.documentElement.requestFullscreen();
        }
        const amount = preloadPatrolMaps();
        showLoading(amount);
        ready = amount >= 1;
        if (ready) {
            startMapPreview();
            positionCamera(0);
            presentFrame(unscaledDt,false);
        }
        return;
    }
    const room=onlineRoom();
    const roundEnded=room ? !room.inFlight || room.round!==match.round : controls.leaveLocal || (match.minutes>0 && match.remaining<=0);
    if(controls.mainMenu || (match.active && roundEnded)){
        const mainMenu=controls.mainMenu, solo=match.solo;
        if(match.active)endLocalMatch();
        controls.mainMenu=false;controls.leaveLocal=false;
        controls.pause=false;controls.resume=false;
        paused=false;time.paused=false;suspendSound(false);showPause(false);
        releaseControls();pilot.active=false;
        const waitingPilot=mainMenu?undefined:room?.pilots.find(p=>p.id===localPilot);
        const station=room && waitingPilot?lobbyPilotStation(room,waitingPilot):-1;
        if(station>=0)placePatrolStart(station,room?.mode===1);
        else startMapPreview();
        resetPilot();resetPracticePlane();
        resetAircraftEffects();resetBomb();resetGun();playerFlares.reset();opponentFlares.reset();
        for(const rack of remoteFlares)rack.reset();
        returnToBriefingCamera();returnToMatchSetup(mainMenu,solo);
        return;
    }
    if (pilot.active && (controls.pause || controls.resume || input.keyboard.justPressed("Escape") || input.keyboard.justPressed("KeyP"))) {
        paused = controls.resume ? false : controls.pause ? true : !paused;
        time.paused = paused && !room;
        suspendSound(paused);
        showPause(paused);
        controls.pause = false; controls.resume = false;
        releaseControls();
        if (!paused && !crash.active) captureFlightMouse();
        return;
    }
    if (paused && !room) return;
    const wasCrashed = crash.active;
    const wasCollision = crash.airborne;
    let holdPreview=false;
    if (wasCrashed || paused) input.pointer.drainEvents(() => {});
    else if (!pilot.active) {
        input.pointer.drainEvents(() => {});
        const launch = menuLaunchRequested();
        const previewRoom=onlineRoom();
        const previewPilot=previewRoom?.pilots.find(p=>p.id===localPilot);
        const station=previewRoom && previewPilot?lobbyPilotStation(previewRoom,previewPilot):-1;
        const localPreview=localSetupSelected();
        const changedMap=selectedMap!==activeMap;
        if(changedMap)loadPatrolMap(selectedMap);
        if(previewPilot && station>=0){
            const scattered=previewRoom?.mode===1;
            if(changedMap || previewRoomPilot!==previewPilot.id || spawnSlot!==station || freeForAllSpawn!==scattered){
                placePatrolStart(station,scattered);
                positionCamera(0);
            }
            previewRoomPilot=previewPilot.id;
            holdPreview=true;
        } else {
            if(changedMap || previewRoomPilot>=0)startMapPreview();
            const scattered=localPreview && rules.mode===1;
            if(freeForAllSpawn!==scattered)placePatrolStart(spawnSlot,scattered);
            if(changedMap || previewRoomPilot>=0)positionCamera(0);
            previewRoomPilot=-1;
            holdPreview=localPreview;
        }
        if (launch) {
            engage();
        }
    } else readPilot(dt, engage);
    const previousHeading = flight.heading, previousPitch = flight.pitch;
    const playerX = flight.x, playerY = flight.y, playerZ = flight.z;
    advanceFlight(dt,pilot,holdPreview);
    if(wasCrashed && crash.age+.000001>=CRASH_SECONDS){
        const station=playerRespawnStation();
        if(station>=0)respawnPatrolPlayer(station);
    }
    if (wasCrashed !== crash.active) {
        if(wasCrashed && match.active)playerRespawned();
        releaseControls();
        resetPilot();
        resetPracticePlane(crash.airborne || wasCollision);
        playerFlares.reset(); opponentFlares.reset();
    } else followManualAxes(previousHeading, previousPitch, dt);
    const pullingOnCourse = pilot.mouseCourse && (manualPitchRate !== 0 || pilot.rudder !== 0);
    positionCamera(dt, pullingOnCourse, previewOrbitIdle());
    if(match.active)advanceLocalMatch(dt,playerX,playerY,playerZ,!wasCrashed && !crash.active);
    else if (pilot.active && (!crash.active || crash.airborne)) updatePracticePlane(dt,playerX,playerY,playerZ);
    if (weapons.flare && pilot.active && !crash.active)
        playerFlares.drop(flight.x,flight.y,flight.z,flight.heading,flight.speed);
    playerFlares.update(dt); opponentFlares.update(dt);
    if(match.round>0)for(const rack of remoteFlares)rack.update(dt);
    if (!crash.active || match.active) launchOpponentMissile();
    updateAircraft(dt,flight.x,flight.y,flight.z,flight.heading,flight.pitch,flight.bank,flight.boost,true);
    if (!crash.active) updateOpponentWeapons();
    updateBomb(dt,true);
    if (weapons.bomb && !crash.active && pilot.active) dropBomb();
    if (wasCrashed && !crash.active) resetGun(match.round>0);
    updateGun(dt, weapons.gun && !crash.active && pilot.active, pilot.active);
    if (weapons.missile && !crash.active && pilot.active && (weapons.manualLaunch || (seeker.enabled && seeker.locked)))
        fireMissile(seeker.enabled && seeker.locked);
    const count = missileCount();
    mixSound(flight.boost,flight.speed,crash.active);
    paintWorld(flight.elapsed,flight.x,flight.y,flight.z,flight.heading,!crash.active);
    presentFrame(unscaledDt, true);
    updateMission(dt,pilot.active,missileThreat.incoming);
    updateDeck(count);
    updateAim(pilot);
    controls.start = false; controls.brake = false; controls.fire = false; controls.flare = false; controls.bomb = false; controls.roll = false; controls.gunPressed = false;
}

export function lateUpdate(dt:number):void {stepLanGame(dt);}
