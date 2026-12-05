"""Synthesize the two locally bundled Gatling cues for the Clay mixer."""
from array import array
from math import exp, pi, sin, tanh
from pathlib import Path
from random import Random
import sys
import wave

folder = Path(__file__).resolve().parents[1] / "assets/sound"
folder.mkdir(parents=True, exist_ok=True)
rate = 22050

for name, duration in (("gatling", .118), ("gun-vent", .58)):
    rng = Random(618)
    low = mid = phase = 0.
    samples = array("h")
    for i in range(round(duration * rate)):
        t = i / rate
        noise = rng.uniform(-1, 1)
        low += .093 * (noise - low)
        mid += .36 * (noise - mid)
        if name == "gatling":
            phase += 2*pi*(78 + 120*exp(-64*t))/rate
            thud = .58*sin(phase)*exp(-39*t)
            snap = (1.25*mid + .50*(noise-mid))*exp(-73*t)
            ratchet = max(0., t-.028)
            click = .13*sin(2*pi*1150*ratchet)*exp(-175*ratchet)
            value = (thud + snap + click) * (1-exp(-2100*t))
        else:
            hiss = (mid - low) * 1.3 * (1-exp(-45*t))*exp(-6*t)
            phase += 2*pi*(145 + 430*exp(-8*t))/rate
            value = hiss + .25*sin(phase)*(1-exp(-195*t))*exp(-8*t)
        fade = min(1., (duration-t)*160)
        samples.append(round(tanh(value)*fade*31000))
    if sys.byteorder == 'big':
        samples.byteswap()
    with wave.open(str(folder/(name+".wav")), "wb") as out:
        out.setparams((1, 2, rate, 0, "NONE", "not compressed"))
        out.writeframes(samples.tobytes())
