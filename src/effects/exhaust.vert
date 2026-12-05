uniform vec2 flow;
uniform float engine;
varying vec4 clipPoint;
varying vec3 localPoint;
varying vec3 viewNormal;
varying vec3 toEye;
varying vec3 wakeAxis;
varying float wake;
void main(){
    float t=position.z;
    // Normal flight reaches full wake length before the afterburner adds intensity.
    float length=mix(4.0,15.4,smoothstep(0.,.34,flow.y));
    float width=mix(.76,1.78,flow.y);
    vec3 p=vec3(position.xy*width,t*length);
    wake=p.z-2.0*flow.x;
    // The far end of a wake wanders gently as each packet of hot air passes.
    p.x+=t*t*width*.27*sin(wake+engine);
    p.y+=t*t*width*(.22+.19*sin(wake*.9+engine*2.));
    vec4 eye=modelViewMatrix*vec4(p,1.);
    clipPoint=projectionMatrix*eye;gl_Position=clipPoint;
    localPoint=position;
    viewNormal=normalMatrix*vec3(normal.xy/width,normal.z/length);
    wakeAxis=normalize(mat3(modelViewMatrix)*vec3(0.,0.,1.));
    toEye=-eye.xyz;
}
