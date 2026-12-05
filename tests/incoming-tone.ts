import type { Page } from "clay/render";
import { audio } from "clay";
import { missileThreat } from "../src/aircraft";
import { mixSound } from "../src/sound";

async function countChirps(page:Page, distance:number):Promise<number>{
    missileThreat.distance=distance;
    let chirps=0;
    let previous=audio.info.activeVoices;
    for(let frame=0;frame<75;frame++){
        mixSound(0,82,false);
        await page.step(1);
        const current=audio.info.activeVoices;
        if(current>previous)chirps++;
        previous=current;
    }
    return chirps;
}

export default async function run(page:Page):Promise<void>{
    await page.step(10);
    missileThreat.incoming=true;
    const far=await countChirps(page,800);
    const middle=await countChirps(page,350);
    const close=await countChirps(page,40);
    missileThreat.incoming=false;
    const clear=await countChirps(page,Infinity);
    console.log("Warning chirps over 1.25 seconds (far, middle, close, clear)",far,middle,close,clear);
    if(far<2 || middle<=far || close<2*middle || clear!==0)
        throw new Error("Incoming warning did not accelerate and clear");
}
