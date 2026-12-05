uniform float age;
uniform float heavy;
uniform vec3 noiseKey;
uniform vec4 shape;
varying vec2 v;
varying float elevation;
float hashCell(vec2 p){
    vec3 k=fract(vec3(p.x,p.y,p.x+p.y)*vec3(.1031,.1193,.0973)+fract(noiseKey*.715));
    k+=dot(k,k.yzx+21.19);
    return fract((k.x+k.y)*k.z);
}
float valueNoise(vec2 p){
    vec2 cell=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(hashCell(cell),hashCell(cell+vec2(1.,0.)),f.x),
               mix(hashCell(cell+vec2(0.,1.)),hashCell(cell+vec2(1.)),f.x),f.y);
}
float bayer(vec2 p){
    vec2 a=mod(floor(p),2.),b=mod(floor(p*.5),2.);
    return (4.*mod(2.*a.x+3.*a.y+2.*a.x*a.y,4.)+mod(2.*b.x+3.*b.y+2.*b.x*b.y,4.)+.5)/16.;
}
void main(){
    if(elevation>.02)discard;
    float t=age/shape.z;
    float grazing=1.-shape.y, family=shape.w;
    vec2 p=v;
    float grain=hashCell(floor(v*43.));
    float pattern=valueNoise(v*7.61+noiseKey.x);
    float smaller=valueNoise(v*20.4-noiseKey.z);
    float order=bayer(gl_FragCoord.xy);
    vec3 color;
    if(heavy>.5){
        // A broad submerged boil drives the first foam shelf. Delayed ripples
        // spread underneath each returning spray fan as the central foam clears.
        p.x-=grazing*.085*(1.-exp(-1.8*t));
        float d=length(p), theta=atan(p.y,p.x);
        float scallop=.014*sin(theta*(8.+family)+noiseKey.x)+.010*sin(theta*17.+noiseKey.y);
        float ring=.055+.84*(1.-exp(-.72*t));
        float lip=d-ring-scallop;
        float width=.017+.037*exp(-.66*t);
        float lace=pattern*.58+smaller*.34+grain*.08;
        bool edge=abs(lip)<width*(.7+.8*pattern);
        bool shelf=lip<0. && lip>-.20 && lace>0.30+abs(lip)*1.8+t*.031;
        float arrival=max(0.,t-.55);
        float rebound=.045+(1.-exp(-1.01*arrival))*.59;
        bool second=t>.55 && abs(d-rebound-scallop*.53)<(.012+.009*exp(-arrival)) && lace>.24+t*.021;
        float wash=.12+.12*pattern+.45*(1.-exp(-2.9*max(0.,t-.22)));
        float cell=abs(fract((d+scallop+.045*pattern)*7.5-.51*t)-.5);
        bool churn=t<4.8 && d<wash && d>.04+.04*arrival && cell<.16+.19*smaller && lace>.29+.053*t;
        if(!(edge||shelf||second||churn))discard;
        if(order<max(0.,t-2.1)*.135+.19*(1.-pattern)*step(2.5,t))discard;
        if(edge && lip>=-.008) color=vec3(.92,.97,.86);
        else if(second || lace>.60) color=vec3(.73,.90,.87);
        else color=vec3(.44,.72,.79);
    }else{
        // The first ring is the displaced water. The others start where the
        // offset jets fall back, staggered independently for every launch.
        p.x-=grazing*.115*(1.-exp(-t*2.7));
        float theta=atan(p.y,p.x);
        float d=length(p);
        float scallop=.009*sin(theta*7.+noiseKey.x)+.006*sin(theta*13.+noiseKey.z);
        float radius=.055+.79*(1.-exp(-t*(.92+.17*family)));
        float dist=d-radius-scallop;
        float edge=.009+.026*exp(-t*.85);
        bool rim=abs(dist)<edge;
        bool feather=dist<0. && dist>-.12 && pattern+smaller*.31+dist*2.3>1.04;
        float returnRim=0.;
        for(int i=0;i<3;i++){
            float j=float(i);
            float side=hashCell(vec2(j,3.1))-.5;
            float born=.33+j*.37+.27*hashCell(vec2(j,7.2));
            float u=max(0.,t-born);
            vec2 centre=vec2((.035+j*.065)*grazing,side*(.21+.065*family));
            float radius2=(.14+.28*hashCell(vec2(j,1.6)))*(1.-exp(-1.37*u));
            float range=length((p-centre)*vec2(1.,1.+.19*side));
            float ripple=abs(range-radius2-scallop*.46);
            if(t>born && u<2.9 && ripple<.010+.005*(2.9-u) && pattern+.2*grain>.20+.10*u) returnRim=1.;
        }
        float lacy=pattern+.32*smaller;
        bool froth=t<1.9 && d<radius && d>.065*(1.+pattern) && lacy>1.05+.12*t;
        if(!(rim||returnRim>.5||feather||froth))discard;
        if(order<max(0.,t-1.23)*.15+.36*(1.-smaller)*step(1.12,t))discard;
        if(rim && dist>0.)color=vec3(.83,.94,.88);
        else if(returnRim>.5 || froth)color=vec3(.70,.86,.84);
        else color=vec3(.54,.78,.80);
    }
    gl_FragColor=vec4(pow(color,vec3(2.2)),1.);
    #include <colorspace_fragment>
}
