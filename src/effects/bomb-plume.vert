uniform float age;
uniform float water;
uniform float surfaceGap;
uniform float rock;
uniform vec3 surfaceNormal;
uniform vec3 along;
uniform vec3 noiseKey;
uniform vec4 shape;
varying vec2 q;
varying float kind;
varying float phase;
varying float variation;
varying float rank;

float sampleNoise(float i) {
    vec3 k=fract((vec3(i,i+.59,i+.87)+noiseKey)*vec3(.1031,.11369,.13787));
    k+=dot(k,k.yzx+34.73);
    return fract((k.x+k.y)*k.z);
}

void main() {
    float id=position.z;
    float r=sampleNoise(id*3.+1.), s=sampleNoise(id*3.+2.), h=sampleNoise(id*3.+3.);
    float t=age/shape.z, family=shape.w;
    vec3 up=vec3(0,1,0);
    vec3 side=normalize(cross(surfaceNormal,along));
    float angle=id*2.39996+noiseKey.x+(h-.5)*.57;
    vec3 spoke=along*cos(angle)+side*sin(angle);
    float slant=1.-shape.y;
    vec3 glide=along*(.7+slant)*2.4+side*(sampleNoise(402.)-.5)*4.4;
    vec3 offset=vec3(0.),stem=vec3(0.);
    vec2 size=vec2(0.);
    float rotation=angle, born=.07*s;
    kind=0.; phase=t; variation=r; rank=h; q=position.xy;
    bool wet=water>.5 && surfaceGap<1.5;

    if(id>102.5) {
        kind=6.; offset=surfaceNormal*2.8; rotation=angle;
        size=vec2((wet?36.:53.)*max(0.,1.-t/.155));
    } else if(wet && id<24.) {
        // A stepped fountain first heaves as a single column, then tears into
        // separate overlapping sheets with drifting, ragged upper ends.
        born=.06+.21*s;
        float u=max(0.,t-born);
        float height=108.+42.*r+9.*family;
        float tip=max(0.,height*u-(22.+5.*h)*u*u);
        vec3 spread=spoke*(5.+12.*h)+along*(11.*slant);
        float drag=1.-exp(-1.8*u);
        vec3 top=spread*u+up*tip;
        float breakup=smoothstep(.68,1.8,u), behind=max(0.,u-.43-.19*r);
        vec3 bottom=spoke*(3.+4.*s)*drag + breakup*(spread*behind+up*max(0.,height*behind-24.*behind*behind));
        offset=(top+bottom)*.5; stem=(top-bottom)*.5;
        float wide=(5.2+4.8*s)*(1.-exp(-9.*u))*max(0.,1.-u/4.7);
        size=vec2(wide);kind=4.;phase=u*.69;
        if(u<=0. || tip<.4 || u>4.6)size=vec2(0.);
    } else if(wet && id<52.) {
        // A lower, wider crown tips outward around the central column.
        born=.035+.13*s;
        float u=max(0.,t-born);
        float tip=(43.+32.*h)*u-(18.+5.*r)*u*u;
        float outrun=(24.+33.*r)*u;
        float tailTime=max(0.,u-.29-.14*s);
        float peel=smoothstep(.42,1.29,u);
        vec3 top=spoke*(8.*(1.-exp(-7.*u))+outrun)+along*(7.*slant*u)+up*tip;
        vec3 bottom=spoke*(6.+tailTime*(18.+28.*r)*peel)+up*max(0.,tailTime*(42.+31.*h)-19.*tailTime*tailTime)*peel;
        offset=(top+bottom)*.5;stem=(top-bottom)*.5;
        float width=(2.3+4.4*s)*(1.-exp(-10.*u))*max(0.,1.-u/3.1);
        size=vec2(width);kind=4.;phase=u*.84;
        if(u<=0. || tip<.1)size=vec2(0.);
    } else if(wet && id<72.) {
        float u=max(0.,t-.07-.42*s);
        float wave=1.-exp(-1.18*u);
        offset=spoke*(38.+53.*r)*wave+along*(10.*slant*wave)+up*(2.+u*(2.3+3.1*h));
        float width=(6.+7.*s+2.8*u)*wave*max(0.,1.-u/5.4);
        size=vec2(width*1.35,width*.63);kind=7.;phase=u*.69;
    } else if(!wet && id<34.) {
        // An incandescent dome unfurls in lobes above the contact. The lobes
        // cool, rise and drift separately from the low curtain of slope dust.
        float ring=id<12.?0.:1.;
        born=.018+r*.15+ring*.07;
        float u=max(0.,t-born);
        float open=1.-exp(-5.4*u);
        float phi=noiseKey.y+mod(id,4.+family)*6.28318/(4.+family);
        vec3 lobe=along*cos(phi)+side*sin(phi);
        vec3 radius=(lobe*(6.+12.*s)+spoke*(5.+8.*r))*mix(.45,1.38,ring);
        float rise=5.+10.*(1.-ring)+u*(9.+11.*s);
        offset=radius*open+along*(5.+10.*r)*slant*open+surfaceNormal*rise;
        offset+=up*max(0.,u-.40)*(6.+5.*h)+glide*max(0.,u-.6)*min(u,3.7);
        float grow=(10.+12.*h+u*(1.9+1.6*s))*open*max(0.,1.-u/(8.2+2.*r));
        size=vec2(grow*(.95+.24*s),grow*(.90+.33*r));
        phase=u*.73;rotation=(s-.5)*1.4+(h-.5)*u*.30;
        if(u<=0.)size=vec2(0.);
    } else if(!wet && id<62.) {
        // The dust front follows the tangent plane. It tumbles downhill after
        // contact, while the hotter middle column rises vertically.
        born=.08+.30*s;float u=max(0.,t-born),wave=1.-exp(-1.80*u);
        vec3 downhill=surfaceNormal*surfaceNormal.y-up;
        offset=spoke*(42.+42.*r)*wave+along*(6.+14.*slant)*wave;
        offset+=surfaceNormal*(4.+u*(3.1+4.*h))+downhill*min(4.,u)*5.8+up*u*u*.48;
        offset.y-=surfaceGap/shape.x;
        float cloud=(6.6+8.*r+u*(3.+2.*s))*(1.-exp(-4.5*u))*max(0.,1.-u/(5.8+1.9*h));
        size=vec2(cloud*1.37,cloud*(.62+.30*r));
        phase=u*.66;kind=1.;rotation=(s-.5)*.58;
        if(water>.5)size=vec2(0.);
    } else if(!wet && id<74.) {
        float u=max(0.,t-.15-.22*s);
        vec3 lane=spoke*(29.+19.*h)+surfaceNormal*(38.+36.*s);
        vec3 tip=lane*u-up*(19.*u*u);
        float trailing=max(0.,u-.24-.14*r);
        vec3 root=lane*trailing-up*(19.*trailing*trailing);
        offset=(root+tip)*.5;stem=(tip-root)*.5;
        float w=(3.5+5.1*r)*(1.-exp(-6.*u))*max(0.,1.-u/2.9);
        size=vec2(w);kind=1.;phase=u*.75;rotation=angle;
        if(dot(tip,surfaceNormal)<.4)size=vec2(0.);
    } else {
        // Light, independent droplets, stones and embers emphasize scale.
        born=.04+.51*s;float u=max(0.,t-born);
        vec3 riseAxis=wet?up:surfaceNormal;
        vec3 velocity=spoke*(24.+47.*r)+riseAxis*((wet?55.:39.)+50.*s)+along*(9.+14.*slant);
        vec3 grav=up*(wet?23.:24.);
        offset=velocity*u-grav*u*u;
        stem=(velocity-2.*grav*u)*(wet?.043:.033);
        float width=(wet?1.6:1.5)+(wet?2.4:2.1)*h;
        kind=wet?5.:(r<.38+rock*.41?2.:3.);size=vec2(width);phase=u;
        if(kind<2.5){stem=vec3(0.);rotation=angle+u*(5.+6.*r);}
        if(u<=0. || dot(offset,riseAxis)<-surfaceGap*riseAxis.y/shape.x || u>4.6)size=vec2(0.);
    }
    vec4 mv=viewMatrix*(modelMatrix*vec4(0.,0.,0.,1.)+vec4(offset*shape.x,0.));
    vec2 shaft=(mat3(viewMatrix)*stem).xy*shape.x;
    float lengthOnScreen=length(shaft);
    vec2 dir=lengthOnScreen>.01?shaft/max(lengthOnScreen,.0001):vec2(sin(rotation),cos(rotation));
    vec2 across=vec2(dir.y,-dir.x);
    mv.xy+=across*q.x*size.x*shape.x+dir*q.y*((size.y>0.?lengthOnScreen:0.)+size.y*shape.x);
    gl_Position=projectionMatrix*mv;
}
