import "../main";
import type { Page } from "clay/render";
import { crash, CRASH_SECONDS, flight, queueAirHit, spawnSlot, stationPosition } from "../src/flight";
import { match, matchAircraft } from "../src/match-flight";
import { activeMap } from "../src/world";
import { LanRoom } from "../src/lan-room";
import { lanMessage } from "../src/lan-message";
import type { LanMessage } from "../src/lan-message";
import type { LobbyState } from "../src/lobby";
import { lobbyBotStations, lobbyPilotStation } from "../src/lobby";
import { stationCoordinates } from "../src/spawn-stations";

function verifyLanReservations():void {
    const grants:LanMessage[]=[];
    let state:LobbyState | undefined;
    const room=new LanRoom(message=>{
        if(message.state)state=message.state;
        if(message.kind==="spawn-granted")grants.push(message);
    });
    room.accept(0,lanMessage("join"));
    room.accept(1,lanMessage("join"));
    const start=lanMessage("change");
    start.text="start";start.part=1;
    room.accept(0,start);
    if(!state || !state.inFlight)throw new Error("LAN test round did not start");
    const round=state.round;
    const starts=state.pilots.map(p=>lobbyPilotStation(state!,p));
    const botStarts=lobbyBotStations(state);
    for(let seat=0;seat<2;seat++){
        const pos=stationCoordinates(state.map,starts[seat],false);
        const pose=lanMessage("pose");
        pose.round=round;pose.sequence=1;
        pose.poses.push({seat,life:1,down:true,visible:false,stamp:5,x:pos.x,y:0,z:pos.z,pitch:0,yaw:0,roll:0,
            lock:-1,boost:0,speed:0,stores:0,flaps:0,brake:0});
        room.accept(seat,pose);
    }
    for(let seat=0;seat<2;seat++){
        const request=lanMessage("spawn-request");
        request.round=round;request.seat=seat;request.life=2;
        room.accept(seat,request);
        if(seat===1)room.accept(seat,request);
    }
    if(grants.length!==3 || grants[0].part===grants[1].part || grants[1].part!==grants[2].part)
        throw new Error("Concurrent LAN respawns overlapped or a retry changed its reservation");
    for(let seat=0;seat<2;seat++){
        const station=grants[seat].part;
        if(station===starts[seat] || botStarts.includes(station))
            throw new Error("LAN reserved the last station or a station with a live bot");
    }
}

export default async function verifySpawns(page:Page):Promise<void> {
    verifyLanReservations();
    await page.waitForFunction(()=>flight.elapsed>.1);
    await page.locator("#single-mode").click();
    await page.locator("#map-choice").click();
    await page.step(15);
    for(let i=0;i<8;i++)await page.locator("#solo-bot-more").click();
    const x=flight.x,z=flight.z,previous=spawnSlot;
    await page.locator("#launch").click();
    if(!match.solo || matchAircraft.length!==9 || spawnSlot!==previous || Math.hypot(flight.x-x,flight.z-z)>9)
        throw new Error("Singleplayer moved the plane away from the preview");
    if(activeMap!==1)throw new Error("Singleplayer did not retain the selected map");

    queueAirHit();
    await page.step(2);
    for(let i=0;i<matchAircraft.length;i++){
        const j=i>=previous?i+1:i;
        const pos=stationPosition(j);
        matchAircraft[i].root.position.set(pos.x,pos.y,pos.z);
    }
    crash.age=CRASH_SECONDS;
    await page.step(2);
    if(!crash.active)throw new Error("Player respawned into an occupied station");
    const first=matchAircraft[0];
    first.departed=true;first.root.visible=false;
    await page.step(2);
    if(crash.active || spawnSlot!==(previous===0?1:0))
        throw new Error("Player did not respawn at the one open station");

    const bot=matchAircraft[1], botPrevious=bot.station;
    bot.down=true;bot.root.visible=false;bot.respawn=0;
    await page.step(1);
    const start=stationPosition(bot.station,true);
    if(bot.down || bot.station===botPrevious || Math.hypot(bot.root.position.x-start.x,bot.root.position.z-start.z)>2)
        throw new Error("Bot did not respawn at a different station");
}
