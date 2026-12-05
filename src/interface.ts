import { openLan, closeLan } from "./lan-session";
import { friendlyPilot } from "./lobby";
import { botLimit, enemyLock, matchAircraft, sightBot, capacities, match, roundMinutes, rules } from "./match-flight";
import { matchModes } from "./lobby";
import type { LobbyState } from "./lobby";
import { aircraftNames } from "./fleet-layout";
import { HeadingDisplay } from "./compass";
import { mapNames } from "./world";
import { missionText } from "./patrol-mission";
import { playerFlares } from "./flares";
import { missileReloadTime, missileThreat, chooseAircraft, previewAircraft, settleAircraft } from "./aircraft";
import { collisionSkin, opponent, opponentRotation, seeker, targetPosition, targetExists } from "./practice-plane";
import { Quaternion, Raycaster, Vector3 } from "three";
import { input } from "clay";
import type { FlightControls } from "./flight";
import { flight, crash, CRASH_SECONDS, outsideSeconds } from "./flight";
import { camera, dragPreview, orbitHeld, setBriefingCamera } from "./cameras";
import { soundOn, toggleSound } from "./sound";
import { mountFlightDeck } from "./deck";
import { projectCourse, projectSight } from "./mouse-aim";
import { damage } from "./aircraft-damage";
import { gun, projectGunLead, sightPoint } from "./gun";
import { bomb } from "./bomb";
import "../index.css";


const leadPoint = new Vector3(), leadScreen = new Vector3();
const leadRay = new Raycaster(), localEye = new Vector3(), localRay = new Vector3(), inverseRook = new Quaternion();

const sightPosition=new Vector3();
function leadOverlapsAircraft(): boolean {
    const skin = sightBot ? sightBot.skin : collisionSkin();
    if (!skin) return false;
    const position=sightBot?sightPosition.copy(sightBot.root.position):targetPosition;
    inverseRook.copy(sightBot?sightBot.rotation:opponentRotation).invert();
    localEye.copy(camera.position).sub(position).applyQuaternion(inverseRook);
    localRay.copy(leadPoint).sub(camera.position).normalize().applyQuaternion(inverseRook);
    leadRay.set(localEye, localRay);
    return leadRay.intersectObject(skin, true).length > 0;
}

function element(name: string): HTMLElement {
    return document.getElementById(name)!;
}
export const controls = { leaveLocal:false, mainMenu:false, start:false, brake:false, fire:false, flare:false, bomb:false, roll:false, boost:false, gun:false, gunPressed:false, pause:false, resume:false };
let gunPointer = -1;
let boostPointer = -1;
export function releaseTouchControls(): void {
    gunPointer = -1;
    boostPointer = -1;
    controls.gun = false;
    controls.gunPressed = false;
    controls.boost = false;
    controls.brake = false;
    controls.bomb = false;
    controls.flare = false;
    if (deck !== undefined) {
        deck.gunButton.className = "";
        deck.boostButton.className = "";
    }
}
export let selectedMap = 0;
let menuStage="modes";
let soloBots=1;
export function singleplayerBots():number {return menuStage==="solo"?soloBots:0;}
export let inBriefing=false;
let previewPointer=-1;
export function previewOrbitIdle():boolean {return (menuStage==="modes" || inBriefing) && previewPointer<0;}

