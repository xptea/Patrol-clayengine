uniform float airburst;
uniform float age;
uniform float water;
uniform float surfaceGap;
uniform float wreck;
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

float sampleNoise(float k) {
    vec3 p=fract((vec3(k,k+.71,k+1.29)+noiseKey)*vec3(.1031,.11369,.13787));
    p+=dot(p,p.yzx+34.73);
    return fract((p.x+p.y)*p.z);
}
void main(){
    float id=position.z;
    float r=sampleNoise(id*3.+1.), s=sampleNoise(id*3.+2.), h=sampleNoise(id*3.+3.);
    float t=age/shape.z, profile=shape.w;
    float grazing=1.-shape.y;
    vec3 across=normalize(cross(surfaceNormal,along));
    float ang=id*2.39996+noiseKey.z+(r-.5)*1.32;
    vec3 radial=along*cos(ang)+across*sin(ang);
    vec3 up=vec3(0.,1.,0.);
    vec3 drift=along*(.6+sampleNoise(101.)*1.1)+across*((sampleNoise(103.)-.5)*3.0);
    vec3 offset=vec3(0.),stem=vec3(0.);
    vec2 size=vec2(0.);
    float rotation=0.;
    kind=0.;phase=t;variation=r;rank=h;q=position.xy;
    bool wet=water>.5 && surfaceGap<1.2;
    bool splash=wet && (wreck<.5 || id>12.);

    if(id>=29. && id<37. && splash){
        // Fine spray hangs just above the footprint after the large jets break.
        float u=max(0.,t-.09*s);
        float fan=1.-exp(-u*2.15);
        offset=radial*(7.+16.*h)*fan+along*(grazing*4.8*fan)+up*(.8+u*(2.+3.*r));
        float radius=(3.+4.3*s+u*2.2)*fan*max(0.,1.-u/(2.5+.8*h));
        size=vec2(radius*1.18,radius*.66);
        phase=u;kind=7.;rotation=(s-.5)*.31;
    }else if(id<37. && splash){
        // Cluster the tall jets into one, two or three separate sources. The
        // shorter crown fingers radiate around their bases and peel outwards.
        float ttl=t-(id<15.?s*.12:s*.23);
        float u=max(0.,ttl);
        float families=profile+1.;
        float family=mod(id,families);
        float groupAngle=noiseKey.x*.15+family*6.28318/families;
        vec3 group=along*cos(groupAngle)+across*sin(groupAngle);
        bool centre=id<15.;
        float high=centre?(55.+27.*r)*(1.06-.12*profile):23.+28.*s;
        float lateral=centre?(4.+8.*h+4.*profile):(18.+18.*r);
        vec3 dir=centre?normalize(group*(.5+.3*profile)+radial*.56):radial;
        vec3 tangent=dir*lateral+along*((centre?13.:6.)*grazing+5.*s);
        float fall=16.+5.*h;
        float tipY=high*u-fall*u*u;
        float rootTime=max(0.,u-(centre?.38+.22*r:.24+.13*r));
        float breakup=smoothstep(.64,1.68,u)*(centre?.63:.86);
        float rootY=max(0.,high*rootTime-fall*rootTime*rootTime)*breakup;
        vec3 base=group*(centre?profile*2.:0.)+tangent*rootTime*breakup+up*rootY;
        vec3 top=group*(centre?profile*2.:0.)+tangent*u+up*tipY;
        stem=(top-base)*.5;
        offset=(top+base)*.5;
        float swell=(1.-exp(-u*12.))*max(0.,1.-u/(centre?3.15:2.15))*(1.-.36*smoothstep(.55,1.6,u));
        size=vec2((centre?3.1+3.6*h:1.3+2.3*s)*swell);
        kind=4.;phase=u;
        if(ttl<0. || tipY<.3 || u>(centre?3.3:2.35))size=vec2(0.);
    }else if(id<27.){
        // Fire knots arrive in lobes along the arrival vector. Later the hot
        // heads lift into a separate drifting ash column.
        float groups=profile==2.?4.:profile==1.?3.:2.;
        float family=mod(id,groups);
        float delay=.11*s+family*(.055+.055*sampleNoise(112.));
        float u=max(0.,t-delay), spread=1.-exp(-u*7.);
        float a=noiseKey.y+.39*cos(family*2.3)+family*6.28318/groups;
        vec3 branch=along*cos(a)+across*sin(a);
        float length=(5.+10.*h)*(profile==0.?.67:1.15);
        vec3 fan=branch*length+radial*(2.8+6.*s)+along*(6.+10.*r)*grazing;
        offset=fan*spread+surfaceNormal*(4.+u*(8.+13.*r));
        offset+=up*u*u*(.8+1.5*s)+drift*max(0.,u-.5)*min(u,4.);
        float radius=(5.+7.*r+u*(1.5+1.7*s))*spread*max(0.,1.-u/(6.2+2.*h));
        size=vec2(radius*(.81+.36*h),radius*(.92+.31*s));
        phase=u;rotation=(s-.5)*1.5+u*(r-.5)*.45;
        if(t<delay)size=vec2(0.);
    }else if(id<37. || (id<49. && !wet)){
        // Sideways dust lifts off the actual slope and trails downslope.
        float u=max(0.,t-s*.19);
        float wave=1.-exp(-u*(1.7+.62*r));
        vec3 down=up-surfaceNormal*surfaceNormal.y;
        offset=radial*(13.+24.*s)*wave+along*(6.+9.*r)*grazing*wave-down*u*(2.+3.*h);
        offset+=surfaceNormal*(2.+u*(2.+3.*r))+up*u*u*.9;
        offset.y-=surfaceGap/shape.x;
        float radius=(2.6+5.*s+u*(4.+2.*r))*(1.-exp(-u*5.2))*max(0.,1.-u/(3.3+2.5*h));
        if(water>.5 || airburst>.5)radius=0.;
        size=vec2(radius*1.35,radius*.68);
        rotation=(r-.5)*.65;kind=1.;phase=u;
    }else if(id<71.){
        // Ballistic ejecta and airborne droplets share a velocity-aligned card.
        float u=max(0.,t-(.015+s*.26));
        vec3 n=wet?up:surfaceNormal;
        float speed=(wet?20.:13.)+(wet?32.:26.)*r;
        vec3 velocity=radial*speed+along*(grazing*(8.+18.*h))+n*((wet?31.:23.)+42.*s);
        vec3 pull=up*(wet?18.:21.);
        offset=velocity*u-pull*u*u;
        float stretch=wet?.043:.026;
        stem=(velocity-2.*pull*u)*stretch;
        size=vec2((wet?.85:1.15)+(wet?1.7:1.9)*h);
        if(dot(offset,n)<-surfaceGap*n.y/shape.x||t<.015+s*.26||u>3.8)size=vec2(0.);
        kind=wet?5.:r<.38+rock*.35?2.:3.;
        if(kind<2.5){stem=vec3(0.);rotation=ang+u*(4.+7.*h);size.y*=.64+.5*s;}
        phase=u;
    }else{
        // Short, bright near-contact flash.
        kind=6.;offset=surfaceNormal*1.5;
        size=vec2(21.*max(0.,1.-t/.14)*(1.+.2*s));rotation=ang;
    }
    vec4 mv=viewMatrix*(modelMatrix*vec4(0.,0.,0.,1.)+vec4(offset*shape.x,0.));
    vec2 screenStem=(mat3(viewMatrix)*stem).xy*shape.x;
    float shaft=length(screenStem);
    vec2 dir=shaft>.01?screenStem/max(shaft,.0001):vec2(sin(rotation),cos(rotation));
    vec2 lateral=vec2(dir.y,-dir.x);
    float width=size.x*shape.x;
    float height=(size.y>0.?shaft:0.)+size.y*shape.x;
    mv.xy+=lateral*q.x*width+dir*q.y*height;
    gl_Position=projectionMatrix*mv;
}
