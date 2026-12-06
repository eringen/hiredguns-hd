import {formatLevel} from './level.mjs';
import {environmentEditor} from './environment-editor.mjs';
import * as THREE from 'three';

export async function textureEditor({materials,mapId,mapDocument,scene,renderer,getCamera}){
  const panel=document.createElement('aside');panel.id='texture-editor';
  panel.innerHTML=`<h2>Surface editor</h2><small>Level ${mapId} · changes are a preview until exported</small>
  <label>Surface <select id="te-surface"></select></label>
  <label>Layer <select id="te-layer"><option value="base">Base material</option><option value="overlay">Overlay / effect</option></select></label>
  <label>Texture channel <select id="te-channel"><option value="color">Colour / transparent decal</option><option value="normal">Normal (OpenGL)</option><option value="roughness">Roughness</option></select></label>
  <input id="te-image" type="file" accept="image/png,image/jpeg,image/webp">
  <label>Mapping <select id="te-mapping"><option value="world">Continuous across surfaces</option><option value="uv">Original UVs</option></select></label>
  <label>Texture width (cells) <input id="te-scale" type="number" min=".1" max="100" step=".1" value="3"></label>
  <label>Horizontal offset <input id="te-x" type="number" step=".1" value="0"></label>
  <label>Vertical offset <input id="te-y" type="number" step=".1" value="0"></label>
  <label>Rotation (degrees) <input id="te-angle" type="number" step="15" value="0"></label>
  <label>Overlay opacity <input id="te-opacity" type="range" min="0" max="1" step=".01" value=".5"></label>
  <label>Surface roughness <input id="te-rough" type="range" min="0" max="1" step=".01" value="1"></label>
  <button id="te-apply">Apply to HD game</button><button id="te-save">Save in browser</button><button id="te-export">Export map JSON</button>
  <label>Import project <input id="te-import" type="file" accept="application/json,.json"></label>
  <button id="te-reset">Reset selected surface</button><p id="te-message" role="status">Select a surface type or Shift-click a surface in the scene.</p>`;
  const style=document.createElement('style');style.textContent='#texture-editor{position:absolute;z-index:5;right:16px;top:16px;bottom:50px;overflow:auto;width:275px;padding:16px;background:#122029ee;border:1px solid #60756b;border-radius:8px}#texture-editor h2{margin:0 0 8px}#texture-editor input:not([type=range]),#texture-editor select{box-sizing:border-box;max-width:100%;width:100%;background:#293c40;color:white;border:1px solid #60756b;padding:6px}#texture-editor label{margin-top:9px}#texture-editor button{margin-right:5px}';document.head.append(style);document.body.append(panel);
  panel.addEventListener('keydown',e=>e.stopPropagation());panel.addEventListener('pointerdown',e=>e.stopPropagation());
  const $=id=>panel.querySelector('#te-'+id),message=text=>$('message').textContent=text;
  for(const name of Object.keys(materials))$('surface').add(new Option(name,name));
  const originals=new Map(Object.values(materials).map(m=>[m,{map:m.map,normalMap:m.normalMap,roughnessMap:m.roughnessMap,roughness:m.roughness,onBeforeCompile:m.onBeforeCompile,customProgramCacheKey:m.customProgramCacheKey}]));
  const loaded=new Map(),loader=new THREE.TextureLoader();
  let project=structuredClone(mapDocument.presentation?.project ?? {version:1,map:mapId,surfaces:{}});
  const db=await new Promise((resolve,reject)=>{const request=indexedDB.open('hiredguns-texture-editor',1);request.onupgradeneeded=()=>request.result.createObjectStore('projects');request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});
  const saved=await new Promise(resolve=>{const request=db.transaction('projects').objectStore('projects').get(mapId);request.onsuccess=()=>resolve(request.result);request.onerror=()=>resolve(null);});
  if(saved)project=saved;
  const defaults=()=>({scale:3,x:0,y:0,angle:0,mapping:'world',opacity:.5,textures:{}});
  function spec(){return project.surfaces[$('surface').value]??= {base:defaults(),overlay:defaults(),roughness:1};}
  async function texture(url,color){const key=url+color;if(!loaded.has(key)){const t=await loader.loadAsync(url);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=color?THREE.SRGBColorSpace:THREE.NoColorSpace;t.anisotropy=renderer.capabilities.getMaxAnisotropy();loaded.set(key,t);}return loaded.get(key);}
  let revision=0;
  async function apply(name){
    const s=project.surfaces[name],mat=materials[name],original=originals.get(mat);if(!s)return;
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
  function show(){const s=spec(),layer=s[$('layer').value];for(const key of ['scale','x','y','angle','opacity','mapping'])$(key).value=layer[key];$('rough').value=s.roughness;$('channel').disabled=$('layer').value==='overlay';if($('channel').disabled)$('channel').value='color';}
  for(const key of ['scale','x','y','angle','opacity','mapping','rough'])$(key).oninput=async()=>{const s=spec(),layer=s[$('layer').value];if(key==='rough')s.roughness=Number($(key).value);else layer[key]=key==='mapping'?$(key).value:Number($(key).value);if(!Number.isFinite(layer.scale)||layer.scale<=0)return;await apply($('surface').value);};
  $('surface').onchange=show;$('layer').onchange=show;
  const read=file=>new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.readAsDataURL(file);});
  $('image').onchange=async()=>{try{const file=$('image').files[0];if(!file)return;const name=$('surface').value,layer=$('layer').value,channel=$('channel').value;const s=spec();s[layer].textures[channel]=await read(file);await apply(name);message('Loaded '+file.name+' onto '+name+'.');}catch(e){message(e.message);}};
  $('save').onclick=()=>{const tx=db.transaction('projects','readwrite');tx.objectStore('projects').put(project,mapId);tx.oncomplete=()=>message('Saved this level in this browser.');tx.onerror=()=>message('Save failed: '+tx.error.message);};
  $('apply').onclick=()=>{const tx=db.transaction('projects','readwrite'),store=tx.objectStore('projects');store.put(project,mapId);store.put(project,'applied:'+mapId);tx.oncomplete=()=>location.assign('./?map='+mapId+'&squad=0,1,2,3&editorPreview=1');tx.onerror=()=>message('Could not apply: '+tx.error.message);};
  $('export').onclick=()=>{const a=document.createElement('a'),url=URL.createObjectURL(new Blob([formatLevel({...mapDocument,presentation:{...mapDocument.presentation,project}})],{type:'application/json'}));a.href=url;a.download=mapId+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);message('Exported the map with its surface and environment settings.');};
  $('import').onchange=async()=>{try{const file=$('import').files[0];if(!file)return;const document=JSON.parse(await file.text());const value=document.presentation?.project??document;if(value.version!==1||value.map!==mapId||!value.surfaces)throw Error('Choose a version 1 project for this level.');for(const [name,s] of Object.entries(value.surfaces)){if(!materials[name]||!s.base||!s.overlay||![s.base,s.overlay].every(l=>Number.isFinite(l.scale)&&l.scale>0&&l.textures))throw Error('Invalid surface settings.');}if(value.glows && (!Array.isArray(value.glows)||value.glows.length>16||value.glows.some(g=>!Array.isArray(g.points)||g.points.length>300||g.points.some(p=>!Array.isArray(p.position)||!Array.isArray(p.normal)))))throw Error('Invalid glow data.');project=value;await environment.reload();for(const name of Object.keys(project.surfaces))await apply(name);show();message('Imported project. Save in browser to retain it.');}catch(e){message(e.message);}};
  $('reset').onclick=()=>{const name=$('surface').value,mat=materials[name];Object.assign(mat,originals.get(mat));mat.needsUpdate=true;delete project.surfaces[name];show();message('Restored '+name);};
  const ray=new THREE.Raycaster();renderer.domElement.addEventListener('pointerdown',e=>{if(panel.querySelector('#ee-paint')?.checked||!e.shiftKey)return;const r=renderer.domElement.getBoundingClientRect();ray.setFromCamera(new THREE.Vector2((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2),getCamera());const hit=ray.intersectObjects(scene.children,true).find(h=>h.object.isMesh);if(!hit)return;const mat=Array.isArray(hit.object.material)?hit.object.material[hit.face.materialIndex]:hit.object.material;const name=Object.keys(materials).find(n=>materials[n]===mat);if(name){$('surface').value=name;show();message('Selected '+name+'. Changes affect this surface type throughout the level.');}},true);
  const environment=environmentEditor({panel,scene,renderer,getCamera,getProject:()=>project,message});
  await environment.reload();
  for(const name of Object.keys(project.surfaces))if(materials[name])await apply(name);show();
  return environment;
}
