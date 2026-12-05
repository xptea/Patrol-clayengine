uniform sampler2D atlas;
uniform sampler2D lightMap;
uniform sampler2D treeMap;
uniform sampler2D forestMap;
uniform sampler2D damageMask;
uniform vec2 damageOrigin;
uniform vec4 damageBounds;
uniform float elapsed;
uniform float biome;
uniform float sampleScale;
uniform vec3 plane;
uniform float planeHeading;
uniform float castAircraftShadow;
#ifdef SANDSTONE_ARCH
varying vec3 rockPosition;
#ifdef PAINTED_LANDMARK
varying vec3 beamColor;
#else
varying vec3 rockNormal;
#endif
#else
varying vec2 ndc;
#endif

const vec3 SUN = vec3(-0.349, 0.180, -0.920);
const float TILE = 6144.0;
const float CLOUD_BASE = 1000.0;
const float CLOUD_SPAN = 1.78;
const float CLOUD_RISE = 2.0;
const float FAR = 7300.0;
const float MAX_TERRAIN = 1100.0;
float B;
vec3 rayDx,rayDy;
float pixelAngle;

float hash(vec2 p) {
    vec3 a = fract(vec3(p.xyx) * vec3(0.1031, 0.11369, 0.13787));
    a += dot(a, a.yzx+19.19);
    return fract((a.x + a.y) * a.z);
}
float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f*f*(3.0-2.0*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1)),f.x),f.y);
}
#ifndef SANDSTONE_ARCH
uniform sampler2D groundMarkMap;
uniform float groundMarkCount;
uniform vec4 groundMarkBounds;

// Fraction of a terrain sample covered by a rectangle, including subpixel stripes.
float paintRect(vec2 p,vec2 halfSize,vec2 footprint) {
    vec2 lo=max(p-.5*footprint,-halfSize),hi=min(p+.5*footprint,halfSize);
    vec2 cover=max(hi-lo,0.)/footprint;
    return cover.x*cover.y;
}
vec3 airstrip(vec3 ground,vec3 p,vec3 rd) {
    if(biome!=1. && biome!=3.) return ground;
    bool fjord=biome==1.;
    vec2 center=fjord?vec2(1630.,782.):vec2(960.,1930.);
    vec2 halfSize=fjord?vec2(24.,320.):vec2(20.,268.);
    vec2 local=mod(p.xz-center+.5*TILE,TILE)-.5*TILE;
    if(any(greaterThan(abs(local),halfSize+40.)) || rd.y>=-.001) return ground;
    // Project onto the flat terrace to avoid amplifying ray-march error at grazing angles.
    float t=((fjord?7.:32.)-cameraPosition.y)/rd.y;
    vec2 uv=mod(cameraPosition.xz+t*rd.xz-center+.5*TILE,TILE)-.5*TILE;
    vec2 footprint=max(vec2(.01),abs(t*(rayDx.xz-rd.xz*rayDx.y/rd.y))+
        abs(t*(rayDy.xz-rd.xz*rayDy.y/rd.y)));
    float asphalt=paintRect(uv,halfSize,footprint);
    if(asphalt<=0.) return ground;
    float paint=0.;
    for(int i=0;i<9;i++) {
        float z=fjord?-229.+57.*float(i):54.*float(i-4);
        paint+=paintRect(uv-vec2(0.,z),fjord?vec2(.85,10.):vec2(1.25,9.5),footprint);
    }
    if(fjord) for(int i=0;i<6;i++)
        paint+=paintRect(vec2(uv.x+16.-6.4*float(i),abs(uv.y)-302.),vec2(1.4,11.),footprint);
    vec3 pavement=(fjord?vec3(84.,87.,98.):vec3(68.,68.,74.))/255.;
    return mix(ground,pavement,asphalt)+(vec3(242.,236.,220.)/255.-pavement)*min(paint,asphalt);
}
vec3 groundMarks(vec3 landColor,vec2 ground,float pixelSpan){
    if(any(lessThan(ground,groundMarkBounds.xy)) || any(greaterThan(ground,groundMarkBounds.zw)))return landColor;
    for(int i=0;i<int(groundMarkCount);i++){
        float row=(float(i)+.5)/float(textureSize(groundMarkMap,0).y);
        vec4 site=texture2D(groundMarkMap,vec2(.125,row));
        vec2 offset=ground-site.xy;
        vec4 limits=texture2D(groundMarkMap,vec2(.375,row));
        vec2 p=vec2(dot(offset,site.zw),dot(offset,limits.xy));
        if(any(greaterThan(abs(p),vec2(1.))))continue;
        float pixel=max(.001,pixelSpan*max(length(site.zw),length(limits.xy)));
        vec4 seed=texture2D(groundMarkMap,vec2(.625,row));
        vec2 material=texture2D(groundMarkMap,vec2(.875,row)).xy;
        float rock=material.x,heavy=material.y,t=limits.z,family=limits.w;
        p.x-=mix(.09,.055,heavy)*seed.w;
        float d=length(p*vec2(.96,1.04)),angle=atan(p.y,p.x+.000001);
        float pattern=.5+(noise(p*7.61+seed.x)-.5)*(1.-smoothstep(.045,.17,pixel));
        float detail=1.-smoothstep(.015,.075,pixel);
        float grain=.5+(noise(p*20.4-seed.z)-.5)*detail;
        float lobes=1.-smoothstep(.25,.9,8.*pixel/max(.02,d));
        float rough=(pattern-.5)*.10+lobes*(.035*sin(angle*5.+seed.x)+.025*cos(angle*8.-seed.y));
        float bias=seed.w*max(0.,cos(angle));
        float radius=mix(.22+.071*family+rough+bias*.10,
            (.37+.043*family+rough+bias*.074)*(1.-exp(-6.2*t)),heavy);
        float aa=clamp(pixel*.65,.004,.25);
        float edge=d-radius;
        float coverage=1.-smoothstep(-aa,aa,edge);
        float rim=smoothstep(-.08-aa,-.035+aa,edge);
        float spray=.65*grain+.35*pattern;
        if(heavy>.5){
            float spokes=.5+.5*cos(angle*(15.+2.*family)+pattern*8.+seed.z);
            float scatter=(1.-smoothstep(-aa,aa,edge-.045-.105*spokes))
                *smoothstep(.51,.61,spray-edge*1.38)*detail;
            coverage=max(coverage,scatter);
        }
        vec3 ash=mix(vec3(.22,.19,.23),vec3(.31,.26,.28),smoothstep(.54,.69,grain));
        vec3 soil=mix(vec3(.45,.34,.30),vec3(.43,.36,.40),smoothstep(.35,.55,rock));
        vec3 scar=mix(ash,soil,rim);
        float ageFade=1.-smoothstep(mix(13.,19.,heavy),mix(17.,25.,heavy),t);
        // Subpixel embers lose contrast instead of blinking on alternate frames.
        float fissure=abs(fract(angle*(3.1+family*.64)+pattern*.64+seed.z)-.5);
        float seam=(1.-smoothstep(.05,.14,fissure))*smoothstep(.02,.06,d);
        float heat=1.-smoothstep(1.,mix(5.2,8.5,heavy),t);
        scar=mix(scar,vec3(.97,.49,.22),detail*heat*seam*smoothstep(.33,.62,grain)*(1.-rim));
        float resolvedSize=clamp(2.*radius/pixel,0.,1.);
        landColor=mix(landColor,scar,coverage*ageFade*resolvedSize*resolvedSize);
        float waveLife=mix(2.6,3.7,heavy);
        if(t<waveLife){
            float front=.05+.81*(1.-exp(-mix(1.54,1.25,heavy)*t))+rough*.7;
            float width=.014+.04*exp(-1.5*t);
            float ring=(1.-smoothstep(max(0.,width-aa),width+aa,abs(d-front)))
                *min(1.,2.*width/pixel)*smoothstep(.16,.57,pattern+grain*.2);
            float wake=smoothstep(front-.15-aa,front-.10+aa,d)*(1.-smoothstep(front-aa,front+aa,d));
            landColor=mix(landColor,mix(vec3(.59,.48,.38),vec3(.55,.48,.49),rock),
                wake*detail*smoothstep(.57+.06*t,.67+.06*t,spray)*(1.-smoothstep(.6,waveLife,t)));
            landColor=mix(landColor,mix(vec3(.82,.70,.53),vec3(.77,.66,.62),rock),
                ring*(1.-smoothstep(.85,waveLife,t)));
        }
    }
    return landColor;
}

