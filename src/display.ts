import {
    DepthTexture, DoubleSide, FloatType, LinearFilter, Mesh, NearestFilter,
    NoToneMapping, PerspectiveCamera, PlaneGeometry, ShaderMaterial, Vector2, WebGLRenderTarget
} from "three";
import { renderer, scene } from "clay";
import { camera } from "./cameras";
import { setInkResolution } from "./airframe";
import { installExhaustShimmer } from "./exhaust-shimmer";
import { landscapeSampleScale } from "./world";

renderer.samples = 0;
renderer.fxaa.enabled = false;
renderer.smaa.enabled = false;
renderer.shadowMap.enabled = false;
renderer.toneMapping = NoToneMapping;
renderer.pixelRatio = window.devicePixelRatio;

// The landscape carries exact sample depths into the aircraft pass. At full
// quality both passes share the same 2×2 subpixel grid.
const worldDepth = new DepthTexture(608, 342, FloatType);
worldDepth.minFilter = NearestFilter;
worldDepth.magFilter = NearestFilter;
const landscape = new WebGLRenderTarget(608, 342, { depthTexture: worldDepth });
landscape.texture.minFilter = NearestFilter;
landscape.texture.magFilter = NearestFilter;

const composite = new WebGLRenderTarget(1216, 684);
composite.texture.minFilter = LinearFilter;
composite.texture.magFilter = LinearFilter;

const quad = new PlaneGeometry(2, 2);
const backing = new Mesh(quad, new ShaderMaterial({
    side: DoubleSide, depthTest: true, depthWrite: true,
    uniforms: { landscapeMap: { value: landscape.texture }, landscapeDepth: { value: worldDepth } },
    vertexShader: `varying vec2 sampleUv;
        void main() {
            sampleUv = vec2(position.x, -position.y) * 0.5 + 0.5;
            gl_Position = vec4(position.xy, 0.0001, 1.0);
        }`,
    fragmentShader: `varying vec2 sampleUv;
        uniform sampler2D landscapeMap;
        uniform sampler2D landscapeDepth;
        void main() {
            gl_FragDepth = texture2D(landscapeDepth, sampleUv).r;
            gl_FragColor = vec4(texture2D(landscapeMap, sampleUv).rgb, 0.0);
        }`
}));
backing.name = "Terrain color and depth";
backing.frustumCulled = false;
backing.renderOrder = -100;
backing.layers.set(2);
scene.add(backing);

const presentCamera = new PerspectiveCamera(50);
presentCamera.layers.set(3);
scene.add(presentCamera);
renderer.camera = presentCamera;

const logicalSize = { value: new Vector2(608, 342) };
const backdropPixels = new Vector2(608, 342);
installExhaustShimmer(landscape.texture, worldDepth, logicalSize.value, backdropPixels);
const cropOrigin = { value: new Vector2(0, 0) };
const visibleSize = { value: new Vector2(608, 342) };
const pixelFootprint = { value: new Vector2(1, 1) };
const integerScale = { value: 1 };
const screenQuad = new Mesh(quad, new ShaderMaterial({
    uniforms: { frameMap: { value: composite.texture }, logicalSize, cropOrigin, visibleSize, pixelFootprint, integerScale, terrainSamples: landscapeSampleScale },
    depthTest: false, depthWrite: false,
    vertexShader: `varying vec2 screenUv;
        void main() {
            screenUv = position.xy * 0.5 + 0.5;
            gl_Position = vec4(position.xy, 0.0, 1.0);
        }`,
    fragmentShader: `uniform sampler2D frameMap;
        uniform vec2 logicalSize, cropOrigin, visibleSize, pixelFootprint;
        uniform float integerScale, terrainSamples;
        varying vec2 screenUv;
        vec4 resolvedPixel(vec2 cell) {
            vec2 uv=(cell+.5)/logicalSize;
            vec4 center=texture2D(frameMap,uv);
            vec2 pitch=1./logicalSize;
            if(terrainSamples>1.5) {
                // The composite can have an odd number of texels per art pixel.
                // Resolve the four terrain quadrants explicitly on that grid.
                vec2 q=.25*pitch;
                return .25*(texture2D(frameMap,uv-q)+texture2D(frameMap,uv+q)+
                    texture2D(frameMap,uv+vec2(q.x,-q.y))+texture2D(frameMap,uv+vec2(-q.x,q.y)));
            }
            // At reduced resolution, smooth stair steps across diagonal edges.
            vec3 left=texture2D(frameMap,uv-vec2(pitch.x,0.)).rgb;
            vec3 right=texture2D(frameMap,uv+vec2(pitch.x,0.)).rgb;
            vec3 up=texture2D(frameMap,uv+vec2(0.,pitch.y)).rgb;
            vec3 down=texture2D(frameMap,uv-vec2(0.,pitch.y)).rgb;
            vec3 luma=vec3(.2126,.7152,.0722);
            float across=abs(dot(right-left,luma)), along=abs(dot(up-down,luma));
            float corner=min(across,along);
            center.rgb=mix(center.rgb,.25*(left+right+up+down),.55*smoothstep(.025,.12,corner));
            return center;
        }
        void main() {
            vec2 source = cropOrigin + screenUv * visibleSize;
            vec2 cell = floor(source);
            vec4 result = resolvedPixel(cell);
            if (integerScale < 0.5) {
                // A physical pixel can straddle two or four enlarged pixel cells.
                // Use their overlap areas, keeping each cell interior uniform.
                vec2 fraction = fract(source);
                vec2 overlap = max(vec2(0.0), 0.5 - min(fraction, 1.0 - fraction) / pixelFootprint);
                vec2 side = sign(fraction - 0.5);
                if (overlap.x > 0.0) {
                    result = mix(result, resolvedPixel(cell + vec2(side.x, 0.0)), overlap.x);
                }
                if (overlap.y > 0.0) {
                    vec4 row = resolvedPixel(cell + vec2(0.0, side.y));
                    if (overlap.x > 0.0) row = mix(row, resolvedPixel(cell + side), overlap.x);
                    result = mix(result, row, overlap.y);
                }
            }
            // Geometry coverage uses the finer buffer where it meets the landscape.
            vec4 detail = texture2D(frameMap, source / logicalSize);
            if (max(result.a, detail.a) > 0.005) {
                vec2 uv=source/logicalSize, q=.25*pixelFootprint/logicalSize;
                result.rgb=.25*(texture2D(frameMap,uv+q).rgb+texture2D(frameMap,uv-q).rgb+
                    texture2D(frameMap,uv+vec2(q.x,-q.y)).rgb+texture2D(frameMap,uv+vec2(-q.x,q.y)).rgb);
            }
            gl_FragColor = vec4(result.rgb, 1.0);
            #include <colorspace_fragment>
        }`
}));
screenQuad.frustumCulled = false;
screenQuad.layers.set(3);
scene.add(screenQuad);

