varying vec2 q;
varying float medium;
varying float fleck;
varying float elapsed;
void main(){
    q=position.xy;
    float id=position.z;
    vec3 contact=modelMatrix[3].xyz;
    vec3 n=normalize(modelMatrix[1].xyz);
    vec3 along=normalize(modelMatrix[0].xyz), across=normalize(modelMatrix[2].xyz);
    medium=floor(length(modelMatrix[0].xyz)-.5);
    float t=length(modelMatrix[1].xyz)-1.;
    float salt=(length(modelMatrix[2].xyz)-1.)*6.28;
    float r=fract(sin(id*31.7+salt*5.2+3.3)*3852.24),a=id*2.39996+salt;
    vec3 tangent=along*cos(a)+across*sin(a);
    bool wet=medium>.5&&medium<1.5, timber=medium>1.5&&medium<5.5, metal=medium>5.5;
    float speed=metal?12.+18.*r:wet?5.+8.*r:timber?4.+11.*r:3.+5.*r;
    vec3 vel=tangent*speed+n*((wet?14.:timber?8.:7.)+(wet?15.:10.)*r);
    vec3 offset=vel*t-vec3(0.,(wet?27.:timber?12.:24.)*t*t,0.);
    float width=metal?(.25+.34*r)*max(0.,1.-t/.22):wet?.16+.38*r:timber?.4+.65*r:.25+.62*r;
    float lengthFactor=wet?.070:timber&&id<3.?.11:.027;
    vec2 tilt=(mat3(viewMatrix)*(vel-vec3(0.,t*(wet?54.:24.),0.))*lengthFactor).xy;
    if(timber)tilt+=vec2(sin(a+t*9.),cos(a+t*9.))*.55;
    if(id<.5&&!timber){
        offset=n*.3;width=(wet?2.1:1.9)*max(0.,1.-t/.14);tilt=vec2(0.);
    }
    float tall=length(tilt);
    vec2 dir=tall>.0001?tilt/max(.0001,tall):vec2(0.,1.);
    vec4 mv=viewMatrix*vec4(contact+offset,1.);
    if((timber||dot(offset,n)>=-.12)&&width>0.)
        mv.xy+=vec2(dir.y,-dir.x)*q.x*width+dir*q.y*(width+tall);
    gl_Position=projectionMatrix*mv;fleck=id;elapsed=t;
}