#endif

float b2(vec2 p) { return 2.0*mod(p.x+p.y,2.0)+mod(p.y,2.0); }
float bayer(vec2 pix) {
    vec2 p = mod(floor(pix), 4.0);
    return (b2(mod(p,2.0))*4.0+b2(floor(p/2.0))+0.5)/16.0;
}
float steps(float n, float bands) {
    float a = clamp(n,0.0,1.0)*bands;
    return (floor(a)+step(B,fract(a)))/bands;
}
vec3 rgb(float r,float g,float b) { return vec3(r,g,b) / 255.0; }
vec4 terrain(vec2 p) { return texture2D(atlas,fract(p/TILE)); }
vec3 air(vec3 rd) {
    float warm=clamp(dot(normalize(rd.xz+vec2(0.0001)),normalize(SUN.xz))*0.73+0.30,0.0,1.0);
    if(biome==1.) return mix(rgb(151.,182.,224.),rgb(220.,213.,213.),steps(warm,14.));
    if(biome==2.) return mix(rgb(154.,191.,210.),rgb(239.,192.,160.),steps(warm,14.));
    if(biome==3.) return mix(rgb(104.,185.,218.),rgb(180.,217.,225.),steps(warm,14.));
    return mix(rgb(173.,153.,181.),rgb(255.,186.,128.),steps(warm,14.0));
}
float ridge(vec2 p) {
    return noise(p*2.1)*0.42 + noise(p*6.8)*0.29 + noise(p*18.0)*0.19 + noise(p*46.0)*0.10;
}
vec3 sky(vec3 rd) {
    float angle=atan(rd.x,-rd.z);
    vec3 haze=air(rd);
    float altitude=clamp(rd.y,0.0,1.0);
    vec3 pale = mix(rgb(221.,164.,167.),rgb(255.,205.,149.),steps(smoothstep(0.65,1.0,dot(rd,SUN)),10.0));
    vec3 c = mix(pale,rgb(155.,151.,189.),steps(altitude*1.98,15.0));
    c = mix(c, rgb(95.,116.,168.),steps((altitude-0.42)*1.5,9.0));
    if(biome>0.) c=mix(haze,biome==2.?rgb(95.,176.,209.):rgb(78.,140.,211.),steps(altitude*1.62,18.));
    c = mix(c,haze,steps((0.13-altitude)*4.5,7.0));
    float sunDist=length(rd-SUN);
    if (sunDist < 0.133) c=mix(c,rgb(255.,221.,158.),steps((0.133-sunDist)/0.16,5.0));
    if (sunDist < 0.068) c=rgb(255.,239.,181.);
    if (sunDist < 0.061) c=rgb(255.,245.,201.);
    // Wind combs the cirrus into separated strips at the top of the sky.
    vec2 wind=vec2(angle*4.3, rd.y*29.0+sin(angle*4.0)*0.65);
    float skyFoot=pixelAngle*max(29.,4.3/max(.05,length(rd.xz)));
    float streak=.5+(noise(wind)-.5)*.58+
        (noise(wind*vec2(3.8,5.1))-.5)*.27*(1.-smoothstep(.26,1.,skyFoot*5.1))+
        (noise(wind*vec2(9.,15.))-.5)*.15*(1.-smoothstep(.26,1.,skyFoot*15.));
    if (streak > 0.625 && rd.y>0.115 && rd.y<0.72) {
        vec3 stripe=mix(rgb(212.,166.,181.),rgb(255.,207.,178.),steps(0.5+0.47*dot(rd,SUN),5.0));
        if(biome>0.) stripe=mix(rgb(186.,205.,226.),rgb(251.,238.,224.),steps(.5+.45*dot(rd,SUN),5.));
        float edge=smoothstep(.625,.655,streak);
        c=mix(c,stripe,steps(edge*mix(.57,.94,smoothstep(.68,.71,streak)),6.));
    }
    // The last two ranges sit beyond the high-resolution terrain tile.
    vec2 az=normalize(rd.xz+vec2(0.00001,0.0));
    float distant=0.040 + 0.067*noise(az*4.3+14.) +
        0.034*abs(sin(angle*9.0-0.8)) + 0.021*ridge(az*7.4+3.0);
    if(rd.y<distant) c=mix(rgb(155.,139.,170.),haze,0.61);
    float middle=0.008+0.068*noise(az*7.1+19.)+0.029*abs(sin(angle*5.8+1.2))+0.020*ridge(az*5.1);
    if(rd.y<middle) c=mix(rgb(139.,127.,154.),haze,0.49);
    return c;
}

