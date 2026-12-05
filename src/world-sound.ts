import { assets, audio, scene } from "clay";
import type { AudioBuffer } from "clay";
import { AudioListener, PositionalAudio } from "three";

export const listener = new AudioListener();
export const clips = {
    blast: assets.audio("assets/sound/impact.wav"),
    bomb: assets.audio("assets/sound/bomb-impact.wav"),
    splash: assets.audio("assets/sound/bomb-splash.wav"),
    metal: assets.audio("assets/sound/airframe-hit.wav"),
    surface: assets.audio("assets/sound/surface-hit.wav"),
    water: assets.audio("assets/sound/water-hit.wav"),
    launch: assets.audio("assets/sound/release.wav"),
    flare: assets.audio("assets/sound/flare-pop.wav"),
    cannon: assets.audio("assets/sound/gatling.wav"),
    rack: assets.audio("assets/sound/rack-drop.wav"),
    vent: assets.audio("assets/sound/gun-vent.wav")
};
const voices: PositionalAudio[] = [];
for (let i = 0; i < 9; i++) {
    const voice = new PositionalAudio(listener);
    voice.name = "World sound " + i;
    voice.setDistanceModel("inverse").setRolloffFactor(.7);
    voices.push(voice);
    scene.add(voice);
}
let nextVoice = 0;

export function playWorldSound(clip: AudioBuffer, x: number, y: number, z: number, volume: number, reference: number): void {
    if (audio.muted) return;
    for (let i = 0; i < voices.length && voices[nextVoice].isPlaying; i++)
        nextVoice = (nextVoice + 1) % voices.length;
    const voice = voices[nextVoice];
    nextVoice = (nextVoice + 1) % voices.length;
    if (voice.isPlaying) voice.stop();
    voice.position.set(x, y, z);
    voice.setRefDistance(reference);
    voice.setBuffer(clip).setVolume(volume).play();
}

export function stopWorldSounds(): void {
    for (const voice of voices) if (voice.isPlaying) voice.stop();
}
