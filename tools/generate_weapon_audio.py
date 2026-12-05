"""Generate Patrol's short arcade effects as mono PCM, mixed with Clay audio."""
from array import array
from math import exp, pi, sin, tanh
from pathlib import Path
from random import Random
import sys
import wave

outdir = Path(__file__).resolve().parents[1] / "assets/sound"
outdir.mkdir(parents=True, exist_ok=True)
rate = 22050

def render(name, duration):
    rng = Random(891)
    frames = array("h")
    fast = low = deep = 0.
    for i in range(round(duration*rate)):
        t = i/rate
        noise = rng.uniform(-1, 1)
        fast += .32*(noise-fast)
        low += .072*(noise-low)
        deep += .013*(noise-deep)
        if name == "gatling-loop":
            phase = (t*36)%1
            pulse = (1-exp(-100*phase))*exp(-5.7*phase)
            accent = (.76, .92, .73, .86, .97, .80, .90, .74)[int(t*36)%8]
            body = .64*sin(2*pi*(4*phase+.90*(1-exp(-8*phase))))
            value = accent*pulse*(body + 1.05*fast+.32*noise)
        elif name == "rack-drop":
            # Two quick, differently pitched clunks as the shackle opens.
            second = max(0.,t-.058)
            value = (fast*1.5+sin(2*pi*221*t)*.47)*exp(-60*t)
            value += (low + .68*sin(2*pi*123*second))*exp(-34*second)*(1-exp(-600*second))
        elif name == "bomb-splash":
            lift = (1-exp(-17*t))*exp(-3.6*t)
            rain = (1-exp(-5*t))*exp(-2.1*t)
            value = .66*sin(2*pi*(48*t+1.2*(1-exp(-19*t))))*exp(-6*t)
            value += 4.5*low*lift + (fast-low)*rain*(1.15+.26*sin(t*33))
        else:
            onset = (1-exp(-110*t))*exp(-3.6*t)
            tail = (1-exp(-13*t))*exp(-2.6*t)
            value = (.9*sin(2*pi*(43*t+.95*(1-exp(-22*t))))+low*2.4)*onset
            value += .88*(fast-low)*exp(-13*t)+deep*3.6*tail
        fade = min(1., t*1500, (duration-t)*80) if name != "gatling-loop" else 1.
        frames.append(round(tanh(value)*fade*27500))
    if sys.byteorder == 'big':
        frames.byteswap()
    with wave.open(str(outdir/(name+".wav")), "wb") as audio:
        audio.setparams((1,2,rate,0,"NONE","not compressed"))
        audio.writeframes(frames.tobytes())

for name, duration in [("gatling-loop",8/36),("rack-drop",.22),("bomb-splash",1.55),("bomb-impact",1.38)]:
    render(name, duration)
