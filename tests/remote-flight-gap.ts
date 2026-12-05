import "../main";
import type { Page } from "clay/render";
import { advanceLocalMatch, matchAircraft, receiveFlightPose, startLocalMatch } from "../src/match-flight";
import type { FlightPose, LobbyState } from "../src/lobby";
import { flight } from "../src/flight";

export default async function check(page:Page):Promise<void> {
    await page.waitForFunction(()=>flight.elapsed>.1);
    const room:LobbyState={
        owner:1,map:0,mode:1,slots:2,time:1,bots:1,inFlight:true,round:1,seed:31,
        pilots:[{id:1,callsign:"Host",aircraft:0,team:0,seat:0},{id:2,callsign:"Guest",aircraft:0,team:1,seat:1}]
    };
    startLocalMatch(room,2);
    const bot=matchAircraft[0];
    const sample:FlightPose={
        seat:bot.seat,life:1,down:false,visible:true,stamp:1,x:0,y:900,z:100,pitch:0,yaw:0,roll:0,
        lock:-2,boost:0,speed:100,stores:31,flaps:0,brake:0
    };
    receiveFlightPose(1,sample);
    receiveFlightPose(2,{...sample,stamp:1.05,z:95});
    advanceLocalMatch(1/60,flight.x,flight.y,flight.z,false);
    const oldZ=bot.root.position.z;
    receiveFlightPose(3,{...sample,stamp:1.9,z:10,yaw:.4});
    if(bot.root.position.z!==oldZ)throw new Error("Late packet teleported the bot");
    advanceLocalMatch(1/60,flight.x,flight.y,flight.z,false);
    if(Math.abs(bot.root.position.z-oldZ)>2.5 || Math.abs(bot.root.quaternion.y)>.03)
        throw new Error("Late packet caused an abrupt correction");
    for(let i=0;i<50;i++)advanceLocalMatch(1/60,flight.x,flight.y,flight.z,false);
    if(Math.abs(bot.root.position.z-10)>1)throw new Error("Bot never caught up after the gap");
    console.log("Bot position and heading recover smoothly after a delayed packet");
}