let sendLobbyChange:((field:string,step:number)=>void) | undefined;
let lobbyHost=false;
let snapshot:LobbyState | undefined;
export let localPilot=-1;
export function onlineRoom():LobbyState | undefined {return snapshot;}
let roomAction="create";
let requestingRoom=false;
let roomFormVersion=0;
function openRoomForm(action:string):void {
    openBriefing(true);
    menuStage="room";roomAction=action;roomFormVersion++;requestingRoom=false;
    const title=action==="create"?"Create Room":"Join Room";
    element("brief-mode").textContent=title;
    element("room-submit").textContent=title;
    element("room-feedback").textContent="";
    element("room-actions").style.display="none";
    element("multi-options").style.display="none";
    element("room-form").style.display="block";
    element("room-address-label").style.display=action==="join"?"flex":"none";
    document.querySelector(".brief-pickers")!.setAttribute("style","display:none");
}
async function submitRoom():Promise<void> {
    if (requestingRoom || menuStage!=="room") return;
    const nameField=element("room-callsign"),addressField=element("room-address");
    if (!(nameField instanceof HTMLInputElement) || !(addressField instanceof HTMLInputElement)) return;
    const callsign=nameField.value.trim(),address=addressField.value.trim();
    const feedback=element("room-feedback");
    const letters="abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-";
    if (!callsign || callsign.length>20 || callsign.split("").some(c=>!letters.includes(c))) {
        feedback.textContent="Use 1–20 letters, numbers, dashes or underscores for your callsign.";return;
    }
    const octets=address.split(".");
    if (roomAction==="join" && (octets.length!==4 || octets.some(n=>!n || n.length>3 || String(Number(n))!==n || Number(n)<0 || Number(n)>255 || n.split("").some(c=>!"0123456789".includes(c))))) {
        feedback.textContent="Enter the host’s LAN or VPN IPv4 address.";return;
    }
    requestingRoom=true;
    const version=roomFormVersion;
    feedback.textContent=roomAction==="join"?"Joining room…":"Creating room…";
    try {
        await openLan(roomAction==="create",address,callsign);
        if(version!==roomFormVersion || menuStage!=="room")closeLan();
        else feedback.textContent="Waiting for the lobby…";
    } catch (error) {
        if(version===roomFormVersion && menuStage==="room")
            feedback.textContent=error instanceof Error?error.message:"Unable to connect.";
        requestingRoom=false;
    }
}
export function leaveLanLobby(message=""):void {
    closeLan();
    sendLobbyChange=undefined;lobbyHost=false;localPilot=-1;
    requestingRoom=false;
    if(match.active && snapshot) {
        snapshot.inFlight=false;
        return;
    }
    snapshot=undefined;
    if(message){openRoomForm(roomAction);element("room-feedback").textContent=message;}
    else backToModes();
}
export function connectLobby(send:(field:string,step:number)=>void):void {
    sendLobbyChange=send;
}
export function receiveLobby(state:LobbyState,id:number):void {
    snapshot=state;
    localPilot=id;
    if (menuStage==="network" && !match.active) drawLobby();
}

function drawLobby():void {
    const state=snapshot;
    const me=state?.pilots.find(p=>p.id===localPilot);
    lobbyHost=!!me && state?.owner===localPilot;
    element("briefing").className=lobbyHost?"local-setup":"local-setup guest";
    element("brief-mode").textContent=lobbyHost?"Your lobby":"Joined lobby";
    element("network-start").style.display=lobbyHost?"flex":"none";
    element("guest-wait").style.display=me && !lobbyHost?"block":"none";
    element("local-launch").style.display="none";
    element("room-actions").style.display="none";
    element("back-to-modes").style.display="block";
    element("back-to-modes").textContent="‹  Leave room";
    for (const id of ["rule-mode","rule-slots","rule-time","bot-less","bot-more"]) {
        if (lobbyHost) element(id).removeAttribute("disabled");
        else element(id).setAttribute("disabled","");
    }
    const roster=element("lobby-roster");
    roster.style.display="block";
    if (!state || !me) {
        roster.textContent="Connecting…";
        return;
    }
    rules.mode=state.mode;rules.slots=state.slots;rules.time=state.time;rules.bots=state.bots;rules.team=me.team;
    refreshRules();
    selectedMap=state.map;
    element("map-name").textContent=mapNames[state.map];
    element("map-name").setAttribute("aria-label",lobbyHost?"Map":"Map chosen by the host");
    previewAircraft(me.aircraft);
    element("selected-aircraft").textContent=aircraftNames[me.aircraft];
    roster.textContent="";
    for (const pilot of state.pilots) {
        const row=document.createElement("div");
        if (pilot.id!==localPilot) row.className=friendlyPilot(state.mode,me.team,pilot.team)?"friendly-pilot":"hostile-pilot";
        const role=pilot.id===state.owner?(pilot.id===localPilot?" (you, host)":" (host)"):(pilot.id===localPilot?" (you)":"");
        row.textContent=pilot.callsign+role+" · "+aircraftNames[pilot.aircraft];
        roster.appendChild(row);
    }
}

