uniform sampler2D sceneColor;
uniform sampler2D sceneDepth;
uniform vec2 pixels;
uniform vec2 backdropPixels;
uniform vec2 flow;
uniform float engine;
varying vec4 clipPoint;
varying vec3 localPoint;
varying vec3 viewNormal;
varying vec3 toEye;
varying vec3 wakeAxis;
varying float wake;

vec4 behindWake(vec2 uv,vec4 original){
    // Reversed depth. A foreground sample keeps the undistorted backdrop.
    if(texture2D(sceneDepth,uv).r>gl_FragCoord.z)return original;
    return texture2D(sceneColor,uv);
}
void main(){
    vec2 uv=(clipPoint.xy/clipPoint.w)*vec2(.5,-.5)+.5;
    float t=localPoint.z;
    float body=smoothstep(.015,.21,t)*(1.-smoothstep(.62,1.,t));
    float facing=abs(dot(normalize(viewNormal),normalize(toEye)));
    float screenScale=clamp(pixels.y/342.,.60,1.25);
    // A grazing ray only crosses a thin slice of hot air. Feather that
    // slice across the outer part of the wake, even at full throttle.
    float axial=abs(dot(normalize(toEye),normalize(wakeAxis)));
    float sideMask=body*smoothstep(.25,.98,facing*facing);
    // Looking down a nozzle, the tapered shell is nearly edge-on even
    // through the center. Use its cross section to feather the rear view.
    float rearMask=smoothstep(.20,.70,t)*(1.-smoothstep(.46,1.,length(localPoint.xy)));
    float projectedFacing=facing/max(.28,sqrt(max(0.,1.-axial*axial)));
    float chaseMask=body*smoothstep(.16,.92,projectedFacing);
    float feather=mix(sideMask,max(chaseMask,rearMask),smoothstep(.76,.98,axial));
    if(feather<.001)discard;
    float power=mix(.85,4.1,flow.y)*screenScale*feather;
    float a=wake*2.6+engine*1.9+localPoint.y*2.7;
    float b=wake*1.65+engine*.7+localPoint.x*3.2;
    vec2 bend=vec2(sin(a)+.42*sin(b),.72*cos(b)+.37*sin(a*1.32))*power;
    // Bend continuously in screen space while sampling the actual terrain
    // resolution. The regular view and its depth texture retain nearest sampling.
    vec2 texel=1./backdropPixels;
    vec2 source=clamp(uv+bend/pixels,texel*.5,1.-texel*.5);
    vec2 grid=source*backdropPixels-.5;
    vec2 corner=(floor(grid)+.5)*texel, weight=fract(grid);
    vec4 original=texture2D(sceneColor,uv);
    vec4 row0=mix(behindWake(corner,original),behindWake(corner+vec2(texel.x,0.),original),weight.x);
    vec4 row1=mix(behindWake(corner+vec2(0.,texel.y),original),behindWake(corner+texel,original),weight.x);
    // Fade to the untouched nearest sample at a wave's zero crossing and rim.
    float coverage=feather*smoothstep(0.,.42,length(bend*backdropPixels/pixels));
    // Zero alpha keeps the scenery on the terrain pixel grid through the fade.
    gl_FragColor=vec4(mix(original.rgb,mix(row0.rgb,row1.rgb,weight.y),coverage),0.);
}
