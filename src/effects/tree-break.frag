varying vec2 q;
varying float wood;
varying float hue;
varying float flip;
varying float phase;
void main(){
    vec3 c;
    if(wood>.5){
        if(abs(q.x)>.93-.24*q.y||q.y<-.91+.16*q.x||q.y>.90+.25*q.x)discard;
        c=q.y>.62+.25*q.x?vec3(.91,.74,.48):q.x<-.24?vec3(.62,.43,.31):vec3(.39,.29,.30);
    }else{
        if(abs(q.x+.18*q.y)+.65*abs(q.y)>1.06||q.x-q.y>1.44)discard;
        c=hue>1.5?vec3(.36,.43,.31):hue>.69?vec3(.94,.78,.39):hue>.58?vec3(.96,.67,.29):
            hue>.38?vec3(.89,.49,.28):vec3(.77,.32,.28);
        if(q.x+.28*q.y>.12 || flip<-.32)c*=vec3(.72,.69,.74);
        if(phase>2.3 && mod(floor(gl_FragCoord.x)+floor(gl_FragCoord.y)*3.,4.)<(phase-2.3)*2.)discard;
    }
    gl_FragColor=vec4(pow(c,vec3(2.2)),1.);
    #include <colorspace_fragment>
}