function changeSoloBots(step:number):void {
    soloBots=Math.max(1,Math.min(9,soloBots+step));
    element("solo-bot-count").textContent=String(soloBots);
    element("solo-bot-less").setAttribute("aria-disabled",String(soloBots===1));
    element("solo-bot-more").setAttribute("aria-disabled",String(soloBots===9));
}
const limits=roundMinutes.map(minutes=>minutes===0?"Unlimited":minutes+" min");
function refreshBots():void {
    rules.bots=Math.min(rules.bots,botLimit());
    element("bot-count").textContent=String(rules.bots);
    element("bot-less").setAttribute("aria-disabled",String(rules.bots===0));
    element("bot-more").setAttribute("aria-disabled",String(rules.bots===botLimit()));
    element("start-count").textContent=(capacities[rules.slots]+rules.bots)+" of 10 starts reserved";
}
function cycleRule(key:string):void{
    if (sendLobbyChange) {
        if (lobbyHost || key==="team") sendLobbyChange(key,1);
        return;
    }
    if(key==="mode")rules.mode=(rules.mode+1)%matchModes.length;
    if(key==="slots")rules.slots=(rules.slots+1)%capacities.length;
    if(key==="team" && rules.mode===0)rules.team=1-rules.team;
    if(key==="time")rules.time=(rules.time+1)%limits.length;
    refreshRules();
}
function changeBots(step:number):void {
    if (sendLobbyChange) {
        if (lobbyHost) sendLobbyChange("bot",step);
        return;
    }
    rules.bots=Math.max(0,Math.min(botLimit(),rules.bots+step));
    refreshBots();
}
function refreshRules():void {
    refreshBots();
    element("rule-mode-value").textContent=matchModes[rules.mode];
    element("rule-slots-value").textContent=String(capacities[rules.slots]);
    element("rule-team").style.display=rules.mode===0?"flex":"none";
    element("rule-team-value").textContent=rules.team===0?"Blue":"Gold";
    element("rule-time-value").textContent=limits[rules.time];
}
function openBriefing(multi:boolean):void {
    menuStage=multi?"multi":"solo";
    inBriefing=true;
    element("briefing").className=multi?"local-setup":"";
    if(multi)refreshBots();else changeSoloBots(0);
    element("mode-screen").style.display="none";
    element("briefing").style.display="block";
    element("solo-options").style.display=multi?"none":"block";
    element("multi-options").style.display=multi?"block":"none";
    element("room-actions").style.display=multi && !sendLobbyChange?"flex":"none";
    element("room-form").style.display="none";
    element("back-to-modes").textContent="‹  Back";
    document.querySelector(".brief-pickers")!.removeAttribute("style");
    element("launch").style.display=multi?"none":"flex";
    element("brief-mode").textContent=multi?"Multiplayer":"Singleplayer";
    setBriefingCamera(true);
    document.activeElement?.blur();
}
function backToModes():void {
    controls.start = false;
    menuStage="modes";
    inBriefing=false;
    settleAircraft();
    element("briefing").style.display="none";
    element("mode-screen").style.display="block";
    setBriefingCamera(false);
    document.activeElement?.blur();
}
function stepMap(direction:number):void {
    if (sendLobbyChange) {
        if (lobbyHost) sendLobbyChange("map",direction);
        return;
    }
    selectedMap = (selectedMap + direction + mapNames.length) % mapNames.length;
    element("map-name").textContent = mapNames[selectedMap];
    document.activeElement?.blur();
}
function stepChoice(direction:number):void{
    if (sendLobbyChange) {
        sendLobbyChange("aircraft",direction);
        return;
    }
    element("selected-aircraft").textContent=chooseAircraft(direction);
    document.activeElement?.blur();
}
export function menuLaunchRequested():boolean {
    if (sendLobbyChange && menuStage!=="network") {
        openBriefing(true);
        menuStage="network";
        drawLobby();
    }
    if(menuStage==="modes")return controls.start || input.keyboard.justPressed("Enter");
    if(menuStage==="room"){if(input.keyboard.justPressed("Escape")){closeLan();openBriefing(true);}return false;}
    if(menuStage!=="network" && input.keyboard.justPressed("Escape")){backToModes();return false;}
    if(input.keyboard.justPressed("ArrowUp"))stepMap(-1);
    if(input.keyboard.justPressed("ArrowDown"))stepMap(1);
    if(input.keyboard.justPressed("ArrowLeft"))stepChoice(-1);
    if(input.keyboard.justPressed("ArrowRight"))stepChoice(1);
    if (menuStage==="network") return !!snapshot?.inFlight && !!snapshot.pilots.find(p=>p.id===localPilot);
    return (controls.start || (menuStage==="solo" && input.keyboard.justPressed("Enter")));
}
class DeckElements {
    readonly instruments = element("flight-instruments");
    readonly aim = element("aim-hud");
    readonly gunDot = element("gun-dot");
    readonly aimPoint = element("aim-point");
    readonly flightStatus = element("flight-status");
    readonly seekerStatus = element("seeker-status");
    readonly aircraftLabel = element("aircraft-label");
    readonly result = element("combat-result");
    readonly mission = element("patrol-mission");
    readonly areaWarning = element("area-warning");
    readonly lead = element("gun-lead");
    readonly threatWarning = element("threat-warning");
    readonly marker = element("seeker-marker");
    readonly throttle = element("throttle");
    readonly airframeStatus = element("airframe-status");
    readonly crashNotice = element("crash-notice");
    readonly respawnTimer = element("respawn-timer");
    readonly respawnCount = element("respawn-count");
    readonly touchPad = element("touch-pad");
    readonly gunButton = element("gun-btn");
    readonly bombButton = element("bomb-btn");
    readonly flareStatus = element("flare-status");
    readonly missileStock = element("missile-stock");
    readonly bombStock = element("bomb-stock");
    readonly flareButton = element("flare-btn");
    readonly bombStatus = element("bomb-status");
    readonly bombState = element("bomb-state");
    readonly boostButton = element("boost-btn");
    readonly gunMeter = element("gun-meter");
    readonly gunStatus = element("gun-status");
    readonly heatBars = this.gunMeter.querySelectorAll("i");
    readonly title = element("card");
    readonly loader = element("loader");
    readonly pct = element("pct");
    readonly progress = element("progress");
    readonly telemetry = element("telemetry");
    readonly speed = element("spd");
    readonly alt = element("alt");
    readonly compass = new HeadingDisplay();
    readonly icons = [element("m0"),element("m1"),element("m2"),element("m3")];
    constructor() {
        this.touchPad.style.display = "none";
        const surface=element("orbit-surface");
        let px=0,py=0;
        surface.addEventListener("pointerdown",(e:Event)=>{
            if(previewPointer>=0 || e.button!==0)return;
            previewPointer=e.pointerId;px=e.clientX;py=e.clientY;
            surface.setPointerCapture(previewPointer);
        });
        surface.addEventListener("pointermove",(e:Event)=>{
            if(e.pointerId!==previewPointer)return;
            dragPreview(e.clientX-px,e.clientY-py);px=e.clientX;py=e.clientY;
        });
        function stopDrag(e:Event):void {if(e.pointerId===previewPointer)previewPointer=-1;}
        surface.addEventListener("pointerup",stopDrag);
        surface.addEventListener("pointercancel",stopDrag);
        window.addEventListener("blur",()=>{previewPointer=-1;});
        element("pause-button").style.display="none";
        this.telemetry.style.display = "none";
        element("pause-button").addEventListener("click", () => { controls.pause = true; });
        element("resume").addEventListener("click", () => { controls.resume = true; });
        element("map-choice").addEventListener("click",()=>stepMap(1));
        element("map-prev").addEventListener("click",()=>stepMap(-1));
        element("launch").addEventListener("click", () => { controls.start = true; });
        element("single-mode").addEventListener("click",()=>openBriefing(false));
        element("multi-mode").addEventListener("click",()=>openBriefing(true));
        element("back-to-modes").addEventListener("click",()=>{if(menuStage==="network")leaveLanLobby();else if(menuStage==="room"){closeLan();openBriefing(true);}else backToModes();});
        element("create-room").addEventListener("click",()=>openRoomForm("create"));
        element("join-room").addEventListener("click",()=>openRoomForm("join"));
        element("room-submit").addEventListener("click",()=>{submitRoom();});
        element("aircraft-prev").addEventListener("click",()=>stepChoice(-1));
        element("aircraft-next").addEventListener("click",()=>stepChoice(1));
        element("solo-bot-less").addEventListener("click",()=>changeSoloBots(-1));
        element("solo-bot-more").addEventListener("click",()=>changeSoloBots(1));
        element("bot-less").addEventListener("click",()=>changeBots(-1));
        element("bot-more").addEventListener("click",()=>changeBots(1));
        element("network-start").addEventListener("click",()=>{if(lobbyHost && sendLobbyChange)sendLobbyChange("start",1);});
        element("local-launch").addEventListener("click",()=>{controls.start=true;});
        element("main-menu").addEventListener("click",()=>{controls.mainMenu=true;});
        element("quit-game").addEventListener("click",()=>window.close());
        element("leave-local").addEventListener("click",()=>{if(sendLobbyChange){if(lobbyHost)sendLobbyChange("end",1);}else controls.leaveLocal=true;});
        for(const key of ["mode","slots","team","time"]){
            element("rule-"+key).addEventListener("click",()=>cycleRule(key));
        }
        element("sound").addEventListener("click", () => {
            toggleSound();
            element("sound-state").textContent = soundOn ? "ON" : "OFF";
            element("speaker").setAttribute("src", soundOn ? "assets/graphics/sound-on.png" : "assets/graphics/sound-off.png");
        });
        element("brake-btn").addEventListener("click",()=>{controls.brake=true;});
        element("roll-btn").addEventListener("pointerdown", () => { controls.roll = true; });
        element("fire-btn").addEventListener("pointerdown", () => { controls.fire = true; });
        this.flareButton.addEventListener("pointerdown", () => { controls.flare = true; });
        this.bombButton.addEventListener("pointerdown", () => {
            if (bomb.cooldown <= 0) controls.bomb = true;
        });
        this.gunButton.addEventListener("pointerdown", (e: Event) => {
            if (gunPointer >= 0) return;
            gunPointer = e.pointerId;
            controls.gun = true;
            controls.gunPressed = true;
            this.gunButton.className = "engaged";
            this.gunButton.setPointerCapture(e.pointerId);
        });
        this.gunButton.addEventListener("pointerup", (e: Event) => {
            if (e.pointerId !== gunPointer) return;
            gunPointer = -1;
            controls.gun = false;
            this.gunButton.className = "";
        });
        this.gunButton.addEventListener("pointercancel", (e: Event) => {
            if (e.pointerId !== gunPointer) return;
            gunPointer = -1;
            controls.gun = false;
            controls.gunPressed = false;
            this.gunButton.className = "";
        });
        this.boostButton.addEventListener("pointerdown", (e:Event) => {
            if (boostPointer >= 0) return;
            boostPointer = e.pointerId;
            controls.boost = true;
            this.boostButton.className = "engaged";
            this.boostButton.setPointerCapture(e.pointerId);
        });
        const releaseBoost = (e: Event): void => {
            if (e.pointerId !== boostPointer) return;
            boostPointer = -1;
            controls.boost = false;
            this.boostButton.className = "";
        };
        this.boostButton.addEventListener("pointerup", releaseBoost);
        this.boostButton.addEventListener("pointercancel", releaseBoost);
        window.addEventListener("blur", () => { releaseTouchControls(); });
    }
}
let deck: DeckElements | undefined;
mountFlightDeck(() => { deck = new DeckElements(); });
let countdown = 0;
let shownAmmo = -1;
let shownMissileStock = "";
let shownHeat = -1;
let shownBars = -1;
let shownHeatMode = "";
let shownBombSeconds = -1;
let shownFlareSeconds = -1;
let shownFlares = -1;
let nextReading = 0;
let touch = false;
let flying = false;
export function useTouch(): void {
    if (deck === undefined) return;
    if (touch) return;
    touch = true;
    deck.touchPad.style.display = "flex";
    element("desktop-guide").style.display = "none";
    element("touch-guide").style.display = "block";
    element("resume-key").style.display = "none";
}
export function useMouse(): void {
    if (deck === undefined || !touch || controls.boost || controls.gun) return;
    touch = false;
    deck.touchPad.style.display = "none";
    element("desktop-guide").style.display = "block";
    element("touch-guide").style.display = "none";
    element("resume-key").style.display = "inline";
}
export function showPause(open: boolean): void {
    if (open) { releaseTouchControls(); hideScoreboard(); }
    element("pause-menu").style.display = open ? "flex" : "none";
    element("in-flight-hud").style.display = open ? "none" : "block";
    document.documentElement.style.cursor = "default";
    if (open) element("resume").focus();
    else document.activeElement?.blur();
}
export function showLoading(n: number): void {
    if (deck === undefined) return;
    if (n >= 1) deck.loader.style.display = "none";
    else {
        deck.loader.style.display = "flex";
        const p = String(Math.floor(n*100)) + "%";
        deck.pct.textContent = p;
        deck.progress.style.width = p;
    }
}
export function localSetupSelected():boolean {return menuStage==="multi";}
export function returnToMatchSetup(mainMenu=false,solo=false):void {
    if(!deck)return;
    hideScoreboard();
    for (const label of matchLabels) label.remove();
    matchLabels.length=0;
    flying=false;
    deck.title.style.display="block";
    deck.touchPad.style.display="none";
    nextReading=0;
    deck.crashNotice.style.display="none";
    deck.instruments.style.display="block";
    element("pause-button").style.display="none";
    countdown=0;
    if(mainMenu)leaveLanLobby();
    else {
        if(!sendLobbyChange)snapshot=undefined;
        openBriefing(!solo);
    }
}
export function closeTitle(): void {
    if (deck === undefined) return;
    settleAircraft();
    document.activeElement?.blur();
    flying = true;
    for (const aircraft of matchAircraft) {
        const label=document.createElement("span");
        label.className="match-aircraft-label "+(friendlyPilot(match.mode,rules.team,aircraft.team)?"friendly-pilot":"hostile-pilot");
        deck.instruments.appendChild(label);
        matchLabels.push(label);
    }
    deck.touchPad.style.display=touch?"flex":"none";
    element("leave-local").style.display=match.active && (!sendLobbyChange || lobbyHost)?"block":"none";
    element("leave-local").textContent=sendLobbyChange?"End match for everyone":match.solo?"Return to Singleplayer setup":"Return to match setup";
    element("pause-button").style.display="flex";
    deck.title.style.display = "none";

}
export function updateDeck(count: number): void {
    if (deck === undefined) return;
    if (crash.active) {
        const remaining = Math.max(1, Math.ceil(CRASH_SECONDS - crash.age - 0.000001));
        if (countdown === 0) {
            deck.instruments.style.display = "none";
            deck.crashNotice.style.display = "flex";
        }
        if (countdown !== remaining) deck.respawnCount.textContent = String(remaining);
        deck.respawnTimer.style.visibility = "visible";
        countdown = remaining;
        return;
    }
    if (countdown > 0) {
        deck.crashNotice.style.display = "none";
        deck.instruments.style.display = "block";
        nextReading = 0;
        countdown = 0;
    }
    const flareSeconds = Math.ceil(playerFlares.cooldown);
    if (shownFlareSeconds !== flareSeconds || shownFlares !== playerFlares.remaining) {
        shownFlares = playerFlares.remaining;
        shownFlareSeconds = flareSeconds;
        deck.flareStatus.textContent = "FLR " + shownFlares + "/" + playerFlares.flares.length + (flareSeconds > 0 ? " · " + flareSeconds + "s" : "");
        deck.flareButton.textContent = flareSeconds > 0 ? String(flareSeconds) + "s" : "FLR " + shownFlares;
        deck.flareButton.className = flareSeconds > 0 ? "rearming" : "";
    }
    const seconds = Math.ceil(Math.max(0, bomb.cooldown));
    if (seconds !== shownBombSeconds) {
        const cooling = seconds > 0;
        deck.bombStock.textContent = cooling ? "BOMB 0/1" : "BOMB 1/1";
        deck.bombState.textContent = cooling ? String(seconds) + "s" : "READY";
        deck.bombStatus.className = cooling ? "bomb-status rearming" : "bomb-status";
        deck.bombButton.className = cooling ? "rearming" : "";
        deck.bombButton.setAttribute("aria-disabled", cooling ? "true" : "false");
        shownBombSeconds = seconds;
    }
    const percent = Math.round(Math.max(0, Math.min(1, gun.heat)) * 100);
    if (percent !== shownHeat) {
        deck.gunMeter.setAttribute("aria-valuenow", String(percent));
        shownHeat = percent;
    }
    const bars = Math.ceil(gun.heat * deck.heatBars.length);
    if (bars !== shownBars) {
        for (let i = 0; i < deck.heatBars.length; i++) deck.heatBars[i].className = i < bars ? "active" : "";
        shownBars = bars;
    }
    const mode = gun.locked ? "locked" : gun.heat >= 0.6 ? "warm" : "ready";
    if (mode !== shownHeatMode) {
        deck.gunMeter.className = mode === "ready" ? "gun-meter" : "gun-meter " + mode;
        deck.gunStatus.textContent = gun.locked ? "GUN LOCKED" : "GUN HEAT";
        shownHeatMode = mode;
    }
    deck.compass.update(flight.heading,flying || inBriefing);
    let stock = "MSL " + count + "/" + deck.icons.length;
    if (count < deck.icons.length) {
        const timers:number[]=[];
        for (let rail=0;rail<deck.icons.length;rail++) {
            const remaining=Math.ceil(missileReloadTime(rail));
            if (remaining>0) timers.push(remaining);
        }
        timers.sort((a,b)=>a-b);
        stock += " · " + timers.map(t=>String(t)+"s").join(" ");
    }
    if (stock !== shownMissileStock) {
        deck.missileStock.textContent = stock;
        shownMissileStock = stock;
    }
    if (count !== shownAmmo) {
        shownAmmo = count;
        for(let i=0;i<4;i++) deck.icons[i].style.opacity = i < count ? "1" : "0.2";
    }
    if (flight.elapsed < nextReading) return;
    nextReading = flight.elapsed + 0.12;
    deck.telemetry.style.display = flying ? "block" : "none";
    deck.speed.textContent = Math.round(flight.speed * 1.94384) + " KT";
    deck.alt.textContent = Math.round(flight.y * 3.28084) + " FT";
}