// On the first step down, keep the art grid and give up extra coverage samples.
const heights = [342, 342, 288, 240, 200, 168];
let level = 0, frames = 0;
let slow = 0, fast = 0;
let previousWidth = 0, previousHeight = 0, previousLevel = -1;

function sizeTargets(): void {
    const dpr = window.devicePixelRatio;
    const displayW = Math.max(1, Math.round(window.innerWidth * dpr));
    const displayH = Math.max(1, Math.round(window.innerHeight * dpr));
    if (displayW === previousWidth && displayH === previousHeight && level === previousLevel) return;
    previousWidth = displayW;
    previousHeight = displayH;
    previousLevel = level;
    renderer.pixelRatio = dpr;

    const desiredHeight = Math.min(heights[level], displayH);
    const magnification = Math.max(1, Math.round(displayH / desiredHeight));
    const snappedHeight = Math.ceil(displayH / magnification);
    const snap = Math.abs(snappedHeight - desiredHeight) <= desiredHeight * 0.12;
    const h = snap ? snappedHeight : desiredHeight;
    const w = snap ? Math.ceil(displayW / magnification) : Math.max(1, Math.round(h * displayW / displayH));
    const visibleW = snap ? displayW / magnification : w;
    const visibleH = snap ? displayH / magnification : h;
    const cropX = snap ? Math.floor((w * magnification - displayW) * 0.5) / magnification : 0;
    const cropY = snap ? Math.floor((h * magnification - displayH) * 0.5) / magnification : 0;

    logicalSize.value.set(w, h);
    cropOrigin.value.set(cropX, cropY);
    visibleSize.value.set(visibleW, visibleH);
    pixelFootprint.value.set(visibleW / displayW, visibleH / displayH);
    integerScale.value = snap ? 1 : 0;
    const scale = level === 0 ? 2 : 1;
    landscapeSampleScale.value = scale;
    backdropPixels.set(w * scale, h * scale);
    if (backdropPixels.x !== landscape.width || backdropPixels.y !== landscape.height)
        landscape.setSize(backdropPixels.x, backdropPixels.y);
    // Keep aircraft silhouettes finely sampled even when the landscape drops
    // a quality level. Bound the geometry buffer independently on large screens.
    const geometryScale = Math.min(1440/h, Math.max(3,displayH/h));
    const gw = Math.round(w*geometryScale), gh = Math.round(h*geometryScale);
    if (gw !== composite.width || gh !== composite.height) composite.setSize(gw,gh);
    setInkResolution(w*1.35, h*1.35);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
}

export function presentFrame(dt: number, ready: boolean): void {
    frames++;
    if (ready && frames > 90) {
        const budget = level === 0 ? 0.021 : 0.027;
        slow = dt > budget ? slow + Math.min(dt, 0.06) : Math.max(0, slow - dt * 0.7);
        fast = dt < (level === 1 ? 0.014 : 0.0185) ? fast + dt : 0;
        if (slow > (level === 0 ? 0.5 : 1) && level < heights.length - 1) { level++; slow = 0; fast = 0; }
        else if (fast > 15 && level > 0) { level--; fast = 0; slow = 0; }
    }
    sizeTargets();

    camera.layers.set(1);
    renderer.setRenderTarget(landscape);
    renderer.render(scene, camera);

    camera.layers.set(0);
    camera.layers.enable(2);
    renderer.setRenderTarget(composite);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
}
