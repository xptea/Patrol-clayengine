uniform float rock;
varying vec2 q;
varying float kind;
varying float phase;
varying float variation;
varying float rank;
float orderAt(vec2 p){
    vec2 a=mod(floor(p),2.),b=mod(floor(p*.5),2.);
    return (4.*mod(2.*a.x+3.*a.y+2.*a.x*a.y,4.)+mod(2.*b.x+3.*b.y+2.*b.x*b.y,4.)+.5)/16.;
}
void main(){
    float a=atan(q.y,q.x),s=variation,r=rank;
    float order=orderAt(gl_FragCoord.xy),lit=length(q-vec2(-.4,.52))+(order-.5)*.10;
    vec3 c;
    if(kind>6.5){
        float rim=.86+.077*sin(a*5.+s*8.)+.046*cos(a*9.-r*12.);
        if(length(q)>rim || order<.19+.16*phase)discard;
        c=lit<.74?vec3(.89,.94,.88):lit<1.05?vec3(.69,.85,.85):vec3(.54,.75,.81);
    }else if(kind>5.5){
        if(abs(q.x*q.y)>.048+(.37-length(q))*.12 || length(q)>1.)discard;
        c=vec3(1.,.971,.81);
    }else if(kind>4.5){
        vec2 uv=vec2(q.x*(1.+.25*q.y),q.y);
        if(dot(uv,uv)>.90 || (phase>1.8 && order<(phase-1.8)*.26))discard;
        c=lit<.7?vec3(1.,.976,.87):lit<1.15?vec3(.82,.94,.90):vec3(.53,.79,.85);
    }else if(kind>3.5){
        float yy=q.y*.5+.5;
        float wobble=.13*sin(yy*8.+s*7.)+.07*sin(yy*16.+r*11.);
        float x=q.x-wobble;
        float taper=.91-.44*yy+.13*sin(yy*15.+s*6.);
        taper*=min(1.,sqrt(max(0.,1.-q.y*q.y))*1.87);
        if(abs(x)>taper || (phase>.7 && yy<.37 && order<min(.8,(phase-.7)*.74)))discard;
        float face=x/taper+.10*sin(yy*22.+s*5.)+(order-.5)*.12;
        c=face<-.37?vec3(.99,.976,.84):face<.17?vec3(.84,.94,.88):
          face<.62?vec3(.58,.82,.85):vec3(.37,.65,.76);
        if(yy>.81 && order>.35)c=vec3(.99,.97,.87);
    }else if(kind>2.5){
        if(abs(q.x)*.92+abs(q.y)*.66>1.)discard;
        c=phase<.8?vec3(1.,.88,.49):vec3(.93,.46,.22);
    }else if(kind>1.5){
        if(max(abs(q.x+.20*q.y),abs(q.y))>.82 || q.x-q.y>1.12 || q.y-q.x>1.40)discard;
        c=q.x+.7*q.y<.04?vec3(.64,.51,.46):q.x>.38?vec3(.35,.29,.35):vec3(.46,.37,.39);
    }else{
        float rim=.86+.077*sin(a*(4.+floor(r*3.))+s*16.)+.043*cos(a*11.-r*19.);
        if(length(q)>rim)discard;
        lit+=.105*sin(a*4.+r*13.)+.033*sin(a*12.+s*22.);
        if(kind>.5){
            if(order<.08+max(0.,phase-.9)*.16)discard;
            vec3 dust=lit<.70?vec3(.83,.67,.49):lit<1.05?vec3(.68,.53,.43):vec3(.51,.40,.39);
            vec3 grit=lit<.70?vec3(.76,.68,.65):lit<1.05?vec3(.59,.52,.55):vec3(.44,.39,.46);
            c=rock>.46?grit:dust;
        }else{
            float cool=phase/(.65+1.03*s);
            if(cool<.96){
                float f=lit+cool*.26;
                c=f<.63?vec3(1.,.97,.73):f<.95?vec3(1.,.82,.39):f<1.26?vec3(1.,.49,.20):vec3(.72,.25,.18);
            }else if(cool<1.58){
                c=lit<.69?vec3(1.,.67,.32):lit<1.02?vec3(.88,.39,.22):lit<1.31?vec3(.58,.32,.30):vec3(.35,.26,.31);
            }else{
                c=lit<.72?vec3(.65,.57,.58):lit<1.03?vec3(.54,.47,.52):lit<1.34?vec3(.42,.38,.45):vec3(.32,.30,.37);
                if(order<max(0.,phase-2.)*.16)discard;
            }
        }
    }
    gl_FragColor=vec4(pow(c,vec3(2.2)),1.);
    #include <colorspace_fragment>
}
