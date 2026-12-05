uniform float age;
uniform float seed;
uniform float radius;
uniform vec3 origin;
varying vec2 q;
varying float wood;
varying float hue;
varying float flip;
varying float phase;
float toss(float k){
    vec3 p=fract(vec3(k,k+.43,k+1.4)*vec3(.1031,.1193,.13787));
    p+=dot(p,p.yzx+31.9);
    return fract((p.x+p.y)*p.z);
}
void main(){
    float id=position.z;q=position.xy;
    vec3 root=modelMatrix[3].xyz;
    float height=length(modelMatrix[1].xyz);
    hue=length(modelMatrix[2].xyz)-1.;
    float key=seed+mod(root.x*.17+root.z*.093,197.);
    float a=toss(key+id*5.+1.),b=toss(key+id*5.+2.),c=toss(key+id*5.+3.);
    float launch=id<4.?0.:a*.08;
    float t=max(0.,age-launch);
    float bustle=6.283*(a+age*(.70+.42*c));flip=sin(bustle);
    vec3 away=vec3(root.x-origin.x,0.,root.z-origin.z);
    float distanceToHit=length(away.xz);
    away=length(away)>.01?normalize(away):vec3(cos(key),0.,sin(key));
    vec3 crossWind=vec3(away.z,0.,-away.x);
    float kick=1.-.48*min(1.,distanceToHit/max(1.,radius));
    vec3 flightDir=normalize(away*(1.+b*.83)+crossWind*(2.*c-1.)*.88);
    vec3 local,stem;
    vec2 size;
    if(id<4.){
        wood=1.;
        float big=id<.5?1.:0.;
        float lengthOfWood=height*mix(.075+.10*a,.26,big);
        float bend=(.13+.35*a)+t*(1.9+3.1*c);
        local=flightDir*(1.+b*1.7+t*(6.+8.*b)*kick);
        local.y=height*(.38+.26*c)+t*(7.+9.*a)*kick-11.8*t*t;
        stem=(flightDir*sin(bend)+vec3(0.,cos(bend),0.))*lengthOfWood;
        size=vec2(.30+.30*b+big*.43,.20);
    }else{
        wood=0.;
        float angle=a*6.283,expansion=1.-exp(-2.1*t);
        float initialRadius=height*(hue>1.5?.088:.17)*sqrt(c);
        local=vec3(cos(angle)*initialRadius,height*(.43+.43*b),sin(angle)*initialRadius);
        local+=flightDir*(5.+15.*b)*kick*expansion+crossWind*sin(bustle)*(.40+1.57*t);
        local.y+=t*(4.+10.*c)*kick-(3.55+2.6*a)*t*t;
        local+=away*t*2.7;
        float flutter=bustle*1.71+.72*sin(t*4.+b);
        stem=vec3(cos(flutter),sin(flutter),sin(flutter*.64+c*4.7))*(.6+1.2*b);
        size=vec2((hue>1.5?.70:1.)*(.60+.98*c)*(.56+.44*abs(flip)),.49+.44*b);
    }
    phase=t;
    vec4 mv=viewMatrix*vec4(root+local,1.);
    vec2 axis=(mat3(viewMatrix)*stem).xy;
    float len=length(axis);
    vec2 dir=len>.0005?axis/max(.0005,len):vec2(0.,1.);
    vec2 lateral=vec2(dir.y,-dir.x);
    if(local.y<.16||age<launch||t>3.4)size=vec2(0.);
    if(size.x>0.)mv.xy+=position.x*size.x*lateral+position.y*(size.y+len)*dir;
    gl_Position=projectionMatrix*mv;
}
