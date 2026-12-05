"""Create a periodic pipe tone with a quiet, band-limited breath component."""
from array import array
from math import cos, pi, sin
from pathlib import Path
from random import Random
import sys
import wave

rate = 24000
duration = .8
count = round(rate*duration)
rng = Random(1937)
# Every partial completes whole cycles across the buffer; no seam or tail.
air = [(rng.randrange(610, 2000),rng.uniform(0, 2*pi),rng.uniform(.001,.004)) for _ in range(46)]
pcm = array("h")
for i in range(count):
    p = 2*pi*i/count
    phase = 496*p + .13*sin(3*p) + .04*sin(5*p)
    breath = sum(amp*sin(harm*p+start) for harm,start,amp in air)
    pipe = sin(phase) + .10*sin(2*phase+.12) + .047*sin(3*phase+.4)
    amp = .72+.024*cos(2*p)+.014*sin(5*p)
    pcm.append(round(32767*(amp*pipe + breath)))
destination = Path(__file__).resolve().parents[1] / "assets/sound/fall-whistle.wav"
destination.parent.mkdir(parents=True, exist_ok=True)
if sys.byteorder == 'big':
    pcm.byteswap()
with wave.open(str(destination), "wb") as out:
    out.setparams((1, 2, rate, 0, "NONE", "not compressed"))
    out.writeframes(pcm.tobytes())