const targetScreen = new Vector3();
let shownThrottle = "";
let shownConfiguration = "";

function updateLeadCue(cue: HTMLElement, eligible: boolean, targetX: number, targetY: number, halfHeight: number): void {
    if (eligible) {
        projectGunLead(leadPoint);
        projectSight(leadPoint, leadScreen);
        const dx = targetX - leadScreen.x, dy = targetY - leadScreen.y;
        const separation = Math.hypot(dx, dy);
        const diameter = Math.max(6, Math.min(12, window.innerHeight * .0065));
        // Trim the connector independently. A short gap still has room for the sight itself.
        const aircraftRadius = 11 * window.innerHeight / (2 * halfHeight);
        const length = Math.max(0, separation - aircraftRadius - 2);
        const onScreen = leadScreen.z < -camera.near && Math.abs(leadScreen.x) < window.innerWidth * .49 &&
            Math.abs(leadScreen.y) < window.innerHeight * .49;
        if (onScreen && separation > diameter * .65 && (length > diameter || !leadOverlapsAircraft())) {
            cue.style.display = "block";
            cue.className = length > diameter * 1.4 ? "" : "compact";
            cue.style.fontSize = diameter.toFixed(1) + "px";
            cue.style.width = length.toFixed(1) + "px";
            cue.style.transform = "translate(" + leadScreen.x.toFixed(1) + "px," + leadScreen.y.toFixed(1) +
                "px) rotate(" + (Math.atan2(dy, dx) * 180 / Math.PI).toFixed(2) + "deg)";
            return;
        }
    }
    cue.style.display = "none";
}

