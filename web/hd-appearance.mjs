import * as THREE from 'three';
import {environmentEditor} from './environment-editor.mjs';
export async function applyAppearance({project,materials,scene,renderer,camera}){
const originals=new Map(Object.values(materials).map(m=>[m,{map:m.map,normalMap:m.normalMap,roughnessMap:m.roughnessMap,roughness:m.roughness,onBeforeCompile:m.onBeforeCompile}]));
const loaded=new Map(),loader=new THREE.TextureLoader();
  async function texture(url,color){const key=url+color;if(!loaded.has(key)){const t=await loader.loadAsync(url);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=color?THREE.SRGBColorSpace:THREE.NoColorSpace;t.anisotropy=renderer.capabilities.getMaxAnisotropy();loaded.set(key,t);}return loaded.get(key);}
  let revision=0;
  async function apply(name){
    const s=project.surfaces[name],mat=materials[name];if(!s||!mat)return;const original=originals.get(mat);
    const maps=await Promise.all(['color','normal','roughness'].map((key)=>s.base.textures[key]?texture(s.base.textures[key],key==='color'):null));
    mat.map=maps[0]??original.map;mat.normalMap=maps[1]??original.normalMap;mat.roughnessMap=maps[2]??original.roughnessMap;mat.roughness=s.roughness;
    const overlay=s.overlay.textures.color?await texture(s.overlay.textures.color,true):null;
    const shaderLayer=(layer)=>new THREE.Vector4(1/layer.scale,layer.x,layer.y,layer.angle*Math.PI/180);
    mat.onBeforeCompile=shader=>{
      original.onBeforeCompile.call(mat,shader);
      shader.uniforms.teBase={value:shaderLayer(s.base)};shader.uniforms.teOverlay={value:shaderLayer(s.overlay)};
      shader.uniforms.teOpacity={value:s.overlay.opacity};shader.uniforms.teDecal={value:overlay};
      shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
uniform vec4 teBase;uniform vec4 teOverlay;varying vec2 teOverlayUv;
vec2 teAlign(vec2 p,vec4 t){float c=cos(t.w),s=sin(t.w);return mat2(c,-s,s,c)*(p*t.x)+t.yz;}`);
      shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
vec3 teWorld=(modelMatrix*vec4(position,1.)).xyz;
vec3 teNormal=abs(mat3(modelMatrix)*normal);
vec2 teSurface=teNormal.y>=max(teNormal.x,teNormal.z)?teWorld.xz:teNormal.x>teNormal.z?teWorld.zy:teWorld.xy;
vec2 teUv=teAlign(${s.base.mapping==='world'?'teSurface':'uv'},teBase);
#ifdef USE_MAP
vMapUv=teUv;
#endif
#ifdef USE_NORMALMAP
vNormalMapUv=teUv;
#endif
#ifdef USE_ROUGHNESSMAP
vRoughnessMapUv=teUv;
#endif
teOverlayUv=teAlign(${s.overlay.mapping==='world'?'teSurface':'uv'},teOverlay);`);
      if(overlay){shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 teOverlayUv;uniform sampler2D teDecal;uniform float teOpacity;');shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\nvec4 teLayer=texture2D(teDecal,teOverlayUv);diffuseColor.rgb=mix(diffuseColor.rgb,teLayer.rgb,teLayer.a*teOpacity);');}
    };
    const version=++revision;mat.customProgramCacheKey=()=> 'editor-'+name+'-'+version;mat.needsUpdate=true;
  }

for(const name of Object.keys(project.surfaces))await apply(name);
const panel=document.createElement('div');
const environment=environmentEditor({panel,scene,renderer,getCamera:()=>camera,getProject:()=>project,message:()=>{}});
await environment.reload();return environment;
}
export async function appliedAppearance(map){
return new Promise(resolve=>{const request=indexedDB.open('hiredguns-texture-editor',1);request.onupgradeneeded=()=>request.result.createObjectStore('projects');request.onerror=()=>resolve(null);request.onsuccess=()=>{const db=request.result,r=db.transaction('projects').objectStore('projects').get('applied:'+map);r.onsuccess=()=>{resolve(r.result??null);db.close();};r.onerror=()=>{resolve(null);db.close();};};});
}
