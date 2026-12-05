import { DataTexture, LinearFilter, NearestFilter, RGBAFormat, UnsignedByteType } from "three";

function particleBrush():DataTexture {
    const n=16,data=new Uint8Array(n*n*4);
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
        const dx=(x-7.5)/8,dy=(y-7.5)/8;
        const rim=.9+.055*Math.cos(5*Math.atan2(dy,dx));
        const alpha=dx*dx+dy*dy<rim*rim?255:0;
        const light=dx*.45+dy;
        const tone=light<-.1?255:light<.56?230:194;
        const k=(y*n+x)*4;data[k]=tone;data[k+1]=tone;data[k+2]=tone;data[k+3]=alpha;
    }
    const texture=new DataTexture(data,n,n,RGBAFormat,UnsignedByteType);
    texture.magFilter=NearestFilter;texture.minFilter=NearestFilter;texture.needsUpdate=true;
    return texture;
}
export const brush=particleBrush();

function exhaustBrush():DataTexture {
    const n=32,data=new Uint8Array(n*n*4);
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
        const dx=(x+.5)*2/n-1,dy=(y+.5)*2/n-1;
        const edge=1+.07*Math.sin(3*Math.atan2(dy,dx));
        const density=Math.max(0,1-Math.hypot(dx,dy)/edge);
        const k=(y*n+x)*4;
        data[k]=255;data[k+1]=255;data[k+2]=255;
        data[k+3]=Math.round(255*density*density*(3-2*density));
    }
    const texture=new DataTexture(data,n,n,RGBAFormat,UnsignedByteType);
    texture.magFilter=LinearFilter;texture.minFilter=LinearFilter;texture.needsUpdate=true;
    return texture;
}
export const exhaustPuff=exhaustBrush();
