import "../main";
import type { Page } from "clay/render";
import { PatrolLobby, lobbyBotStations, lobbyPilotStation } from "../src/lobby";
import { connectLobby, receiveLobby, selectedMap } from "../src/interface";
import { match, matchAircraft } from "../src/match-flight";
import { fleetState } from "../src/fleet-layout";
import { settleAircraft } from "../src/aircraft";
import { flight, spawnSlot, stationPosition } from "../src/flight";

export default async function verify(page:Page):Promise<void> {
    const room=new PatrolLobby();
    room.join(7,"Guest",false);
    room.join(15,"Owner",true);
    if (room.state.owner!==15 || room.change(7,"map",1)) throw new Error("Guest map authority");
    const guestStation=lobbyPilotStation(room.state,room.state.pilots[0]);
    const hostStation=lobbyPilotStation(room.state,room.state.pilots[1]);
    if(guestStation<0 || hostStation<0 || guestStation===hostStation)
        throw new Error("Players were not given unique lobby stations on join");
    room.join(8,"Other pilot",false);
    const thirdStation=lobbyPilotStation(room.state,room.state.pilots[2]);
    if(thirdStation===guestStation || thirdStation===hostStation)throw new Error("A newcomer reused a reserved start");
    room.leave(8);
    if(lobbyPilotStation(room.state,room.state.pilots[0])!==guestStation ||
        lobbyPilotStation(room.state,room.state.pilots[1])!==hostStation)
        throw new Error("Leaving changed another player's reservation");
    let actor=7;
    connectLobby((field,step)=>{
        if (actor===7 && field==="map") throw new Error("Guest UI sent a map command");
        room.change(actor,field,step);
        receiveLobby(room.state,actor);
    });
    receiveLobby(room.state,actor);
    await page.waitForFunction(()=>document.getElementById("brief-mode")?.textContent==="Joined lobby");
    await page.step(3);
    const guestPreview=stationPosition(guestStation);
    if(spawnSlot!==guestStation || Math.hypot(flight.x-guestPreview.x,flight.z-guestPreview.z)>.01)
        throw new Error("Guest preview did not move to the reserved station on join");
    if (window.getComputedStyle(document.getElementById("map-choice")!).display!=="none") throw new Error("Guest map arrow visible");
    await page.keyboard.press("ArrowDown");
    await page.locator("#aircraft-next").click();
    settleAircraft();
    if (room.state.map!==0 || fleetState.index!==1 || room.state.pilots[1].aircraft!==0) throw new Error("Plane selection isolation");
    if (room.change(7,"start",1) || document.getElementById("network-start")!.getBoundingClientRect().height>0)
        throw new Error("Guest can start the room");
    actor=15;
    receiveLobby(room.state,actor);
    await page.locator("#map-choice").click();
    await page.keyboard.press("ArrowDown");
    actor=7;
    receiveLobby(room.state,actor);
    if (selectedMap!==2 || document.getElementById("selected-aircraft")!.textContent!=="F-8E Crusader") throw new Error("Guest lost map or aircraft");
    actor=15;
    receiveLobby(room.state,actor);
    await page.step(2);
    const hostPreview=stationPosition(hostStation);
    if(spawnSlot!==hostStation || Math.hypot(flight.x-hostPreview.x,flight.z-hostPreview.z)>.01)
        throw new Error("Host preview did not retain its reservation after a map change");
    await page.step(90);
    const x=flight.x,y=flight.y,z=flight.z;
    if(Math.hypot(x-hostPreview.x,z-hostPreview.z)>.01)
        throw new Error("The preview drifted off the reserved station while waiting");
    await page.locator("#network-start").click();
    await page.waitForFunction(()=>match.active);
    if (!room.state.inFlight || room.state.round!==1 || room.state.pilots[0].seat===room.state.pilots[1].seat ||
        !matchAircraft.some(p=>p.callsign==="Guest") || room.change(7,"end",1) || room.change(15,"map",1))
        throw new Error("Online flight did not lock settings or assign distinct starts");
    if(spawnSlot!==hostStation || Math.hypot(flight.x-x,flight.y-y,flight.z-z)>9 ||
        matchAircraft.find(p=>p.callsign==="Guest")?.station!==guestStation)
        throw new Error("Starting the round moved a pilot away from their reserved preview");
    if(lobbyBotStations(room.state).some(station=>station===hostStation || station===guestStation))
        throw new Error("A bot reused a player's preview station");
    await page.keyboard.press("Escape");
    await page.locator("#leave-local").click();
    await page.waitForFunction(()=>!match.active);
    if (room.state.inFlight) throw new Error("The host could not end the round");
}
