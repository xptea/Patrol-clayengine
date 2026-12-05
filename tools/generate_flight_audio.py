"""Synthesize engine, afterburner, release and impact sounds as mono PCM."""
from pathlib import Path
import array, math, random, sys, wave

folder = Path(__file__).resolve().parents[1] / "assets/sound"
folder.mkdir(parents=True, exist_ok=True)

sr=22050
def synth(name, secs, kind):
    rng=random.Random(301+kind)
    samples=array.array('h')
    lp=0.; slow=0.; phase=0.
    for i in range(int(sr*secs)):
        t=i/sr; u=t/secs; r=rng.uniform(-1,1)
        lp+=.16*(r-lp);slow+=.025*(r-slow)
        if kind==0:
            a=.21*math.sin(2*math.pi*48*t)+.08*math.sin(2*math.pi*96*t)+.085*math.sin(2*math.pi*480*t)+.46*slow+.22*lp
        elif kind==1:
            a=slow*1.6+lp*.88+.055*math.sin(2*math.pi*71*t)
        elif kind==2:
            env=(1-math.exp(-t*160))*math.exp(-t*5.6)
            phase+=2*math.pi*(650*math.exp(-t*8)+80)/sr
            a=env*(lp*1.3+.32*r+.19*math.sin(phase))
        elif kind==3:
            env=(1-math.exp(-t*230))*math.exp(-t*3.8)
            phase+=2*math.pi*(39+85*math.exp(-t*12))/sr
            a=env*(.68*math.sin(phase)+1.28*lp+.32*r*math.exp(-t*18))
        elif kind==4:
            phase+=2*math.pi*(140+64*math.exp(-t*32))/sr
            a=(.62*r*math.exp(-t*18)+.52*math.sin(phase)*math.exp(-t*40))*min(1,t/.003)
        elif kind==5:
            harmonics=sum(math.sin(2*math.pi*165*n*t)/n for n in (1,3,5))
            a=.50*harmonics*min(1,t/.003,(secs-t)/.020)
        elif kind==6:
            ring=.30*math.sin(2*math.pi*1040*t)+.22*math.sin(2*math.pi*1825*t)
            a=(ring*math.exp(-t*27)+r*.63*math.exp(-t*90))*min(1,t/.0015)
        elif kind==7:
            a=(1.5*lp+.13*r)*math.exp(-t*37)*min(1,t/.002)
        else:
            phase+=2*math.pi*(420+480*math.exp(-t*42))/sr
            a=(.3*math.sin(phase)+1.1*lp)*math.exp(-t*32)*min(1,t/.002)
        samples.append(round(max(-1,min(1,a)) * 28700))
    if sys.byteorder == 'big':
        samples.byteswap()
    with wave.open(str(folder/(name+'.wav')),'wb') as out:
        out.setparams((1,2,sr,0,'NONE','not compressed'));out.writeframes(samples.tobytes())
for params in [('turbine',2,0),('burner',2,1),('release',.86,2),('impact',1.65,3),('flare-pop',.24,4),('area-buzz',.32,5),('airframe-hit',.19,6),('surface-hit',.14,7),('water-hit',.16,8)]: synth(*params)
