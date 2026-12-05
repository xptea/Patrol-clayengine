varying vec2 q;
varying float medium;
varying float fleck;
varying float elapsed;
void main(){
    if(abs(q.x+.16*q.y)+.76*abs(q.y)>1.12)discard;
    bool light=q.x+.28*q.y<.18;
    vec3 color;
    if(medium>5.5)color=light?vec3(1.,.96,.75):vec3(1.,.60,.23);
    else if(medium>1.5){
        if(fleck<3.)color=light?vec3(.83,.64,.40):vec3(.43,.30,.28);
        else {color=medium>4.5?vec3(.38,.49,.36):medium>3.5?vec3(.96,.73,.36):
                    medium>2.5?vec3(.92,.53,.30):vec3(.78,.34,.30);
              if(!light)color*=.68;}
    }else if(medium>.5)color=light?vec3(.98,.97,.85):vec3(.64,.83,.86);
    else if(fleck<.5)color=vec3(1.,.93,.63);
    else color=light?vec3(.83,.69,.52):vec3(.58,.45,.41);
    if(elapsed>.76 && mod(floor(gl_FragCoord.x)+3.*floor(gl_FragCoord.y),4.)<(elapsed-.76)*6.)discard;
    gl_FragColor=vec4(pow(color,vec3(2.2)),1.);
    #include <colorspace_fragment>
}
