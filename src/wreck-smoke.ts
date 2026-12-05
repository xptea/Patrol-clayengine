import { ColorSequence, NumberRange, NumberSequence, ParticleEmitter } from "clay";
import { Color } from "three";
import { brush } from "./particle-brush";

export function makeWreckSmoke():ParticleEmitter {
    const wreckSmoke = new ParticleEmitter();
    wreckSmoke.texture = brush;
    wreckSmoke.enabled = false;
    wreckSmoke.rate = 108;
    wreckSmoke.size = new NumberSequence(4, 18);
    wreckSmoke.color = new ColorSequence(new Color(0x45363c),new Color(0x766974));
    wreckSmoke.transparency = new NumberSequence(.06,1);
    wreckSmoke.lifetime = new NumberRange(2.1,3.2);
    wreckSmoke.speed = new NumberRange(2,6);
    return wreckSmoke;
}