let scoreTotal=-1;
function hideScoreboard():void {
    if (scoreTotal<0) return;
    element("match-scoreboard").style.display="none";
    scoreTotal=-1;
}

function updateScoreboard():void {
    if (!match.active || !input.keyboard.isDown("Tab")) {hideScoreboard();return;}
    let total=match.kills;
    for (const bot of matchAircraft) total+=bot.kills;
    if (total===scoreTotal) return;
    scoreTotal=total;
    const scores=[{name:"You",kills:match.kills,seat:0}];
    for (let i=0;i<matchAircraft.length;i++) {
        const bot=matchAircraft[i];
        scores.push({name:bot.callsign,kills:bot.kills,seat:i+1});
    }
    scores.sort((a,b)=>b.kills-a.kills || a.seat-b.seat);
    const body=element("scoreboard-rows");
    body.textContent="";
    for (const score of scores) {
        const row=document.createElement("div"),name=document.createElement("span"),kills=document.createElement("b");
        row.className="score-line";name.textContent=score.name;kills.textContent=String(score.kills);
        row.appendChild(name);row.appendChild(kills);body.appendChild(row);
    }
    element("match-scoreboard").style.display="block";
}
window.addEventListener("blur",hideScoreboard);

const matchLabels:HTMLElement[]=[];
const matchScreen=new Vector3();
function updateMatchLabels():void {
    for (let i=0;i<matchLabels.length;i++) {
        const label=matchLabels[i], aircraft=matchAircraft[i], pos=aircraft.root.position;
        matchScreen.copy(pos);
        projectSight(matchScreen,matchScreen);
        const width=window.innerWidth, height=window.innerHeight;
        const visible=aircraft.root.visible && !aircraft.down && !crash.active && -matchScreen.z>camera.near && -matchScreen.z<camera.far &&
            Math.abs(matchScreen.x)<width*.49 && Math.abs(matchScreen.y)<height*.47;
        label.style.display=visible?"block":"none";
        if (visible) {
            label.style.left=(width*.5+matchScreen.x)+"px";
            label.style.top=(height*.5+matchScreen.y)+"px";
            const km=Math.hypot(pos.x-flight.x,pos.y-flight.y,pos.z-flight.z)/1000;
            label.textContent=aircraft.callsign+" · "+km.toFixed(2)+" km";
        }
    }
}

