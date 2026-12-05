"""Make deterministic, loopable mono engine beds for Patrol's four aircraft."""
import array
import math
import random
import sys
import wave
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "assets" / "sound"
RATE = 22050
PERIOD = 3
TAU = math.tau

# Fundamental exhaust note, compressor tone, second spool detune and turbulence brightness.
ENGINES = [
    ("phantom", 53, 627, 3, .14),
    ("crusader", 69, 405, 0, .20),
    ("manta", 38, 248, 2, .075),
    ("interceptor", 77, 804, 4, .17),
]


def save_loop(name, samples):
    # The extra tail overlaps the start, keeping both waveform and slope continuous.
    length = PERIOD * RATE
    overlap = len(samples) - length
    for i in range(overlap):
        weight = .5 - .5 * math.cos(math.pi * i / overlap)
        samples[i] = samples[length+i] * (1-weight) + samples[i] * weight
    pcm = array.array("h", (round(30000*math.tanh(s)) for s in samples[:length]))
    if sys.byteorder == "big":
        pcm.byteswap()
    with wave.open(str(ROOT / (name+".wav")), "wb") as out:
        out.setparams((1, 2, RATE, 0, "NONE", "not compressed"))
        out.writeframes(pcm.tobytes())


for idx, (name, rumble, whistle, detune, cutoff) in enumerate(ENGINES):
    rng = random.Random(609 + idx)
    air, bass = 0., 0.
    turbine, burner, wind = [], [], []
    for i in range(RATE*PERIOD + RATE//8):
        t = i/RATE
        noise = rng.uniform(-1, 1)
        air += cutoff*(noise-air)
        bass += .031*(noise-bass)
        spool = math.sin(TAU*whistle*t + .37*math.sin(TAU*rumble*t))
        rumbling = .18*math.sin(TAU*rumble*t) + .07*math.sin(2*TAU*rumble*t)
        if detune:
            rumbling += .11*math.sin(TAU*(rumble+detune)*t)
            spool += .46*math.sin(TAU*(whistle+detune*2)*t)
        turbine.append(rumbling + .08*spool + .76*bass + .35*air)
        burner.append(1.83*bass + .90*air + .095*math.sin(TAU*(rumble-13)*t)
                      * (1+.22*math.sin(TAU*7*t)) + .04*spool)
        if idx == 0:
            wind.append(.82*air+.17*noise+.36*bass)
    save_loop(name+"-engine", turbine)
    save_loop(name+"-burner", burner)
    if wind:
        save_loop("airbrake-wind", wind)
