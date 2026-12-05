import { ColorSequence, NumberRange, NumberSequence, ParticleEmitter, scene } from "clay";
import { Color, Object3D, Vector3 } from "three";
import { brush, exhaustPuff } from "./particle-brush";
import { damage } from "./aircraft-damage";

class DamagedPanel {
    readonly point=new Vector3();
    readonly smoke=new ParticleEmitter();
    readonly flame=new ParticleEmitter();
    smokeTime=0;
    fireTime=0;
    constructor(name:string) {
        this.smoke.name=name+" damage smoke"; this.flame.name=name+" damage flame";
        this.smoke.texture=exhaustPuff; this.smoke.size=new NumberSequence(1.3,7);
        this.smoke.color=new ColorSequence(new Color(0x5c5660),new Color(0x8e8993));
        this.smoke.transparency=new NumberSequence(.32,1); this.smoke.lifetime=new NumberRange(.45,1.35);
        this.smoke.speed=new NumberRange(.8,3);
        this.flame.texture=brush; this.flame.size=new NumberSequence(1.7,.35);
        this.flame.color=new ColorSequence(new Color(0xffe090),new Color(0xf14a21));
        this.flame.transparency=new NumberSequence(.05,.92); this.flame.lifetime=new NumberRange(.08,.22);
        this.flame.speed=new NumberRange(1,5);
        this.smoke.enabled=false; this.flame.enabled=false;
        scene.add(this.smoke); scene.add(this.flame);
    }
}
const panels=[new DamagedPanel("Port wing"),new DamagedPanel("Starboard wing"),
    new DamagedPanel("Tail"),new DamagedPanel("Fuselage")];
const source=new Vector3();

export function markPanelHit(part:number, point:Vector3, hits:number, serial:number):void {
    const panel=panels[part];
    hits=Math.min(12,hits);
    const variation=((serial*53+part*41+hits*17)%97)/97;
    const nearEngine=part===3 && point.z>1;
    panel.point.copy(point);
    panel.smokeTime=Math.max(panel.smokeTime,(part===2?.4:1.1)+variation+hits*.65);
    panel.smoke.rate=9+hits*5+variation*7;
    const ignition=nearEngine || (part===3 && hits>=2) || (part<2 && hits>=2 && variation>.36);
    if(ignition){
        panel.fireTime=Math.max(panel.fireTime,1.2+variation*1.8+hits*.32);
        panel.flame.rate=38+hits*8;
    }
}

export function paintPanelDamage(aircraft:Object3D,dt:number):void {
    for(let i=0;i<panels.length;i++){
        const panel=panels[i];
        panel.fireTime=Math.max(0,panel.fireTime-dt); panel.smokeTime=Math.max(0,panel.smokeTime-dt);
        panel.flame.enabled=panel.fireTime>0; panel.smoke.enabled=panel.smokeTime>0 || panel.flame.enabled;
        if(panel.smoke.enabled){
            source.copy(panel.point);
            if (i < 2 && (damage.wingsLost & (1 << i)) !== 0) source.set(i === 0 ? -1.45 : 1.45, 0, 1.8);
            aircraft.localToWorld(source);
            panel.flame.position.copy(source); panel.smoke.position.copy(source);
        }
    }
}

export function clearPanelDamage():void {
    for(const p of panels){
        p.smokeTime=0;p.fireTime=0;p.smoke.enabled=false;p.flame.enabled=false;
        p.smoke.clear();p.flame.clear();
    }
}
