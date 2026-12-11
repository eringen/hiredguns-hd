import * as THREE from 'three';
import {cellKey,cellPosition,faces} from './level-design.mjs';

// Resolve ordered assignments once, shared by the editor and the HD renderer.
export async function designSurfaces(level,materials,renderer){
  const d=level.design??{},byCell=new Map(),names=new Map();
  for(const [name,material] of Object.entries(materials)){if(!names.has(material))names.set(material,new Set());names.get(material).add(name);}
  for(const a of d.surfaces??[]){
    const cells=a.group?d.groups[a.group].cells:a.cells;
    const origin=[0,1,2].map(i=>Math.min(...cells.map(c=>c[i])));
    const span=[0,1,2].map(i=>Math.max(...cells.map(c=>c[i]))-origin[i]+1);
    for(const c of cells){const k=cellKey(level,c);if(!byCell.has(k))byCell.set(k,[]);byCell.get(k).push({...a,origin,span});}
  }
  const loader=new THREE.TextureLoader(),textures=new Map(),cache=new Map(),bindings=[];
  await Promise.all(Object.values(d.materials??{}).flatMap(m=>['url','normal','roughnessMap'].filter(k=>m[k]).map(async channel=>{
    const key=channel+':'+m[channel];if(textures.has(key))return;
    textures.set(key,null);
    const t=await loader.loadAsync(m[channel]);t.wrapS=t.wrapT=THREE.RepeatWrapping;
    t.colorSpace=channel==='url'?THREE.SRGBColorSpace:THREE.NoColorSpace;t.anisotropy=renderer.capabilities.getMaxAnisotropy();textures.set(key,t);
  })));
  function make(id,base,origin=[0,0,0],span=[1,1,1]){
    const spec=d.materials?.[id];if(!spec)return base;
    const signature=id+':'+base.uuid+':'+origin.join(',')+':'+span.join(',');if(cache.has(signature))return cache.get(signature);
    const m=spec.shader==='unlit'?new THREE.MeshBasicMaterial({side:THREE.DoubleSide}):base.clone();
    m.map=textures.get('url:'+spec.url)??base.map;
    if(spec.color)m.color.set(spec.color);
    if('roughness' in m){m.normalMap=textures.get('normal:'+spec.normal)??base.normalMap;m.roughnessMap=textures.get('roughnessMap:'+spec.roughnessMap)??base.roughnessMap;m.roughness=spec.roughness??base.roughness;m.metalness=spec.metalness??base.metalness;}
    if(spec.shader==='emissive'&&m.emissive){m.emissive.copy(m.color);m.emissiveMap=m.map;m.emissiveIntensity=spec.intensity??1;}
    m.opacity=spec.opacity??base.opacity;m.transparent=m.opacity<1||base.transparent;
    const t=spec.mapping??{},scale=t.scale??[1,1],offset=t.offset??[0,0],angle=(t.rotation??0)*Math.PI/180;
    m.onBeforeCompile=shader=>{
      if(spec.shader!=='unlit')base.onBeforeCompile.call(m,shader,renderer);
      shader.uniforms.designOrigin={value:new THREE.Vector3(origin[0]-.5,origin[2],origin[1]-.5)};
      shader.uniforms.designScale={value:new THREE.Vector2(...scale)};
      shader.uniforms.designOffset={value:new THREE.Vector2(...offset)};
      shader.uniforms.designSpan={value:new THREE.Vector2(span[0],span[1])};
      shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
uniform vec3 designOrigin;uniform vec2 designScale;uniform vec2 designOffset;uniform vec2 designSpan;`);
      // At the end, also override older global UV editors and ground shaders.
      const code=`
#ifdef USE_INSTANCING
mat4 designModelMatrix=modelMatrix*instanceMatrix;
#else
mat4 designModelMatrix=modelMatrix;
#endif
vec3 designP=(designModelMatrix*vec4(position,1.)).xyz-designOrigin;
vec3 designN=abs(mat3(designModelMatrix)*normal);
vec2 designUv=designN.y>=max(designN.x,designN.z)?designP.xz:designN.x>designN.z?designP.zy:designP.xy;
${t.projection==='box'?`vec3 designSigned=mat3(designModelMatrix)*normal;
if(designN.y<max(designN.x,designN.z)){
float u=designN.x>designN.z?(designSigned.x>0.?designSpan.x+designSpan.y-designP.z:2.*designSpan.x+designSpan.y+designP.z):(designSigned.z>0.?designP.x:2.*designSpan.x+designSpan.y-designP.x);
designUv=vec2(u,designP.y);
}`:''}
designUv=mat2(${Math.cos(angle)},${-Math.sin(angle)},${Math.sin(angle)},${Math.cos(angle)})*(designUv/designScale)+designOffset;
#ifdef USE_MAP
vMapUv=designUv;
#endif
#ifdef USE_NORMALMAP
vNormalMapUv=designUv;
#endif
#ifdef USE_ROUGHNESSMAP
vRoughnessMapUv=designUv;
#endif
#ifdef USE_EMISSIVEMAP
vEmissiveMapUv=designUv;
#endif
`;
      const end=shader.vertexShader.lastIndexOf('}');shader.vertexShader=shader.vertexShader.slice(0,end)+code+shader.vertexShader.slice(end);
    };
    m.customProgramCacheKey=()=>base.customProgramCacheKey()+'-design-'+signature;
    cache.set(signature,m);bindings.push({m,base,spec});return m;
  }
  function resolve(base,key,face){
    if(!names.has(base))return base;
    const matches=byCell.get(key);if(!matches)return base;
    const surface=names.get(base);
    const a=matches.findLast(a=>(!a.surface||a.surface==='*'||surface.has(a.surface))&&(!a.faces||a.faces.includes(face)));
    if(!a)return base;
    const space=d.materials[a.material].mapping?.space??'world';
    return make(a.material,base,space==='cell'?cellPosition(level,key):space==='group'?a.origin:[.5,.5,0],space==='cell'?[1,1,1]:a.span);
  }
  return {
    bind(material,key,cube=false,rotation=0){
      if(!byCell.has(key))return material;
      if(cube)return faces.map((face,i)=>{const sides=['north','east','south','west'],index=sides.indexOf(face);if(index>=0)face=sides[((index-Math.round(rotation/(Math.PI/2)))%4+4)%4];return resolve(Array.isArray(material)?material[i]:material,key,face);});
      return resolve(material,key,'down');
    },
    material:(id,base)=>make(id,base,[.5,.5,0]),
    refresh(){for(const {m,base,spec} of bindings){if(!spec.url)m.map=base.map;if('roughness' in m){if(!spec.normal)m.normalMap=base.normalMap;if(!spec.roughnessMap)m.roughnessMap=base.roughnessMap;m.roughness=spec.roughness??base.roughness;m.metalness=spec.metalness??base.metalness;}if(spec.shader==='emissive')m.emissiveMap=m.map;m.needsUpdate=true;}},
    dispose(){for(const m of cache.values())m.dispose();for(const t of textures.values())t?.dispose();}
  };
}
