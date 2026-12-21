import * as THREE from "../../../lib/three.module.js";
import { getQuality, getRenderSize } from "./quality.js";
const POST_VERTEX = "varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position,1.0);}";
const POST_FRAGMENT = "uniform sampler2D tDiffuse; uniform float uAmount; uniform float uTime; varying vec2 vUv; float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);} void main(){vec4 c=texture2D(tDiffuse,vUv); vec3 col=c.rgb; float vig=1.0-smoothstep(0.22,0.82,length((vUv-0.5)*vec2(1.0,1.12))); col*=mix(0.70,1.0,vig*uAmount); col.r*=1.025; col.g*=0.99; col.b*=0.94; float grain=(hash(vUv*vec2(1280.0,720.0)+uTime)-0.5)*0.025*uAmount; col+=grain; gl_FragColor=vec4(col,1.0);\n#include <colorspace_fragment>\n}";
function makeSkyEnvironment(renderer) {
  const w=128,h=64,data=new Uint8Array(w*h*4);
  for(let y=0;y<h;y++){const t=y/(h-1);const top=[65,77,78],mid=[112,119,108],bottom=[38,43,38];const k=t<0.58?t/0.58:(t-0.58)/0.42;const a=t<0.58?top:mid,b=t<0.58?mid:bottom;for(let x=0;x<w;x++){const i=(y*w+x)*4;data[i]=Math.round(a[0]+(b[0]-a[0])*k);data[i+1]=Math.round(a[1]+(b[1]-a[1])*k);data[i+2]=Math.round(a[2]+(b[2]-a[2])*k);data[i+3]=255;}}
  const tex=new THREE.DataTexture(data,w,h,THREE.RGBAFormat);tex.mapping=THREE.EquirectangularReflectionMapping;tex.colorSpace=THREE.SRGBColorSpace;tex.needsUpdate=true;
  const pmrem=new THREE.PMREMGenerator(renderer);pmrem.compileEquirectangularShader();const env=pmrem.fromEquirectangular(tex).texture;pmrem.dispose();return {background:tex,environment:env,dispose:()=>{tex.dispose();env.dispose();}};
}
export function createRenderer(canvas,presetId="low",pixelRatioSetting=1) {
  const quality=getQuality(presetId);
  const renderer=new THREE.WebGLRenderer({canvas,context:canvas.getContext("webgl2",{alpha:false,antialias:quality.antialias,powerPreference:"low-power"}),antialias:quality.antialias,alpha:false,depth:true,stencil:false,powerPreference:"low-power",preserveDrawingBuffer:false});
  renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
  renderer.shadowMap.enabled=quality.shadows;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.info.autoReset=false;
  const sky=makeSkyEnvironment(renderer);
  // Allocate the full-screen post pipeline only on High; Low/Medium render directly.
  const postScene=quality.postEffects?new THREE.Scene():null;
  const postCamera=quality.postEffects?new THREE.OrthographicCamera(-1,1,1,-1,0,1):null;
  const postMaterial=quality.postEffects?new THREE.ShaderMaterial({uniforms:{tDiffuse:{value:null},uAmount:{value:quality.postAmount},uTime:{value:0}},vertexShader:POST_VERTEX,fragmentShader:POST_FRAGMENT,depthTest:false,depthWrite:false,toneMapped:false}):null;
  const quad=quality.postEffects?new THREE.Mesh(new THREE.PlaneGeometry(2,2),postMaterial):null;
  if(quad)postScene.add(quad);
  const target=quality.postEffects?new THREE.WebGLRenderTarget(1,1,{depthBuffer:true,stencilBuffer:false}):null;
  if(target)target.texture.colorSpace=THREE.SRGBColorSpace;
  function resize(){
    const w=window.innerWidth,h=window.innerHeight;
    const dpr=window.devicePixelRatio||1;
    const size=getRenderSize(w,h,presetId,dpr,pixelRatioSetting);
    renderer.setPixelRatio(1);
    renderer.setSize(size.width,size.height,false);
    canvas.style.width=w+"px";canvas.style.height=h+"px";
    if(target)target.setSize(size.width,size.height);
    return size;
  }
  function render(scene,camera,time){
    renderer.info.reset();
    if(!quality.postEffects||!target||!postMaterial){
      renderer.setRenderTarget(null);renderer.clear();renderer.render(scene,camera);return;
    }
    postMaterial.uniforms.uTime.value=time*0.001;
    renderer.setRenderTarget(target);renderer.clear();renderer.render(scene,camera);
    renderer.setRenderTarget(null);postMaterial.uniforms.tDiffuse.value=target.texture;
    renderer.render(postScene,postCamera);
  }
  let size=resize();
  function onResize(){size=resize();return size;}
  return {renderer,quality,sky,resize:onResize,render,dispose(){if(target)target.dispose();if(quad)quad.geometry.dispose();if(postMaterial)postMaterial.dispose();renderer.dispose();sky.dispose();},getSize:()=>size};
}