export function updateAim(pilot: FlightControls): void {
    if (deck === undefined) return;
    updateScoreboard();
    if (match.active) updateMatchLabels();
    const aiming = pilot.active && !touch && input.pointer.locked && !orbitHeld && !crash.active;
    deck.aim.style.display = aiming ? "block" : "none";
    deck.flightStatus.style.display = pilot.active && !crash.active ? "flex" : "none";
    if (aiming) {
        projectSight(sightPoint,targetScreen);
        deck.gunDot.style.display = targetScreen.z < -camera.near ? "block" : "none";
        deck.gunDot.style.transform = "translate(" + targetScreen.x.toFixed(1) + "px," + targetScreen.y.toFixed(1) + "px)";
        projectCourse(pilot,targetScreen);
        deck.aimPoint.style.transform = "translate(" + targetScreen.x.toFixed(1) + "px," + targetScreen.y.toFixed(1) + "px)";
    }
    deck.seekerStatus.textContent = seeker.enabled && !crash.active ? (seeker.locked ? "IR LOCK" : "IR SEARCH") : "";
    const position=sightBot?sightPosition.copy(sightBot.root.position):targetPosition;
    targetScreen.copy(position);
    camera.worldToLocal(targetScreen);
    const depth = -targetScreen.z;
    const halfHeight = Math.max(.01, depth) * Math.tan(camera.fov * Math.PI / 360);
    targetScreen.x /= halfHeight * camera.aspect;
    targetScreen.y /= halfHeight;
    const dx = position.x-flight.x, dz = position.z-flight.z;
    const distance = Math.hypot(dx,position.y-flight.y,dz);
    const visible = pilot.active && !crash.active && (match.active ? sightBot!==undefined : targetExists(seeker.generation)) &&
        depth > camera.near && depth < camera.far && Math.abs(targetScreen.x) < .98 && Math.abs(targetScreen.y) < .94;
    deck.aircraftLabel.style.display = visible && !match.active ? "block" : "none";
    if (visible && !match.active) {
        deck.aircraftLabel.style.left = String(50 + 50 * targetScreen.x) + "%";
        deck.aircraftLabel.style.top = String(50 - 50 * targetScreen.y) + "%";
        deck.aircraftLabel.textContent = "Rook · " + (distance/1000).toFixed(2) + " km";
    }
    const destroyed = match.active ? match.destroyedUntil>match.elapsed : damage.destroyedUntil>flight.elapsed;
    const part=match.active ? (match.hitUntil>match.elapsed?match.hitPart:"") :
        damage.feedback>0 && targetExists(seeker.generation)?damage.lastPart:"";
    deck.result.className = destroyed ? "destroyed" : "";
    deck.result.textContent = !pilot.active || crash.active ? "" : destroyed ? "Aircraft destroyed" :
        part ? "Hit · " + part : "";
    updateLeadCue(deck.lead, visible && distance <= 1000 && !orbitHeld,
        targetScreen.x * window.innerWidth * .5, -targetScreen.y * window.innerHeight * .5, halfHeight);
    const threat = missileThreat.incoming ? "MISSILE INCOMING" : (enemyLock || opponent.locked) ? "ENEMY LOCK" : "";
    const threatPosition = missileThreat.incoming ? missileThreat.position : enemyLock ? sightPosition.copy(enemyLock.root.position) : targetPosition;
    const bearing = Math.round(Math.atan2(threatPosition.x-flight.x,flight.z-threatPosition.z) * 180/Math.PI + 360) % 360;
    const seconds=Math.ceil(match.remaining);
    const clock=match.minutes>0?Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0"):"";
    const side=match.mode===0?(rules.team===0?"Blue":"Gold"):match.mode===1?"":matchModes[match.mode];
    const matchStatus=side && clock ? side+" · "+clock : side || clock;
    deck.mission.textContent = match.active ? matchStatus : !crash.active ? missionText : "";
    deck.areaWarning.textContent = outsideSeconds > 0 && !crash.active ? "RETURN TO PATROL AREA · " + Math.ceil(10-outsideSeconds) + "s" : "";
    deck.threatWarning.textContent = threat && !crash.active ? threat + " · " + bearing + "°" : "";
    const markerVisible = seeker.locked && visible;
    deck.marker.style.display = markerVisible ? "block" : "none";
    if (markerVisible) {
        deck.marker.style.left = String(50 + 50 * targetScreen.x) + "%";
        deck.marker.style.top = String(50 - 50 * targetScreen.y) + "%";
        deck.marker.style.borderColor = seeker.locked ? "#ff9866" : "#ffe1ac";
    }
    const percent = Math.round(flight.throttle * 100);
    const throttle = "THR " + String(percent) + "%" + (percent > 100 ? " WEP" : "") + (flight.stall>.28 ? " · STALL" : "");
    if (throttle !== shownThrottle) {
        deck.throttle.textContent = throttle;
        shownThrottle = throttle;
    }
    const flaps = pilot.flaps === 3 ? "FLAPS LANDING" : pilot.flaps === 2 ? "FLAPS TAKEOFF" : pilot.flaps === 1 ? "FLAPS COMBAT" : "";
    const configuration = [flaps, pilot.gear ? "GEAR DOWN" : "", pilot.airbrake ? "AIRBRAKE" : ""]
        .filter((label) => label.length > 0).join("  /  ");
    if (configuration !== shownConfiguration) {
        deck.airframeStatus.textContent = configuration;
        element("brake-btn").className=pilot.airbrake?"engaged":"";
        shownConfiguration = configuration;
    }
}
