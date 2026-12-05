import { BufferGeometry, DoubleSide, Float32BufferAttribute, Mesh, ShaderMaterial } from "three";

const material=new ShaderMaterial({
    side:DoubleSide,
    vertexShader:`varying vec3 glassNormal;varying vec3 toEye;
        void main(){
            vec4 world=modelMatrix*vec4(position,1.);
            glassNormal=mat3(modelMatrix)*normal;toEye=cameraPosition-world.xyz;
            gl_Position=projectionMatrix*viewMatrix*world;
        }`,
    fragmentShader:`varying vec3 glassNormal;varying vec3 toEye;
        void main(){
            vec3 n=normalize(glassNormal),v=normalize(toEye),r=reflect(-v,n);
            float sky=smoothstep(-.4,.8,r.y),rim=pow(1.-clamp(dot(n,v),0.,1.),3.);
            vec3 tint=mix(vec3(.042,.025,.033),vec3(.29,.105,.025),sky);
            tint=mix(tint,vec3(.17,.135,.15),rim*.62);
            float light=max(dot(r,normalize(vec3(-.48,.77,.32))),0.);
            float streak=1.-smoothstep(.015,.057,abs(r.y+.18*r.z-.15));
            float horizon=streak*(.05+.92*pow(max(.5+.5*r.x,0.),3.));
            gl_FragColor=vec4(tint+vec3(.66,.32,.075)*pow(light,7.)
                +vec3(.98,.74,.45)*(horizon+.92*pow(light,90.)),1.);
            #include <colorspace_fragment>
        }`
});

export function canopyGlazing(positions:number[],indices:number[]):Mesh {
    const geometry=new BufferGeometry();
    geometry.setAttribute("position",new Float32BufferAttribute(positions,3));
    geometry.setIndex(indices);geometry.computeVertexNormals();
    return new Mesh(geometry,material);
}