float blockSurface(vec3 ro,vec3 rd,float enter,float leave,vec2 band){
    // Leave room on both sides of a level terrace for floating-point root finding.
    band+=vec2(-.05,.05);
    if(abs(rd.y)>.000001){
        vec2 crossings=(band-ro.y)/rd.y;
        enter=max(enter,min(crossings.x,crossings.y));
        leave=min(leave,max(crossings.x,crossings.y));
    }else if(ro.y<band.x||ro.y>band.y)return FAR;
    if(enter>leave)return FAR;
    const float stepSize=12.;
    vec2 dir=step(vec2(0.),rd.xz);
    vec2 speed=max(abs(rd.xz),vec2(.0000001));
    vec2 stride=stepSize/speed;
    vec3 origin=ro+rd*enter;
    vec2 cell=floor((origin.xz+rd.xz*.0005)/stepSize-.5);
    vec2 boundary=(cell+.5+dir)*stepSize;
    vec2 next=enter+abs(boundary-origin.xz)/speed;
    float previous=origin.y-terrain(origin.xz).r;
    for(int i=0;i<20;i++){
        if(previous<=0.)return enter;
        float end=min(min(next.x,next.y),leave);
        vec3 p=ro+rd*end;
        float last=p.y-terrain(p.xz).r;
        // Within a bilinear texel the clearance of this ray is quadratic.
        // Find its first zero, including a crest crossed between two clear ends.
        vec3 middle=ro+rd*((enter+end)*.5);
        float mid=middle.y-terrain(middle.xz).r;
        float a=2.*(previous+last-2.*mid),b=last-previous-a;
        if(last<=0. || (a>0. && b<0. && -b<2.*a)){
            float disc=b*b-4.*a*previous;
            if(disc>=0.){
                float divisor=sqrt(disc)-b;
                if(divisor>0.){
                    float root=2.*previous/divisor;
                    if(root<=1.)return mix(enter,end,root);
                }
            }
        }
        if(end>=leave)break;
        if(next.x<next.y)next.x+=stride.x;else next.y+=stride.y;
        enter=end;previous=last;
    }
    return FAR;
}
float castLand(vec3 ro,vec3 rd){
    float start=.12,limit=FAR;
    if(rd.y<-.000001)limit=min(FAR,max(start,-ro.y/rd.y));
    if(ro.y>MAX_TERRAIN){
        if(rd.y>=0.)return FAR;
        start=max(start,(MAX_TERRAIN-ro.y)/rd.y);
    }
    float stop=rd.y>.000001?min(limit,(MAX_TERRAIN-ro.y)/rd.y):limit;
    vec2 p=ro.xz+rd.xz*start,dir=step(vec2(0.),rd.xz);
    vec2 block=floor((p+rd.xz*.0005)/96.);
    vec2 speed=max(abs(rd.xz),vec2(.0000001)),stride=96./speed;
    vec2 next=start+abs((block+dir)*96.-p)/speed;
    float enter=start;
    for(int i=0;i<112;i++){
        if(enter>=stop)break;
        float leave=min(stop,min(next.x,next.y));
        vec2 extrema=texture2D(forestMap,(mod(block,64.)+.5)/64.).ba;
        float t=blockSurface(ro,rd,enter,leave,extrema);
        if(t<FAR)return t;
        if(next.x<next.y){enter=next.x;next.x+=stride.x;block.x+=dir.x*2.-1.;}
        else{enter=next.y;next.y+=stride.y;block.y+=dir.y*2.-1.;}
    }
    return limit;
}
float cloudHeight(vec2 p) { return terrain(p/CLOUD_SPAN).g*CLOUD_RISE; }
float cloudShade(vec3 p,float strength) {
    float reach=(CLOUD_BASE+50.-p.y)/SUN.y;
    if(reach<=0.) return 0.;
    float dome=cloudHeight(p.xz+reach*SUN.xz);
    // Thin cloud edges cast a faint penumbra, with shade building toward the core.
    return strength*.48*smoothstep(0.,145.,dome);
}
float cloudDistance(vec3 p) {
    float dome=cloudHeight(p.xz);
    if(dome<2.0) return max(15.0,abs(p.y-CLOUD_BASE)-3.0);
    return max(p.y-CLOUD_BASE-dome, CLOUD_BASE-dome*0.21-p.y);
}
float castCloud(vec3 ro,vec3 rd,float land) {
    float nearBound=0.5, farBound=min(land,FAR);
    if(abs(rd.y)>0.0001) {
        float a=(CLOUD_BASE-62.0-ro.y)/rd.y;
        float b=(CLOUD_BASE+288.0-ro.y)/rd.y;
        nearBound=max(nearBound,min(a,b));
        farBound=min(farBound,max(a,b));
    } else if(ro.y<CLOUD_BASE-62.0 || ro.y>CLOUD_BASE+288.0) return FAR;
    float t=nearBound, prev=t;
    for(int i=0;i<75;i++) {
        if(t>=farBound) break;
        vec3 probe=ro+rd*t;
        float d=cloudDistance(probe);
        if(d<0.0) {
            float a=prev, b=t;
            for(int j=0;j<5;j++) {
                float mid=(a+b)*0.5;
                if(cloudDistance(ro+rd*mid)<0.0) b=mid; else a=mid;
            }
            return (a+b)*0.5;
        }
        prev=t;
        float clear=texture2D(lightMap,fract(probe.xz/(TILE*CLOUD_SPAN))).a*1020.0*CLOUD_SPAN;
        t+=max(clamp(d*0.57,6.0+t*0.003,75.0),clear/max(length(rd.xz),0.001));
    }
    return FAR;
}
float jetShadow(vec3 p) {
    float alt=plane.y-p.y;
    if(castAircraftShadow<0.5 || alt < 0.0 || alt > 1450.0) return 0.0;
    vec2 a=p.xz-(plane.xz-SUN.xz*alt/SUN.y);
    float co=cos(planeHeading), si=sin(planeHeading);
    vec2 q=vec2(co*a.x+si*a.y,si*a.x-co*a.y);
    float fus=step(abs(q.x),1.75)*step(abs(q.y),9.0);
    float wing=step(abs(q.x),7.3)*step(abs(q.y+2.4)-0.8,3.9-0.43*abs(q.x));
    return max(fus,wing)*(0.54-0.00025*alt);
}
vec3 cloudColor(vec3 p, float t, vec3 rd) {
    float h=cloudHeight(p.xz);
    vec2 dx=vec2(10.0*CLOUD_SPAN,0);
    vec3 n=normalize(vec3(cloudHeight(p.xz-dx)-cloudHeight(p.xz+dx),2.*dx.x,cloudHeight(p.xz-dx.yx)-cloudHeight(p.xz+dx.yx)));
    float lit=dot(n,normalize(vec3(-0.43,0.66,-0.62)))+
        (noise(p.xz*.036)-.5)*.12*(1.-smoothstep(.28,1.,t*pixelAngle*.036));
    if(p.y<CLOUD_BASE+2.0) {
        float rim=1.0-smoothstep(10.0,98.0,h);
        lit=-0.35+rim*0.50+dot(n.xz,normalize(SUN.xz))*0.17;
    }
    vec3 c=rgb(145.,128.,158.);
    if(lit>-0.19+0.05*(B-0.5)) c=rgb(183.,148.,167.);
    if(lit>0.09+0.05*(B-0.5)) c=rgb(222.,167.,166.);
    if(lit>0.38+0.05*(B-0.5)) c=rgb(247.,193.,170.);
    if(lit>0.71+0.05*(B-0.5)) c=rgb(255.,216.,184.);
    if(lit>0.92+0.05*(B-0.5) && h>30.0) c=rgb(255.,226.,193.);
    if(biome>0.) c=mix(rgb(149.,169.,200.),rgb(251.,244.,226.),steps(clamp(lit*.71+.36,0.,1.),6.));
    c=mix(c,rgb(73.,68.,99.),jetShadow(p));
    return mix(c,air(rd),steps(t/11000.0,12.0));
}
// Box-filter a crest against the projected footprint of one logical pixel.
float waterInterval(float d,float radius,float width) {
    float halfPixel=max(width*0.5,0.012);
    return clamp((min(d+halfPixel,radius)-max(d-halfPixel,-radius))/(2.0*halfPixel),0.0,1.0);
}
float lakeCrest(vec2 w,vec2 footprint,vec2 size,float path) {
    vec2 span=footprint/size;
    if(max(span.x,span.y)>=1.0)return 0.0;
    vec2 uv=w/size;
    uv.x+=0.72*fract(floor(uv.y)*0.618034);
    vec2 cell=floor(uv);
    float seed=hash(cell);
    float shape=fract(seed*37.13);
    vec2 q=fract(uv)-0.5-vec2(seed-0.5,shape-0.5)*vec2(0.24,0.28);
    float halfLength=0.18+0.13*shape;
    float taper=clamp(1.0-abs(q.x)/halfLength,0.0,1.0);
    q.y+=(shape-0.5)*q.x*0.25;
    float mask=waterInterval(q.x,halfLength,span.x)*waterInterval(q.y,0.064+0.081*taper,span.y);
    float resolved=1.0-smoothstep(0.44,1.0,max(span.x,span.y));
    return mask*resolved*smoothstep(0.78-path*0.72,0.98-path*0.72,seed);
}
vec3 water(vec3 p,vec3 rd,vec4 data,float shade) {
    float depth=-data.r;
    // The lake surface is a plane. Exact intersections avoid swimming from
    // the terrain marcher's last depth interval near the horizon.
    float t=cameraPosition.y/max(-rd.y,0.0005);
    vec2 surface=cameraPosition.xz+rd.xz*t;
    vec2 sunward=normalize(SUN.xz);
    vec2 across=vec2(-sunward.y,sunward.x);
    vec2 w=vec2(dot(surface,across),dot(surface,sunward));
    vec2 slope=rd.xz/min(rd.y,-0.0005);
    vec2 dx=t*(rayDx.xz-slope*rayDx.y);
    vec2 dy=t*(rayDy.xz-slope*rayDy.y);
    vec2 footprint=max(vec2(abs(dot(dx,across))+abs(dot(dy,across)),
                            abs(dot(dx,sunward))+abs(dot(dy,sunward))),vec2(0.001));

    float swell=sin(w.x*0.009+w.y*0.018-elapsed*0.26);
    float crossWave=sin(w.x*0.019-w.y*0.006+elapsed*0.15);
    float basin=0.5+0.5*sin(w.x*0.011+w.y*0.027+crossWave*0.58);
    float level=depth+(basin-0.5)*3.5;
    vec3 c=rgb(134.,201.,174.);
    c=mix(c,rgb(92.,178.,160.),steps(smoothstep(3.2,6.3,level),4.));
    c=mix(c,rgb(65.,148.,147.),steps(smoothstep(13.,20.,level),4.));
    c=mix(c,rgb(51.,121.,140.),steps(smoothstep(32.,42.,level),4.));
    c=mix(c,rgb(45.,94.,122.),steps(smoothstep(62.,75.,level),4.));
    c=mix(c,rgb(40.,75.,110.),steps(smoothstep(112.,131.,level),4.));
    c=mix(c,rgb(38.,57.,91.),steps(smoothstep(151.,171.,level),4.));

    if(biome==1.) c=mix(rgb(72.,127.,155.),rgb(24.,62.,111.),steps(smoothstep(0.,95.,level),9.));
    if(biome==2.) c=mix(rgb(144.,149.,103.),rgb(67.,114.,101.),steps(smoothstep(0.,22.,level),5.));
    if(biome==3.) c=mix(rgb(66.,215.,195.),mix(rgb(13.,161.,169.),rgb(16.,83.,125.),steps(smoothstep(35.,145.,level),9.)),steps(smoothstep(1.,28.,level),6.));
    float aim=max(0.0,dot(normalize(rd.xz+vec2(0.00001)),sunward));
    float grazing=pow(max(0.0,1.0-abs(rd.y)),3.);
    c=mix(c,mix(rgb(133.,128.,158.),rgb(208.,156.,150.),steps(aim,8.)),steps(grazing*0.53,16.));
    float path=smoothstep(0.957,0.997,aim)*smoothstep(0.06,0.61,1.0+rd.y);
    vec2 wind=w+vec2(4.5*swell,3.3*crossWave+1.4*sin(w.x*0.047+w.y*0.014-elapsed*0.12)-elapsed*0.58);
    float broad=smoothstep(1.7,10.5,max(footprint.y,footprint.x*0.64));
    // Distant narrow highlights merge into the longer swells and reflected sky.
    float glow=path*(0.052+broad*(0.14+0.095*basin));
    c=mix(c,rgb(235.,181.,144.),floor(glow*32.0+0.5)/32.0);
    float ripples=lakeCrest(wind,footprint,vec2(26.,8.),path)*(1.0-broad*0.67);
    float swells=lakeCrest(wind+vec2(37.,15.),footprint,vec2(72.,30.),path)*broad;
    float farBand=smoothstep(9.0,38.0,footprint.y);
    float sunFlecks=0.0;
    if(farBand*path>0.005) {
        vec2 fetch=wind+vec2(18.0*sin(w.y*0.009),12.0*sin(w.x*0.028+0.7*crossWave));
        sunFlecks=lakeCrest(fetch+vec2(21.,-73.),footprint,vec2(48.,116.),path)*farBand*path;
    }
    float light=clamp(ripples+swells*(1.0-0.2*farBand)+sunFlecks*1.38,0.0,1.0)*(0.48+0.47*path);
    vec3 glint=mix(rgb(183.,210.,202.),rgb(255.,225.,159.),floor(path*8.0+0.5)/8.0);
    c=mix(c,glint,floor(light*20.0+0.5)/20.0);

    float edge=1.8+0.75*swell+basin*1.1;
    float feather=clamp(0.62+0.12*max(footprint.x,footprint.y),0.62,3.6);
    float foam=1.0-smoothstep(edge-feather,edge+feather,depth);
    c=mix(c,rgb(202.,220.,184.),steps(foam,6.0));
    return mix(c,rgb(43.,65.,99.),steps((1.0-shade)*0.26,6.0));
}
// Each trunk grows at a jittered, repeatable position. Analytic crowns keep the
// silhouette intact when the camera is skimming a grove or looking straight down.
float crownHit(vec3 ro,vec3 rd,vec3 invSize,bool fir,out vec3 nrm) {
    vec3 p=ro*invSize;
    vec3 d=rd*invSize;
    float aa=dot(d,d), bb=dot(p,d), cc=dot(p,p)-1.0;
    if(fir) {
        // Capped cone with apex y=1 and radius 1 at y=-1.
        aa=dot(d.xz,d.xz)-0.25*d.y*d.y;
        bb=dot(p.xz,d.xz)+0.25*(1.0-p.y)*d.y;
        cc=dot(p.xz,p.xz)-0.25*(1.0-p.y)*(1.0-p.y);
    }
    float best=10000.0;
    vec3 hitNormal=vec3(0,1,0);
    float disc=bb*bb-aa*cc;
    if(disc>=0.0 && abs(aa)>0.00000001) {
        float root=sqrt(disc);
        vec2 both=vec2((-bb-root)/aa,(-bb+root)/aa);
        for(int side=0;side<2;side++) {
            float t=side==0?both.x:both.y;
            vec3 q=p+t*d;
            if(t<=0.0 || t>=best || (fir && abs(q.y)>1.0)) continue;
            if(fir) q.y=0.25*(1.0-q.y);
            best=t;
            hitNormal=normalize(q*invSize);
        }
    }
    if(fir && abs(d.y)>0.000001) {
        float cap=(-1.0-p.y)/d.y;
        vec2 base=p.xz+cap*d.xz;
        if(cap>0.0 && cap<best && dot(base,base)<1.0) {
            best=cap;
            hitNormal=vec3(0,-1,0);
        }
    }
    nrm=hitNormal;
    return best;
}
struct TreeRayHit {
    float t;
    float species;
    float seed;
    vec3 normal;
};
vec4 treeAt(vec2 cell) {
    vec4 tree=texture2D(treeMap,(mod(cell,384.0)+0.5)/384.0);
    vec2 local=cell-damageOrigin;
    if(tree.b>=0.0 && all(greaterThanEqual(local,damageBounds.xy)) && all(lessThanEqual(local,damageBounds.zw))) {
        vec2 address=vec2(floor(local.x/8.0),local.y);
        float bits=floor(texture2D(damageMask,(address+0.5)/vec2(64.,512.)).r*255.0+0.5);
        if(mod(floor(bits/exp2(mod(local.x,8.0))),2.0)>0.5) tree.a=-2.0;
    }
    return tree;
}
void stumpSlab(vec2 axis,vec2 origin,vec2 ray,float radius,inout vec2 span,inout vec2 face) {
    float v=dot(axis,ray), p=dot(axis,origin);
    if(abs(v)<0.000001) {
        if(abs(p)>radius) span.y=-1.0;
        return;
    }
    vec2 t=(vec2(-radius,radius)-p)/v;
    float entry=min(t.x,t.y);
    if(entry>span.x) { span.x=entry; face=-sign(v)*axis; }
    span.y=min(span.y,max(t.x,t.y));
}
void stump(vec3 origin,vec3 rd,vec2 jitter,inout TreeRayHit best) {
    vec2 axis=normalize(jitter*2.0-1.0+vec2(0.001,0.0));
    vec2 crossAxis=vec2(-axis.y,axis.x);
    vec2 p=vec2(dot(origin.xz,axis),dot(origin.xz,crossAxis));
    vec2 d=vec2(dot(rd.xz,axis),dot(rd.xz,crossAxis));
    float radius=1.15+jitter.x*0.56;
    float height=1.35+jitter.y*1.14;
    vec2 span=vec2(0.001,best.t), face=vec2(1,0);
    stumpSlab(vec2(1,0),p,d,radius,span,face);
    stumpSlab(vec2(0.5,0.866025),p,d,radius,span,face);
    stumpSlab(vec2(-0.5,0.866025),p,d,radius,span,face);
    if(span.x>span.y) return;
    vec2 edge=p+d*span.x;
    float y=origin.y+span.x*rd.y;
    float fracture=height+edge.x*0.36+abs(edge.y)*0.79;
    if(span.x>0.002 && y>=-0.7 && y<=fracture) {
        vec2 n=face.x*axis+face.y*crossAxis;
        best.t=span.x;best.normal=vec3(n.x,0.,n.y);
        best.species=-3.;best.seed=jitter.y;
        return;
    }
    // Two sloped cut faces meet in a chipped V. A split in the light inner
    // wood keeps the uneven crown legible even when looking straight down.
    for(int k=0;k<2;k++) {
        float rise=k==0?-0.79:0.79;
        float denom=rd.y-0.36*d.x-rise*d.y;
        if(abs(denom)<0.000001) continue;
        float t=(height-origin.y+0.36*p.x+rise*p.y)/denom;
        if(t<span.x || t>span.y || t>=best.t) continue;
        vec2 q=p+d*t;
        if(q.y*rise<0.0) continue;
        vec2 slope=-0.36*axis-rise*crossAxis;
        best.t=t;best.normal=normalize(vec3(slope.x,1.0,slope.y));
        best.species=-4.0;
        best.seed=abs(q.y)<0.13*radius && q.x<0.18*radius?0.10:
            (dot(q,q)<radius*radius*0.35?0.55:0.93);
    }
}
void visitForestBlock(vec2 block,vec3 ro,vec3 rd,float enter,float leave,inout TreeRayHit best) {
    vec2 heights=texture2D(forestMap,(mod(block,64.0)+0.5)/64.0).rg;
    if(heights.y<heights.x) return;
    if(abs(rd.y)>0.00001) {
        vec2 slab=(heights-ro.y)/rd.y;
        enter=max(enter,min(slab.x,slab.y));
        leave=min(leave,max(slab.x,slab.y));
    } else if(ro.y<heights.x || ro.y>heights.y) return;
    if(leave<enter) return;
    vec2 a=ro.xz+rd.xz*enter, b=ro.xz+rd.xz*leave;
    vec2 seg=b-a;
    float invLength=1.0/max(dot(seg,seg),0.0001);
    // The widest displaced branch reaches 12 m from its trunk. This guard checks
    // trees on both sides of the ray, even for a vertical ray at a cell corner.
    vec2 lo=max(floor((min(a,b)-13.0)/16.0),block*6.0-1.0);
    vec2 hi=min(floor((max(a,b)+13.0)/16.0),block*6.0+6.0);
    for(int j=0;j<8;j++) {
        if(lo.y+float(j)>hi.y) break;
        for(int i=0;i<8;i++) {
            vec2 cell=lo+vec2(float(i),float(j));
            if(cell.x>hi.x) break;
            vec4 tree=treeAt(cell);
            if(tree.b<0.0) continue;
            vec2 root=(cell+tree.rg)*16.0;
            vec2 nearPoint=a+seg*clamp(dot(root-a,seg)*invLength,0.0,1.0);
            if(dot(root-nearPoint,root-nearPoint)>169.0) continue;
            if(tree.a<0.0) {
                vec3 fromRoot=ro-vec3(root.x,tree.b,root.y);
                if(dot(fromRoot,fromRoot)<420.0*420.0 &&
                   dot(root-nearPoint,root-nearPoint)<4.1) stump(fromRoot,rd,tree.rg,best);
                continue;
            }
            vec2 id=mod(cell,384.0);
            float seed=hash(id+23.0),form=fract(tree.r*8.0+tree.g*2.0);
            float treeRange=length(vec3(root.x,tree.b,root.y)-ro);
            float lastRange=2750.+seed*550.;
            if(treeRange>lastRange) continue;
            bool pine=tree.a>1.5;
            float radius=(pine?3.2:4.9)+(pine?2.0:3.2)*fract(tree.g*8.0);
            float tall=(pine?9.0:5.3)+(pine?5.0:3.5)*fract(tree.r*8.0);
            float distantForm=1.-smoothstep(lastRange-420.,lastRange,treeRange)*.96;
            radius*=distantForm;tall*=distantForm;
            vec3 center=vec3(root.x,tree.b+tall+1.9,root.y);
            vec3 invSize=1.0/vec3(radius,tall,radius*(0.8+form*0.4));
            vec3 n=vec3(0,1,0);
            // Rebase the quadratic near the crown. At long range the two
            // nearly equal squared terms otherwise lose its silhouette.
            float originT=max(0.,enter-32.);
            vec3 nearby=ro+rd*originT;
            float hit=crownHit(nearby-center,rd,invSize,pine,n);
            if(!pine && treeRange<1480.0) {
                vec3 branch=vec3(radius*(form-0.45)*1.3,-tall*0.33,radius*(fract(tree.g*4.0+tree.r*2.0)-0.5))*
                    (1.-smoothstep(1000.,1480.,treeRange));
                vec3 leafNormal=vec3(0,1,0);
                float lobe=crownHit(nearby-center-branch,rd,invSize*1.31,false,leafNormal);
                if(lobe<hit) { hit=lobe; n=leafNormal; }
            }
            float species=tree.a;
            if(treeRange<1050.0) {
                vec3 trunk=vec3(root.x,tree.b+tall*0.37,root.y);
                vec3 trunkNormal=vec3(0,1,0);
                float barkWidth=1.18/max(.06,1.-smoothstep(760.,1050.,treeRange));
                float bark=crownHit(nearby-trunk,rd,vec3(barkWidth,1.0/(tall*0.54),barkWidth),false,trunkNormal);
                if(bark<hit) {hit=bark;n=trunkNormal;species=-1.0;}
            }
            hit+=originT;
            if(hit<best.t) { best.t=hit;best.normal=n;best.species=species;best.seed=seed; }
        }
    }
}
float woods(vec3 ro,vec3 rd,float limit,out vec3 color) {
    const float width=96.0;
    float start=0.02, end=min(limit,3315.0);
    // Visible trees have roots below the 352 m treeline and peaks below 400 m.
    // The ray's horizontal block walk is independent of its background surface.
    if(abs(rd.y)>0.00001) {
        vec2 slab=(vec2(-4.0,400.0)-ro.y)/rd.y;
        start=max(start,min(slab.x,slab.y));
        end=min(end,max(slab.x,slab.y));
    } else if(ro.y< -4.0 || ro.y>400.0) return FAR;
    if(end<=start) return FAR;
    vec2 p=ro.xz+rd.xz*start;
    vec2 dir=vec2(rd.x<0.?-1.:1.,rd.z<0.?-1.:1.);
    vec2 block=floor(p/width);
    vec2 stride=width/max(abs(rd.xz),vec2(0.000001));
    vec2 edge=(block+step(vec2(0.),rd.xz))*width;
    vec2 crossing=start+abs(edge-p)/max(abs(rd.xz),vec2(0.000001));
    TreeRayHit best; best.t=limit; best.seed=0.; best.normal=vec3(0,1,0); best.species=0.;
    float enter=start;
    for(int i=0;i<52;i++) {
        if(enter>=min(best.t,end)) break;
        float leave=min(min(crossing.x,crossing.y),min(end,best.t));
        visitForestBlock(block,ro,rd,enter,leave,best);
        if(crossing.x<crossing.y) {enter=crossing.x; crossing.x+=stride.x; block.x+=dir.x;}
        else {enter=crossing.y; crossing.y+=stride.y; block.y+=dir.y;}
    }
    if(best.t>=limit) return FAR;
    vec3 surface=ro+rd*best.t;
    vec3 illum=texture2D(lightMap,fract(surface.xz/TILE)).rgb;
    vec3 normal=best.normal;
    float seed=best.seed, tone=best.species;
    bool conifer=tone>1.5;
    vec3 sun=normalize(vec3(-0.63,0.62,-0.59));
    float diameter=best.t*pixelAngle;
    float detail=1.-smoothstep(1.4,6.4,diameter);
    float light=mix(.14,dot(normal,sun)*.34,.28+.72*detail)+.39+illum.b*.20+(seed-.5)*(.09+.09*detail);
    light+=.105*(hash(floor(surface.xz/2.2))-.5)*(1.-smoothstep(.55,2.2,diameter));
    float band=steps(light,4.0);
    vec3 ink=rgb(94.,64.,78.), leaf=rgb(223.,139.,79.);
    if(tone<0.38) { ink=rgb(87.,56.,78.); leaf=rgb(195.,96.,85.); }
    if(tone>0.58) { ink=rgb(122.,83.,68.); leaf=rgb(243.,184.,85.); }
    if(tone>0.69) { ink=rgb(133.,103.,70.); leaf=rgb(236.,200.,110.); }
    if(conifer) { ink=rgb(45.,57.,71.); leaf=rgb(93.,112.,93.); }
    if(biome==1.) {ink=rgb(36.,61.,73.);leaf=mix(rgb(72.,111.,92.),rgb(135.,151.,104.),seed);}
    if(biome==2.) {ink=rgb(78.,69.,66.);leaf=mix(rgb(127.,138.,85.),rgb(170.,155.,96.),seed);}
    if(biome==3.) {ink=rgb(42.,73.,61.);leaf=mix(rgb(83.,132.,69.),rgb(157.,169.,78.),seed);}
    if(tone<0.0) { ink=rgb(67.,60.,72.); leaf=rgb(126.,99.,78.); }
    color=mix(ink,leaf,band);
    // When a crown is only a few logical pixels wide, its fine silhouette
    // and species contrast converge towards the colour of the surrounding grove.
    if(diameter>1.4){
        float species=terrain(surface.xz).a;
        vec3 grove=mix(rgb(151.,100.,91.),rgb(192.,152.,93.),smoothstep(.34,.68,species));
        if(biome>0.) grove=mix(ink,leaf,.58);
        grove*=.77+.23*illum.b;
        color=mix(color,grove,.72*(1.-detail));
    }
    if(tone< -2.5) color=mix(rgb(71.,53.,60.),rgb(132.,92.,66.),band);
    if(tone< -3.5) {
        color=seed<0.20?rgb(99.,68.,58.):(seed<0.8?rgb(179.,127.,83.):rgb(229.,182.,119.));
        color=mix(rgb(115.,89.,80.),color,0.62+0.38*band);
    }
    color=mix(color,rgb(77.,62.,91.),steps((1.0-illum.b)*0.33,4.0));
    return best.t;
}
float treeShade(vec2 ground,float grove) {
    if(grove<0.16) return 0.0;
    const float pitch=16.0;
    vec2 sun=normalize(SUN.xz);
    float s=0.0;
    for(int j=0;j<5;j++) {
        vec2 q=ground+sun*(2.0+float(j)*9.0);
        vec2 cell=floor(q/pitch);
        vec2 id=mod(cell,TILE/pitch);
        vec4 planted=treeAt(cell);
        if(planted.b<0. || planted.a<0.) continue;
        vec2 tree=(cell+planted.rg)*pitch;
        vec2 offset=ground-tree;
        float along=-dot(sun,offset);
        float width=abs(dot(vec2(sun.y,-sun.x),offset));
        float gate=clamp(1.-abs(along-18.)/25.,0.,1.);
        if(along> -3.0 && width<(3.+3.2*fract(planted.g*8.0))*sqrt(gate)) s=max(s,gate);
    }
    return s;
}
vec3 land(vec3 p,vec4 data,vec3 illum,float t,vec3 rd) {
    float h=data.r;
    vec2 norm=illum.rg*2.0-1.0;
    float slope=length(norm);
    float light=dot(norm,normalize(SUN.xz))*0.75+sqrt(max(0.,1.-slope*slope))*0.29;
    light+=0.25*illum.b;
    float ny=sqrt(max(.001,1.-slope*slope));
    float footprint=t*pixelAngle/max(.14,abs(dot(rd,vec3(norm.x,ny,norm.y))));
    float under=noise(p.xz/66.);
    float misc=hash(floor(p.xz/5.));
    float relief=(under-.5)*.16+.07*(misc-.5)*(1.-smoothstep(1.1,5.,footprint));
    relief+=.04+.08*(fract(h/12.)-.5)*(1.-smoothstep(1.2,8.,footprint*slope/ny));
    float lit=light+relief;
    vec3 c;
    if(biome==0.) {
        if(h<5.2+under*3.5) {
            c=mix(rgb(167.,145.,126.),rgb(233.,205.,151.),steps(0.43+0.59*lit,4.0));
        } else {
            c=mix(rgb(117.,119.,94.),rgb(211.,188.,125.),steps(0.29+lit*0.8,4.0));
            float cover=data.b+(under-0.5)*0.24;
            if(cover>0.35) {
                vec3 litter=mix(rgb(110.,97.,81.),rgb(186.,159.,98.),steps(lit*0.65+0.1+under*0.23,4.0));
                vec3 distant=mix(rgb(117.,85.,97.),rgb(196.,145.,109.),steps(lit*.6+under*.37,4.));
                litter=mix(litter,distant,smoothstep(1800.,3050.,t));
                c=mix(c,litter,steps((cover-0.35)*1.7,5.0));
            }
            // Use the broad terrain variation for the alpine belts. Local bumps
            // still catch light without cutting isolated holes in rock or snow.
            float highland=h+(data.a-.5)*42.;
            float exposed=smoothstep(190.,365.,highland+36.*slope);
            float alpineLight=mix(lit,light+.04,.7);
            vec3 rock=mix(rgb(88.,78.,108.),rgb(174.,150.,150.),steps(.28+alpineLight*.8,6.));
            float snow=smoothstep(485.,610.,highland-34.*slope);
            rock=mix(rock,mix(rgb(161.,152.,176.),rgb(251.,215.,190.),steps(.25+alpineLight*.85,6.)),snow);
            c=mix(c,rock,exposed);
            if(t<2500.) c=mix(c,rgb(72.,63.,87.),steps(.53*treeShade(p.xz,cover),4.)*
                (1.-smoothstep(1.3,6.5,t*pixelAngle))*(1.-smoothstep(1900.,2500.,t)));
        }
    } else {
        float tone=steps(clamp(.30+.83*lit,0.,1.),6.);
        if(biome==1.) {
            vec3 heath=mix(rgb(72.,93.,92.),rgb(158.,166.,122.),tone);
            vec3 crag=mix(rgb(74.,89.,120.),rgb(185.,168.,169.),tone);
            c=mix(heath,crag,smoothstep(.27,.69,slope));
            float snow=smoothstep(70.,135.,h-260.*slope+45.*(data.a-.5));
            c=mix(c,mix(rgb(153.,177.,215.),rgb(253.,236.,218.),tone),snow);
        } else if(biome==2.) {
            float strata=sin(h*.13+data.a*3.)*.055*(1.-smoothstep(5.,24.,footprint*slope))+sin(h*.041)*.09*(1.-smoothstep(18.,76.,footprint*slope));
            vec3 wall=mix(rgb(113.,63.,79.),rgb(213.,107.,62.),clamp(tone+strata,0.,1.));
            vec3 sand=mix(rgb(186.,116.,86.),rgb(251.,189.,115.),tone);
            float bedding=h+10.*noise(p.xz/170.)+4.*under;
            float broad=.5+.5*sin(bedding*.064);
            float seam=1.-smoothstep(.07,.21,abs(fract(bedding/46.+.18)-.5));
            float bedDetail=1.-smoothstep(7.,27.,footprint*slope);
            wall=mix(wall,rgb(177.,120.,103.),.28*broad);
            wall=mix(wall,rgb(106.,66.,62.),.31*seam*bedDetail);
            float varnish=noise(p.xz/115.+vec2(h*.014,0.));
            wall=mix(wall,wall*rgb(199.,183.,203.),smoothstep(.38,.82,varnish)*.46);
            sand=mix(sand,rgb(186.,154.,114.),.18*smoothstep(.30,.68,data.a));
            c=mix(sand,wall,smoothstep(.11,.56,slope));
        } else if(biome==3.) {
            vec3 basalt=mix(rgb(59.,62.,78.),rgb(149.,111.,89.),tone);
            vec3 grass=mix(rgb(89.,123.,65.),rgb(186.,198.,80.),tone);
            float outer=length((mod(p.xz+3072.,TILE)-3072.+vec2(0.,590.))/vec2(1.24,1.));
            float meadow=(1.-smoothstep(.40,.88,slope+(data.a-.5)*.23))*smoothstep(4.,24.,h);
            grass=mix(grass,grass*rgb(170.,207.,153.),smoothstep(.26,.64,data.a)*.42);
            c=mix(basalt,grass,meadow*mix(.30,1.,smoothstep(1120.,1380.,outer)));
        }
        // Blend distant foliage into the ground before individual crowns become subpixel.
        vec3 forestFloor=biome==1.?rgb(70.,96.,85.):biome==2.?rgb(145.,135.,87.):rgb(80.,121.,68.);
        c=mix(c,forestFloor,data.b*smoothstep(600.,2300.,t)*.54);
        if(t<2100.) c=mix(c,rgb(64.,70.,77.),treeShade(p.xz,data.b)*.35*(1.-smoothstep(900.,2100.,t)));
    }
    float shadowStrength=biome==0.?mix(.50,.22,smoothstep(185.,390.,h)):.50;
    return mix(c,rgb(62.,59.,98.),steps((1.0-illum.b)*shadowStrength,biome==0.?8.:6.));
}
#ifdef SANDSTONE_ARCH
void main() {
    B=bayer(gl_FragCoord.xy/sampleScale);
    vec3 p=rockPosition,rd=normalize(p-cameraPosition);
    float t=length(p-cameraPosition);
    pixelAngle=max(length(dFdx(rd)),length(dFdy(rd)))*sampleScale;
#ifdef PAINTED_LANDMARK
    vec3 n=normalize(cross(dFdx(p),dFdy(p)));
    if(dot(n,rd)>0.) n=-n;
    vec3 timber=1.055*pow(beamColor,vec3(1./2.4))-.055;
    vec3 c=timber*(.72+.42*steps(.35+.40*n.y+.25*dot(n,SUN),7.));
#else
    vec3 n=normalize(rockNormal);
    if(dot(n,rd)>0.) n=-n;
    vec4 data=terrain(p.xz);
    vec3 illum=texture2D(lightMap,fract(p.xz/TILE)).rgb;
    data.r=p.y;data.b=0.;
    illum.rg=.5+.5*n.xz;
    illum.b*=.45+.55*smoothstep(-.8,.25,n.y);
    vec3 c=land(p,data,illum,t,rd);
#endif
    c=mix(c,rgb(76.,77.,108.),cloudShade(p,.27));
    c=mix(c,air(rd),steps((1.-exp(-t/5350.))*.69,22.));
    vec3 linearColor=mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(vec3(.04045),c));
    gl_FragColor=vec4(linearColor,1.);
    #include <colorspace_fragment>
}
#else
void main() {
    B=bayer(gl_FragCoord.xy/sampleScale);
    vec3 local=vec3(ndc.x/projectionMatrix[0][0],ndc.y/projectionMatrix[1][1],-1.0);
    vec3 rd=normalize(local*mat3(viewMatrix));
    rayDx=dFdx(rd)*sampleScale;rayDy=dFdy(rd)*sampleScale;
    pixelAngle=max(length(rayDx),length(rayDy));
    vec3 ro=cameraPosition;
    float t=castLand(ro,rd);
    float ct=castCloud(ro,rd,t);
    vec3 treeColor=vec3(0.);
    float treeT=woods(ro,rd,min(t,ct),treeColor);
    vec3 c;
    if(ct<min(t,treeT)) {
        c=cloudColor(ro+rd*ct,ct,rd);
    } else if(min(t,treeT)<FAR) {
        bool leaves=treeT<t;
        t=min(t,treeT);
        vec3 p=ro+rd*t;
        bool lake=false;
        if(leaves) c=treeColor;
        else {
            vec4 data=terrain(p.xz);
            vec3 illum=texture2D(lightMap,fract(p.xz/TILE)).rgb;
            lake=data.r<0.0;
            if(lake)c=water(p,rd,data,illum.b);
            else {
                c=airstrip(land(p,data,illum,t,rd),p,rd);
                if(groundMarkCount>.5){
                    vec2 slope=illum.rg*2.-1.;
                    vec3 normal=vec3(slope.x,sqrt(max(.001,1.-dot(slope,slope))),slope.y);
                    float span=t*pixelAngle/max(.04,abs(dot(rd,normal)));
                    c=groundMarks(c,p.xz,span);
                }
            }
        }
        c=mix(c,rgb(76.,77.,108.),cloudShade(p,lake?.22:.27));
        if(!lake)c=mix(c,rgb(53.,57.,79.),jetShadow(p));
        float fog=1.0-exp(-t/5350.0);
        c=mix(c,air(rd),steps(fog*(biome>0.?.69:.90),22.0));
    } else {
        c=sky(rd);
        if(biome>0. && rd.y<0.) {
            // Beyond the detailed tile march, carry the coasts and highlands
            // into the haze instead of painting open sky below the horizon.
            vec3 distant=rgb(117.,142.,166.);
            if(biome==2.) distant=rgb(195.,139.,114.);
            if(biome==3.) distant=rgb(65.,139.,161.);
            float range=ro.y/max(.0001,-rd.y);
            c=mix(c,distant,.85*exp(-range/19500.));
        }
    }
    float distanceToHit=min(ct,t);
    if(distanceToHit<FAR) {
        vec4 clip=projectionMatrix*vec4(normalize(local)*distanceToHit,1.0);
        gl_FragDepth=clamp(clip.z/clip.w,0.0,1.0);
    } else gl_FragDepth=0.0;
    // The palette is authored in display sRGB. Render targets store the same
    // linear light values as the aircraft's materials before the final blit.
    vec3 linearColor=mix(c/12.92,pow((c+0.055)/1.055,vec3(2.4)),step(vec3(0.04045),c));
    gl_FragColor=vec4(linearColor,1.0);
    #include <colorspace_fragment>
}

#endif
