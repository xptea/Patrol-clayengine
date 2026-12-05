import "../main";
import { centerAim } from "../src/pilot";
import type { Page } from "clay/render";
import { audio, scene } from "clay";
import { PositionalAudio } from "three";
import { flight, crash } from "../src/flight";
import { bomb } from "../src/bomb";
import { soundOn } from "../src/sound";

function isMuted():boolean { return audio.muted; }
function soundEnabled():boolean { return soundOn; }

function checkAtBomb(voice:PositionalAudio):number {
    const error=Math.hypot(voice.position.x-bomb.x,voice.position.y-bomb.y,voice.position.z-bomb.z);
    const rate=voice.getPlaybackRate();
    if(!bomb.airborne || !voice.isPlaying || !voice.getLoop() || voice.getVolume()<.03 ||
        error>.05 || rate<.40 || rate>3.35 || isMuted())
        throw new Error("Whistle failed to track airborne position, playback rate, volume or mute");
    console.log("whistle sample",bomb.y,bomb.vy,rate,voice.getVolume());
    return rate;
}
export default async function whistle(page:Page):Promise<void> {
    await page.waitForFunction(()=>flight.elapsed>.1);
    const voice=scene.getObjectByName("Falling bomb whistle");
    if(!(voice instanceof PositionalAudio))throw new Error("Whistle must be a positional source");
    if(!soundEnabled() || isMuted() || voice.isPlaying || voice.getVolume()!==0)throw new Error("Whistle starts enabled");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Escape");
    await page.locator("#sound").click();
    await page.keyboard.press("Escape");
    flight.x=610;flight.y=550;flight.z=253;flight.heading=0;flight.pitch=0;flight.bank=0;flight.speed=82;
    centerAim();
    await page.step(2);
    await page.keyboard.press("Digit2");
    await page.step(9);
    if(!bomb.airborne || voice.isPlaying || !isMuted())throw new Error("Muted release emitted a whistle");
    await page.keyboard.press("Escape");
    await page.locator("#sound").click();
    if(!soundEnabled() || !isMuted() || voice.isPlaying)throw new Error("Enabling while paused started the whistle");
    await page.keyboard.press("Escape");
    await page.step(10);
    const initial=checkAtBomb(voice);
    if(initial<2.2)throw new Error("The fall did not start in the high register");
    await page.step(33);
    const early=checkAtBomb(voice);
    if(initial-early<.12)throw new Error("Audible pitch did not fall during the first second");

    await page.keyboard.press("Escape");
    const altitude=bomb.y,stopped=voice.getPlaybackRate();
    await page.step(36);
    if(bomb.y!==altitude || voice.isPlaying || voice.getVolume()!==0 ||
        !isMuted() || voice.getPlaybackRate()!==stopped)throw new Error("Pause advanced the whistle or left a live voice");
    await page.keyboard.press("Escape");
    await page.step(4);
    const resumed=checkAtBomb(voice);
    if(resumed>early+.006 || resumed<early*.92)throw new Error("Resume restarted the whistle at launch pitch");

    await page.keyboard.press("Escape");
    await page.locator("#sound").click();
    await page.keyboard.press("Escape");
    await page.step(16);
    if(soundEnabled() || !isMuted() || voice.isPlaying || voice.getVolume()!==0 || !bomb.airborne)
        throw new Error("Mute failed to stop the live fall");
    await page.keyboard.press("Escape");
    await page.locator("#sound").click();
    await page.keyboard.press("Escape");
    await page.step(4);
    let rate=checkAtBomb(voice),oldRate=rate;
    if(rate>=resumed)throw new Error("Re-enabling failed to pick up the current fall speed");
    const hits=bomb.hits;
    let samples=0;
    while(bomb.airborne) {
        await page.step(1);
        if(!bomb.airborne)break;
        rate=voice.getPlaybackRate();
        if(rate>oldRate+.0001 || !voice.isPlaying) throw new Error("Descending pitch had an upward discontinuity");
        oldRate=rate;
        samples++;
    }
    if(bomb.hits!==hits+1 || crash.active || samples<60 || oldRate>initial*.59)
        throw new Error("Whistle failed to span the complete physical fall");
    let tail=0;
    while(voice.isPlaying && tail<16){await page.step(1);tail++;}
    if(voice.isPlaying || voice.getVolume()!==0 || tail>9)
        throw new Error("Impact left the whistle looping");
    await page.step(24);
    if(voice.isPlaying)throw new Error("An empty bomb rack restarted the whistle");
    console.log("WHISTLE QA PASS",initial*620,oldRate*620,tail,samples,bomb.water);
}
