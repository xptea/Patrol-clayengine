import { process } from "clay";
import { LanRoom } from "./lan-room";
import { lanMessage } from "./lan-message";
import type { LanMessage } from "./lan-message";

const flag=process.argv.indexOf("--patrol-lan");
const token=flag>=0 ? process.argv[flag+2] : "";
const port=flag>=0 && process.argv[flag+1]==="47630"?47630:47629;
const url="http://127.0.0.1:"+port+"/";
type Packet={id:number,body:string};
let room:LanRoom | undefined;
let id=-1;
let sending=false, generation=0;
let messages:LanMessage[]=[];
let moved:LanMessage[]=[];
let handler:((id:number,m:LanMessage)=>void) | undefined;
let disconnected:((message:string)=>void) | undefined;

async function request(path:string,body:string):Promise<string> {
    const response=await fetch(url+path,{method:"POST",headers:{"X-Patrol-Lan":token},body});
    const text=await response.text();
    if(!response.ok)throw new Error(text);
    return text;
}
export function configureLan(receive:(id:number,m:LanMessage)=>void,lost:(message:string)=>void):void {
    handler=receive;
    disconnected=lost;
}
export async function openLan(hosting:boolean,address:string,callsign:string):Promise<void> {
    if(!token)throw new Error("Open Patrol.exe from the extracted Windows ZIP.");
    const response=await request(hosting?"host":"join",address);
    id=Number(response);
    if(!Number.isInteger(id) || id<0)throw new Error("Could not start the LAN session.");
    generation++;
    if(hosting)room=new LanRoom(m=>{
        messages.push(m);
        if(handler)handler(id,m);
    });
    const join=lanMessage("join");
    join.text=callsign;
    sendLan(join);
}
export function sendLan(m:LanMessage):void {
    if(id<0)return;
    if(room)room.accept(id,m);
    else if(m.kind==="pose" || m.kind==="motion"){
        moved=moved.filter(p=>p.kind!==m.kind);
        moved.push(m);
    } else messages.push(m);
}
export function closeLan():void {
    if(id<0)return;
    id=-1;generation++;room=undefined;messages=[];moved=[];
    closeConnection();
}
async function closeConnection():Promise<void> {
    try {await request("leave","");} catch {}
}
let nextPoll=0;
export function updateLan(dt:number):void {
    if(id<0)return;
    if(room)room.update(dt);
    nextPoll-=dt;
    if(sending || nextPoll>0)return;
    nextPoll=1/30;
    exchange();
}
async function exchange():Promise<void> {
    const current=generation;
    sending=true;
    const pending=[...messages,...moved];
    messages=[];moved=[];
    try {
        const result=await request("exchange",pending.length?JSON.stringify(pending):"");
        if(current!==generation)return;
        for(const packet of JSON.parse<Packet[]>(result)){
            if(!packet.body) {
                if(room)room.remove(packet.id);
                else {fail("The host closed the room.");return;}
                continue;
            }
            try {
                for(const message of JSON.parse<LanMessage[]>(packet.body)){
                    if(room)room.accept(packet.id,message);
                    else if(handler)handler(id,message);
                }
            } catch {
                // Discard a malformed packet without dropping the rest of the room.
            }
        }
    } catch {
        if(current===generation)fail("The LAN connection was lost.");
    } finally {sending=false;}
}
function fail(message:string):void {
    closeLan();
    if(disconnected)disconnected(message);
}
