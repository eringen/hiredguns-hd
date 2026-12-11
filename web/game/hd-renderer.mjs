import {designSurfaces} from './design-surfaces.mjs';
import {designDecor} from './design-decor.mjs';
import {createExplosions} from './hd-explosions.mjs';
import {createDamageOverlay} from './hd-damage.mjs';
import {applyAppearance} from './hd-appearance.mjs';
import {createRain} from './hd-rain.mjs';
import {GLTFLoader} from '../vendor/three/addons/loaders/GLTFLoader.js';
import {cameraMotion,scalarMotion,pushableMotion,projectileMotion} from './hd-motion.mjs';
import * as THREE from '../vendor/three/three.module.js';

// Presentation only: all positions, doors, items and combat come from the game.
export async function createHDRenderer({level,players,inventory,battle,equipment,panelArt}) {
  const drawDistance=11; // Five more map cells than the initial HD renderer.
  const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});
  renderer.setSize(576,336,false);
  const damageOverlay=await createDamageOverlay(renderer);
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  const scene=new THREE.Scene();
  const explosions=createExplosions(scene);
  scene.background=new THREE.Color('#17202c');
  scene.fog=new THREE.Fog('#17202c',8,drawDistance);
  scene.add(new THREE.HemisphereLight(0x929fc2,0x303345,1.26));
  const sun=new THREE.DirectionalLight(0x8996c4,.65);sun.position.set(-15,30,10);scene.add(sun);
  const rim=new THREE.DirectionalLight(0x7186b6,.25);rim.position.set(12,18,-18);scene.add(rim);
  const lampSlots=Array.from({length:8},()=>{const light=new THREE.PointLight(0xc1d8ff,0,5,2);scene.add(light);return light;});
  const lampHousing=new THREE.MeshStandardMaterial({color:0x252b2c,metalness:.6,roughness:.7});
  const lampGlow=new THREE.MeshBasicMaterial({color:0xd3e6ff});
  const camera=new THREE.PerspectiveCamera(68,144/84,0.04,drawDistance*2);
  let world=new THREE.Group();scene.add(world);
  const views=new WeakMap();
  const characterMotion=cameraMotion(),characters=[];
  for(const [name,file,idle,walk,height] of [['Cheule','soldier','Idle_7','Run_03',.935],['CIM','cim','Idle_11','Texting_Walk',1.078]]){
    const player=players.find(p=>p.character.name===name);if(!player)continue;
    const gltf=await new GLTFLoader().loadAsync('./isometric-textures/models/'+file+'.glb');
    const actor=new THREE.Group(),visual=gltf.scene;actor.add(visual);scene.add(actor);
    const bounds=new THREE.Box3().setFromObject(visual),size=bounds.max.y-bounds.min.y;
    visual.scale.setScalar(height/size);visual.position.y=-bounds.min.y*visual.scale.x;
    const mixer=new THREE.AnimationMixer(visual),actions={};
    for(const clipName of [idle,walk]){
      const source=gltf.animations.find(c=>c.name===clipName);
      if(!source)throw new Error(name+' model missing animation: '+clipName);
      const clip=source.clone();
      for(const track of clip.tracks)if(/(?:hips|root)\.position$/i.test(track.name))
        for(let i=3;i<track.values.length;i+=3){track.values[i]=track.values[0];track.values[i+2]=track.values[2];}
      actions[clipName]=mixer.clipAction(clip);
    }
    const deathSource=gltf.animations.find(c=>/death|dead|dying|die|fall_backward/i.test(c.name));
    const death=deathSource?mixer.clipAction(deathSource.clone()):null;
    if(death){death.setLoop(THREE.LoopOnce,1);death.clampWhenFinished=true;}
    const active=actions[idle];active.play();characters.push({player,actor,mixer,actions,active,idle,walk,death,dead:false,deathFinished:false,time:undefined});
  }
  const rain=level.presentation.rain?createRain(level,scene):null;
  const cube=new THREE.BoxGeometry(1,1,1);
  const faceQuad=new THREE.PlaneGeometry(1,1);
  const stairSides=(()=>{
    const g=cube.clone();
    // Keep only the 4 vertical sides (+X, -X, +Z, -Z); omit top (+Y) and bottom (-Y).
    const idx=cube.index.array;
    const kept=new Uint16Array(24);
    kept.set(idx.subarray(0,12),0);
    kept.set(idx.subarray(24,36),12);
    g.setIndex(new THREE.BufferAttribute(kept,1));
    g.clearGroups();
    return g;
  })();
  const body=new THREE.CapsuleGeometry(.19,.48,4,8);
  const materials={};
  const colors={ground:0x7c7e70,stairWalls:0x879299,stairTreads:0x879299,stairRisers:0x879299,landings:0x7c7e70,elevator:0x879299,column:0x879299,ceiling:0x879299,caps:0x879299,walls:0x879299,floors:0x7c7e70,doors:0x687780,water:0x228caa,field:0x9a54ff,metal:0xb3a48b,person:0x77a790,monster:0xa65544,item:0xe8be55};
  const config=level.presentation.textures??{};
  const loader=new THREE.TextureLoader();
  let skyTexture;
  if(config.sky?.url){
    skyTexture=await loader.loadAsync(config.sky.url);
    skyTexture.colorSpace=THREE.SRGBColorSpace;
    skyTexture.mapping=THREE.EquirectangularReflectionMapping;
    scene.background=skyTexture;
  }
  await Promise.all(Object.entries(colors).map(async([name,color])=>{
    const spec=config[name]??{};
    const needsPhysical=Boolean(spec.specular||spec.specularIntensity!==undefined);
    const material=needsPhysical
      ? new THREE.MeshPhysicalMaterial({color,roughness:.85})
      : new THREE.MeshStandardMaterial({color,roughness:.85});
    if(spec.url) try {
      const texture=await loader.loadAsync(spec.url);texture.colorSpace=THREE.SRGBColorSpace;
      texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
      if(spec.region){const [x,y,w,h]=spec.region;const image=texture.image,canvas=document.createElement('canvas');canvas.width=Math.round(image.width*w);canvas.height=Math.round(image.height*h);canvas.getContext('2d').drawImage(image,image.width*x,image.height*y,canvas.width,canvas.height,0,0,canvas.width,canvas.height);texture.image=canvas;texture.needsUpdate=true;}
      else if(spec.repeat) texture.repeat.set(...spec.repeat);
      texture.anisotropy=renderer.capabilities.getMaxAnisotropy();material.map=texture;material.color.set(0xffffff);
    } catch(error){console.warn('HD texture unavailable',spec.url,error);}
    for(const [key,property] of [['bump','bumpMap'],['specular','specularIntensityMap'],['normal','normalMap'],['roughnessMap','roughnessMap']]) if(spec[key]){
      const texture=await loader.loadAsync(spec[key]);texture.colorSpace=THREE.NoColorSpace;
      texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.repeat.copy(material.map?.repeat??new THREE.Vector2(1,1));
      texture.anisotropy=renderer.capabilities.getMaxAnisotropy();material[property]=texture;
    }
    material.bumpScale=spec.bumpScale??.035;
    if(spec.roughness!==undefined) material.roughness=spec.roughness;
    if(spec.metalness!==undefined) material.metalness=spec.metalness;
    if(spec.specularIntensity!==undefined) material.specularIntensity=spec.specularIntensity;
 if(spec.weathering){
 material.onBeforeCompile=shader=>{
 shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 depotWorld;').replace('#include <begin_vertex>',`#include <begin_vertex>
#ifdef USE_INSTANCING
depotWorld=(modelMatrix*instanceMatrix*vec4(transformed,1.0)).xyz;
#else
depotWorld=(modelMatrix*vec4(transformed,1.0)).xyz;
#endif`);
 shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
 varying vec3 depotWorld;
 float depotHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
 float depotNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(depotHash(i),depotHash(i+vec2(1,0)),f.x),mix(depotHash(i+vec2(0,1)),depotHash(i+vec2(1,1)),f.x),f.y);}
 `);
 shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
 float broad=depotNoise(depotWorld.xz*.38+depotWorld.y*.17);
 float detail=depotNoise(depotWorld.xz*2.3+depotWorld.y*.31);
 float dirt=smoothstep(.42,.83,broad*.72+detail*.28);
 diffuseColor.rgb*=mix(vec3(1.06,1.03,.98),vec3(.49,.43,.34),dirt*.65);
 `);
 };
 material.customProgramCacheKey=()=> 'depot-weathering-v1';
 }
    if(spec.stochastic){
      const previous=material.onBeforeCompile;
      material.onBeforeCompile=shader=>{
        previous(shader);
        shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
vec2 groundOffset(vec2 p){return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453);}
vec4 groundSample(sampler2D tex,vec2 uv){
  vec2 cell=floor(uv),f=fract(uv);f=f*f*(3.0-2.0*f);
  return mix(mix(texture2D(tex,uv+groundOffset(cell)),texture2D(tex,uv+groundOffset(cell+vec2(1,0))),f.x),
    mix(texture2D(tex,uv+groundOffset(cell+vec2(0,1))),texture2D(tex,uv+groundOffset(cell+vec2(1,1))),f.x),f.y);
}`);
        for(const chunk of ['map_fragment','normal_fragment_maps','roughnessmap_fragment'])
          shader.fragmentShader=shader.fragmentShader.replace('#include <'+chunk+'>',THREE.ShaderChunk[chunk].replace(/texture2D\(\s*(map|normalMap|roughnessMap)\s*,/g,'groundSample( $1,'));
      };
      material.customProgramCacheKey=()=> 'ground-stochastic-v1';
    }
    if(name==='ground' && spec.worldScale){
      const previous=material.onBeforeCompile,cacheKey=material.customProgramCacheKey();
      material.onBeforeCompile=shader=>{
        previous.call(material,shader);
        shader.uniforms.hgGroundScale={value:spec.worldScale};
        shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nuniform float hgGroundScale;');
        shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
#ifdef USE_INSTANCING
vec2 hgGroundUv=(modelMatrix*instanceMatrix*vec4(position,1.0)).xz/hgGroundScale;
#else
vec2 hgGroundUv=(modelMatrix*vec4(position,1.0)).xz/hgGroundScale;
#endif
#ifdef USE_MAP
vMapUv=(mapTransform*vec3(hgGroundUv,1.0)).xy;
#endif
#ifdef USE_NORMALMAP
vNormalMapUv=(normalMapTransform*vec3(hgGroundUv,1.0)).xy;
#endif
#ifdef USE_ROUGHNESSMAP
vRoughnessMapUv=(roughnessMapTransform*vec3(hgGroundUv,1.0)).xy;
#endif
#ifdef USE_BUMPMAP
vBumpMapUv=(bumpMapTransform*vec3(hgGroundUv,1.0)).xy;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
vSpecularIntensityMapUv=(specularIntensityMapTransform*vec3(hgGroundUv,1.0)).xy;
#endif`);
      };
      material.customProgramCacheKey=()=>cacheKey+'-world-ground-v2';
    }
    if(name==='water'||name==='field'){material.transparent=true;material.opacity=.55;material.emissive.set(color);material.emissiveIntensity=.2;}
    materials[name]=material;
  }));
  materials.doorUpper=materials.doors.clone();materials.doorLower=materials.doors.clone();
  const project=level.presentation.project;
  const appearance=project?await applyAppearance({project,materials,scene,renderer,getCamera:()=>camera}):null;
  // Editor world-mapped column textures must travel with the piston too.
  const columnCompile=materials.column.onBeforeCompile,columnKey=materials.column.customProgramCacheKey();
  const columnTravel={value:0};
  materials.column.onBeforeCompile=shader=>{
    columnCompile.call(materials.column,shader);
    shader.uniforms.hgColumnTravel=columnTravel;
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nuniform float hgColumnTravel;')
      .replace('vec3 teWorld=(teModelMatrix*vec4(position,1.)).xyz;','vec3 teWorld=(teModelMatrix*vec4(position,1.)).xyz;teWorld.y-=hgColumnTravel;');
  };
  materials.column.customProgramCacheKey=()=>columnKey+'-moving-piston';
  const waterTime={value:0},waterCompile=materials.water.onBeforeCompile,waterKey=materials.water.customProgramCacheKey();
  materials.water.roughness=.23;materials.water.metalness=.08;materials.water.opacity=.58;materials.water.side=THREE.DoubleSide;
  materials.water.onBeforeCompile=shader=>{
    waterCompile.call(materials.water,shader);shader.uniforms.hgWaterTime=waterTime;
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 hgWaterWorld;')
      .replace('#include <begin_vertex>',`#include <begin_vertex>
#ifdef USE_INSTANCING
hgWaterWorld=(modelMatrix*instanceMatrix*vec4(position,1.0)).xyz;
#else
hgWaterWorld=(modelMatrix*vec4(position,1.0)).xyz;
#endif`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 hgWaterWorld;uniform float hgWaterTime;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
float waveA=hgWaterWorld.x*5.0+hgWaterWorld.z*3.0+hgWaterTime*1.4;
float waveB=hgWaterWorld.x*-3.0+hgWaterWorld.z*7.0-hgWaterTime*1.1;
vec3 rippleSlope=vec3(.11*cos(waveA)-.06*cos(waveB),0.,.065*cos(waveA)+.14*cos(waveB));
normal=normalize(normal+(viewMatrix*vec4(rippleSlope,0.)).xyz);`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
float ripple=sin(hgWaterWorld.x*5.0+hgWaterWorld.z*3.0+hgWaterTime*1.4)*sin(hgWaterWorld.z*7.0-hgWaterWorld.x*3.0-hgWaterTime*1.1);
diffuseColor.rgb*=.91+.09*ripple;
diffuseColor.rgb+=vec3(.035,.07,.075)*pow(max(0.0,ripple),8.0);`);
  };
  materials.water.customProgramCacheKey=()=>waterKey+'-surface-ripples-v1';
  const designed=await designSurfaces(level,materials,renderer);
  const decorations=await designDecor({level,scene,surfaces:designed});
  let designCell=-1;
  const liftSurfaceKeys=new Map(level.lifts.map(lift=>[lift,lift.key]));
  const shieldMaterial=new THREE.MeshBasicMaterial({color:0x55bbff,transparent:true,opacity:.18,wireframe:true});
  const panels=new Map(),itemIcons=new Map();
  await Promise.all([...new Set(equipment.items.filter(Boolean).map(item=>item.image))].map(async id=>{
    const image=new Image();image.src='art/item'+id+'.png';await image.decode();itemIcons.set(id,image);
  }));
  const panelPlane=new THREE.PlaneGeometry(.5,.42);
  // Batched InstancedMesh emitter per viewport group & horizontal quadrant to
  // collapse draw calls while preserving Three.js frustum culling.
  const allBatches=new Set();
  const instMat=new THREE.Matrix4();
  const instEl=instMat.elements;
  let batchOriginX=0,batchOriginY=0;
  function getBatch(geometry,material,quadrant){
    const batches=world.userData.batches??=new Map();
    const key=geometry.id+':'+material.id+':'+quadrant;
    let batch=batches.get(key);
    if(!batch){
      const mesh=new THREE.InstancedMesh(geometry,material,64);
      mesh.boundingSphere=new THREE.Sphere();
      mesh.frustumCulled=true;
      mesh.count=0;
      mesh.visible=false;
      world.add(mesh);
      batch={geometry,material,mesh,count:0,capacity:64,minX:Infinity,minY:Infinity,minZ:Infinity,maxX:-Infinity,maxY:-Infinity,maxZ:-Infinity};
      batches.set(key,batch);
      allBatches.add(batch);
    }
    return batch;
  }
  function pushInstance(geometry,material,matrix){
    const px=matrix.elements[12],py=matrix.elements[13],pz=matrix.elements[14];
    const quadrant=(px>=batchOriginX?1:0)|(pz>=batchOriginY?2:0);
    const batch=getBatch(geometry,material,quadrant);
    if(batch.count===batch.capacity){
      const nextCap=batch.capacity*2;
      const nextMesh=new THREE.InstancedMesh(geometry,material,nextCap);
      nextMesh.boundingSphere=batch.mesh.boundingSphere;
      nextMesh.frustumCulled=true;
      nextMesh.instanceMatrix.array.set(batch.mesh.instanceMatrix.array);
      world.remove(batch.mesh);
      batch.mesh.dispose();
      world.add(nextMesh);
      batch.mesh=nextMesh;
      batch.capacity=nextCap;
    }
    batch.mesh.instanceMatrix.array.set(matrix.elements,batch.count*16);
    if(px<batch.minX)batch.minX=px;if(px>batch.maxX)batch.maxX=px;
    if(py<batch.minY)batch.minY=py;if(py>batch.maxY)batch.maxY=py;
    if(pz<batch.minZ)batch.minZ=pz;if(pz>batch.maxZ)batch.maxZ=pz;
    batch.count++;
  }
  function addInstBox(material,x,y,z,sx=1,sy=1,sz=1){
    instEl[0]=sx;instEl[1]=0;instEl[2]=0;instEl[3]=0;
    instEl[4]=0;instEl[5]=sy;instEl[6]=0;instEl[7]=0;
    instEl[8]=0;instEl[9]=0;instEl[10]=sz;instEl[11]=0;
    instEl[12]=x;instEl[13]=y;instEl[14]=z;instEl[15]=1;
    pushInstance(cube,material,instMat);
  }
  function addInstGeom(geometry,material,x,y,z,sx=1,sy=1,sz=1){
    instEl[0]=sx;instEl[1]=0;instEl[2]=0;instEl[3]=0;
    instEl[4]=0;instEl[5]=sy;instEl[6]=0;instEl[7]=0;
    instEl[8]=0;instEl[9]=0;instEl[10]=sz;instEl[11]=0;
    instEl[12]=x;instEl[13]=y;instEl[14]=z;instEl[15]=1;
    pushInstance(geometry,material,instMat);
  }
  // Axis-aligned unit quad face: 0:+X, 1:-X, 2:+Y, 3:-Y, 4:+Z, 5:-Z
  function addFace(geometry,material,x,y,z,dir,sx=1,sy=1,key=designCell){
    if(key>=0){
      const bound=designed.bind(material,key,true);
      material=Array.isArray(bound)?bound[dir]:bound;
    }
    instEl[3]=0;instEl[7]=0;instEl[11]=0;instEl[15]=1;
    instEl[12]=x;instEl[13]=y;instEl[14]=z;
    if(dir===0){ // +X (rotY +PI/2)
      instEl[0]=0;instEl[1]=0;instEl[2]=-sx;
      instEl[4]=0;instEl[5]=sy;instEl[6]=0;
      instEl[8]=1;instEl[9]=0;instEl[10]=0;
    }else if(dir===1){ // -X (rotY -PI/2)
      instEl[0]=0;instEl[1]=0;instEl[2]=sx;
      instEl[4]=0;instEl[5]=sy;instEl[6]=0;
      instEl[8]=-1;instEl[9]=0;instEl[10]=0;
    }else if(dir===2){ // +Y (rotX -PI/2)
      instEl[0]=sx;instEl[1]=0;instEl[2]=0;
      instEl[4]=0;instEl[5]=0;instEl[6]=-sy;
      instEl[8]=0;instEl[9]=1;instEl[10]=0;
    }else if(dir===3){ // -Y (rotX +PI/2)
      instEl[0]=sx;instEl[1]=0;instEl[2]=0;
      instEl[4]=0;instEl[5]=0;instEl[6]=sy;
      instEl[8]=0;instEl[9]=-1;instEl[10]=0;
    }else if(dir===4){ // +Z (rotY 0)
      instEl[0]=sx;instEl[1]=0;instEl[2]=0;
      instEl[4]=0;instEl[5]=sy;instEl[6]=0;
      instEl[8]=0;instEl[9]=0;instEl[10]=1;
    }else{ // -Z (rotY PI)
      instEl[0]=-sx;instEl[1]=0;instEl[2]=0;
      instEl[4]=0;instEl[5]=sy;instEl[6]=0;
      instEl[8]=0;instEl[9]=0;instEl[10]=-1;
    }
    pushInstance(geometry,material,instMat);
  }
  const panelDirs=[4,0,5,1]; // side 0..3 -> angle 0, PI/2, PI, 3PI/2
  const panelSin=[0,1,0,-1],panelCos=[1,0,-1,0];
  function wallPanels(c,x,y,z){
    const kind=(c.terrain>>>19)&3,id=(c.terrain>>>23)&31,key=kind+':'+id;
    if(kind>2) return;
    let mat=panels.get(key);
    if(!mat){
      const map=new THREE.CanvasTexture(panelArt(kind,id));map.colorSpace=THREE.SRGBColorSpace;map.magFilter=THREE.NearestFilter;
      mat=new THREE.MeshStandardMaterial({map,roughness:.75,side:THREE.DoubleSide});
      panels.set(key,mat);
    }
    const offset=(c.blockType===20||c.blockType===21)?.075:.506;
    for(let side=0;side<4;side++){
      addFace(panelPlane,mat,x+panelSin[side]*offset,z+.6,y+panelCos[side]*offset,panelDirs[side],1,1,-1);
    }
  }
  // GPU flame tongues; shared material and geometry keep fire animation allocation-free.
  const flamePower={value:1},flameTime={value:0},flamePlane=new THREE.PlaneGeometry(1,1);
  const flameMaterial=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,
    uniforms:{time:flameTime,power:flamePower},
    vertexShader:`varying vec2 vUv; varying vec3 vWorld;
      void main(){vUv=uv;vec4 p=modelMatrix*vec4(position,1.);vWorld=p.xyz;
        gl_Position=projectionMatrix*viewMatrix*p;}`,
    fragmentShader:`uniform float time; uniform float power; varying vec2 vUv; varying vec3 vWorld;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
      void main(){vec2 p=(vUv-.5)*2.;float r=length(p),t=time*3.;
        float n=noise(p*5.+vec2(t,-t*.7));
        float detail=noise(p*12.-vec2(t*.8,t));
        float edge=.48+(n-.5)*.15;
        float core=1.-smoothstep(edge-.2,edge,r);
        float halo=exp(-r*r*5.)*(1.-smoothstep(.7,1.,r));
        float heat=clamp(core*(.65+detail*.35),0.,1.);
        vec3 color=mix(vec3(1.,.035,.002),vec3(1.,.55,.04),heat);
        color=mix(color,vec3(1.,.96,.65),smoothstep(.65,1.,heat));
        float alpha=(core*.85+halo*.24)*min(1.,power);
        if(alpha<.002)discard;
        gl_FragColor=vec4(color*(.8+power*.9),alpha);
      }`
  });
  const flameMotion=projectileMotion();
  const flameTrails=new Map();
  const fireLights=Array.from({length:4},()=>{const light=new THREE.PointLight(0xff7925,0,4,2);scene.add(light);return light;});
  const white=new THREE.MeshStandardMaterial({color:0xffffff,emissive:0xffffff});
  function onBeforeDynamicMesh(){
    if(this.material===flameMaterial)flamePower.value=this.userData.firePower??1;
    else if(this.userData.columnMaterial)columnTravel.value=this.userData.columnTravel;
  }
  let meshCursor=0;
  function rawMesh(geometry,material,x,y,z,sx=1,sy=1,sz=1,isColumn=false){
    const pool=world.userData.meshPool??= [];
    let m=pool[meshCursor++];
    if(!m){m=new THREE.Mesh(geometry,material);m.onBeforeRender=onBeforeDynamicMesh;pool.push(m);world.add(m);}
    m.geometry=geometry;m.material=material;m.visible=true;
    m.rotation.set(0,0,0);
    m.userData.columnTravel=0;m.userData.columnMaterial=isColumn;
    m.position.set(x,y,z);m.scale.set(sx,sy,sz);return m;
  }
  function mesh(geometry,material,x,y,z,sx=1,sy=1,sz=1){
    return rawMesh(geometry,designed.bind(material,designCell,geometry===cube),x,y,z,sx,sy,sz,material===materials.column);
  }
  function box(kind,x,y,z,sx=1,sy=1,sz=1,key=designCell){
    const bound=key>=0?designed.bind(materials[kind],key,true):materials[kind];
    if(Array.isArray(bound)) rawMesh(cube,bound,x,y,z,sx,sy,sz,materials[kind]===materials.column);
    else addInstBox(bound,x,y,z,sx,sy,sz);
  }
  const movingGeometry=new Set();
  function fixedTextureHeight(mesh,repeat,offset=0){
    let geometry=mesh.userData.heightGeometry;
    if(!geometry){geometry=cube.clone();mesh.userData.heightGeometry=geometry;movingGeometry.add(geometry);}
    const uv=geometry.attributes.uv,base=cube.attributes.uv,normal=cube.attributes.normal;
    for(let i=0;i<uv.count;i++)uv.setXY(i,base.getX(i),Math.abs(normal.getY(i))<.5?base.getY(i)*repeat+offset:base.getY(i));
    uv.needsUpdate=true;mesh.geometry=geometry;
  }
  function updateDoorLeaves(leaves,opening){
    if(leaves.opening===opening)return;
    leaves.opening=opening;
    const {lower,upper,z}=leaves,height=(1-opening)*.5;
    lower.visible=upper.visible=height>0;
    if(!height)return;
    lower.position.y=z+height/2;
    upper.position.y=z+1-height/2;
    lower.scale.y=upper.scale.y=height;
    fixedTextureHeight(lower,height*2,opening);
    fixedTextureHeight(upper,height*2);
  }
  const blocks=pushableMotion(level);
  const motion=cameraMotion();
  // Machinery advances lifts once per second in solo and server simulation.
  const doorMotion=scalarMotion(120);
  const liftStepMs=1000;
  const liftMotion=cameraMotion(liftStepMs);
  const liftViews=level.lifts.map(()=>({x:0,y:0,floor:0,dir:0}));
  const underwaterColor=new THREE.Color();
  const underwaterFog=new THREE.Fog(underwaterColor,0,8);
  const stairDx=[0,1,0,-1],stairDy=[-1,0,1,0];
  const cardDx=[1,-1,0,0],cardDy=[0,0,1,-1];
  const activeDoors=level.doors.filter(d=>d.key).map(d=>{
    const x=d.key%level.width,y=Math.floor(d.key/level.width)%level.depth,z=Math.floor(d.key/(level.width*level.depth));
    return {key:d.key,x,y,z,type:(d.type>>>11)&63};
  });
  function updateLifts(now){
    const out=[];
    for(let i=0;i<level.lifts.length;i++){
      const lift=level.lifts[i];
      if(!lift.key)continue;
      const p=liftViews[i];p.x=lift.key%level.width;p.y=Math.floor(lift.key/level.width)%level.depth;p.floor=lift.height;
      out.push({lift,pose:liftMotion.pose(p,now)});
    }
    return out;
  }
  const wantedLamps=new Map(),assignedLamps=new Set();
  function render(player,ctx,refresh=true,now=performance.now()){
    scene.remove(world);
    if(!views.has(player))views.set(player,new THREE.Group());
    world=views.get(player);scene.add(world);
    const lifts=updateLifts(now),blockPoses=blocks.poses(now);
    const liftsByKey=new Map(),liftsByXY=new Map();
    let dynamicPose='';
    for(let i=0;i<lifts.length;i++){
      const entry=lifts[i];
      liftsByKey.set(entry.lift.key,entry);
      const xy=entry.pose.y*level.width+entry.pose.x;
      let list=liftsByXY.get(xy);if(!list){list=[];liftsByXY.set(xy,list);}
      list.push(entry);
      dynamicPose+='L'+entry.lift.key+':'+entry.pose.floor+';';
    }
    const doorPoses=new Map();
    for(let i=0;i<activeDoors.length;i++){
      const d=activeDoors[i];
      const c=level.cell(d.x,d.y,d.z),target=c.blockType===null?1:Math.min(1,((c.terrain>>>23)&31)/10);
      const opening=doorMotion.pose(d.key,target,now);
      doorPoses.set(d.key,{opening,type:d.type});
    }
    for(const [key,p] of blockPoses) dynamicPose+='B'+key+':'+p.x+','+p.y+','+p.floor+';';
    const riding=(liftsByXY.get(player.y*level.width+player.x))?.find(({lift})=>lift.height===player.floor);
    const pose=motion.pose(player,now,riding?liftStepMs:120);
    if(riding) pose.floor=riding.pose.floor;
    // Each viewport must consume the final pose, even if another viewport has
    // already sampled the shared animation and marked it finished.
    if(refresh||world.userData.dynamicPose!==dynamicPose||!world.userData.built){
    world.userData.dynamicPose=dynamicPose;
    world.userData.built=true;
    batchOriginX=player.x;batchOriginY=player.y;
    meshCursor=0;world.userData.hasWater=false;
    if(world.userData.batches)for(const batch of world.userData.batches.values()){
      batch.count=0;batch.minX=batch.minY=batch.minZ=Infinity;batch.maxX=batch.maxY=batch.maxZ=-Infinity;
    }
    const fixtures=[];
    world.userData.doorLeaves=[];
    const lw=level.width,ld=level.depth,lh=level.height;
    const cell=(x,y,z)=>x>=0&&y>=0&&z>=0&&x<lw&&y<ld&&z<lh?level.cell(x,y,z):null;
    function fixture(x,y,z,dx,dy){
      addInstBox(lampHousing,x,y,z,dx?.10:.32,.13,dx?.32:.10);
      addInstBox(lampGlow,x+dx*.055,y,z+dy*.055,dx?.02:.24,.065,dx?.24:.02);
      fixtures.push(new THREE.Vector3(x+dx*.22,y,z+dy*.22));
    }
    const shaftBases=new Map();
    for(let i=0;i<lifts.length;i++){
      const {lift,pose:lp}=lifts[i];
      let base=lift.min;
      while(base>0 && cell(lp.x,lp.y,base-1)?.blockType===7)base--;
      shaftBases.set(lift,base);
    }
    const zMin=Math.max(0,Math.floor(Math.min(player.floor,pose.floor))-drawDistance);
    const zMax=Math.min(lh-1,Math.ceil(Math.max(player.floor,pose.floor))+drawDistance);
    const yMin=Math.max(0,player.y-drawDistance),yMax=Math.min(ld-1,player.y+drawDistance);
    const xMin=Math.max(0,player.x-drawDistance),xMax=Math.min(lw-1,player.x+drawDistance);
    // Include the full vertical draw range, including both ends of a lift step.
    for(let z=zMin;z<=zMax;z++)
      for(let y=yMin;y<=yMax;y++)
        for(let x=xMin;x<=xMax;x++){
          const key=(z*ld+y)*lw+x;
          designCell=key;
          const c=level.cell(x,y,z),door=doorPoses.get(key);
          const b=c.blockType===null&&door?door.type:c.blockType;
          let nxp=false,nxm=false,nyp=false,nym=false,nzp=false,nzm=false;
          if(b===0){
            nxp=cell(x+1,y,z)?.blockType===0;
            nxm=cell(x-1,y,z)?.blockType===0;
            nyp=cell(x,y+1,z)?.blockType===0;
            nym=cell(x,y-1,z)?.blockType===0;
            nzp=cell(x,y,z+1)?.blockType===0;
            nzm=cell(x,y,z-1)?.blockType===0;
            // Fully buried solid cells cannot contribute a visible surface.
            if(nxp&&nxm&&nyp&&nym&&nzp&&nzm)continue;
          }
          const lift=liftsByKey.get(key);
          const aboveSolid=b===0?nzp:cell(x,y,z+1)?.blockType===0;
          const belowSolid=b===0?nzm:cell(x,y,z-1)?.blockType===0;
          if(c.floorType!==null && c.floorType!==1){
            if(lift) box('elevator',x,lift.pose.floor-.025,y,1,.08,1,liftSurfaceKeys.get(lift.lift));
            else if(c.floorType===0&&!aboveSolid) addFace(faceQuad,materials.ground,x,z+.015,y,2);
            else if(belowSolid) addFace(faceQuad,materials.floors,x,z+.015,y,2);
            else box('floors',x,z-.025,y,1,.08,1);
          }
          // Bare outdoor bedrock is walkable too: it needs the same continuous ground UVs.
          if(c.floorType===null && b!==0 && belowSolid)addFace(faceQuad,config.ground&&!aboveSolid?materials.ground:materials.floors,x,z+.015,y,2);
          if(b!==0 && aboveSolid)addFace(faceQuad,materials.ceiling,x,z+.9725,y,3);
          if(b===0 && ((x+y)&3)===0){
            for(let d=0;d<4;d++){
              const dx=cardDx[d],dy=cardDy[d];
              const n=cell(x+dx,y+dy,z);
              if(n&&n.blockType!==0&&(n.floorType!==null||cell(x+dx,y+dy,z-1)?.blockType===0)){fixture(x+dx*.52,z+.78,y+dy*.52,dx,dy);break;}
            }
          }
          if(b===0){
            if(!nxp)addFace(faceQuad,materials.walls,x+.5,z+.5,y,0);
            if(!nxm)addFace(faceQuad,materials.walls,x-.5,z+.5,y,1);
            if(!nyp)addFace(faceQuad,materials.walls,x,z+.5,y+.5,4);
            if(!nym)addFace(faceQuad,materials.walls,x,z+.5,y-.5,5);
            if(!nzp)addFace(faceQuad,materials.caps,x,z+1,y,2);
            if(!nzm)addFace(faceQuad,materials.ceiling,x,z,y,3);
          }
          else if(b===1){const bp=blockPoses.get(key)??{x,y,floor:z};box('metal',bp.x,(lift?lift.pose.floor:bp.floor)+.4,bp.y,.85,.8,.85);}
          else if(b===20||b===21){
            const lower=mesh(cube,materials.doorLower,x,z,y,b===20?1:.12,1,b===20?.12:1);
            const upper=mesh(cube,materials.doorUpper,x,z+1,y,b===20?1:.12,1,b===20?.12:1);
            const leaves={lower,upper,z,key};
            if(door)world.userData.doorLeaves.push(leaves);
            else updateDoorLeaves(leaves,Math.min(1,((c.terrain>>>23)&31)/10));
          } else if(b>=16&&b<=19){
            const dx=stairDx[b-16],dy=stairDy[b-16],sx=dx?.2:1,sz=dy?.2:1;
            const sides=designed.bind(materials.stairRisers,key,true);
            for(let step=0;step<5;step++){
              const h=(step+1)/5,offset=step/5-.4,cx=x+dx*offset,cz=y+dy*offset;
              if(Array.isArray(sides)){
                addFace(faceQuad,sides[0],cx+sx/2,z+h/2,cz,0,sz,h,-1);
                addFace(faceQuad,sides[1],cx-sx/2,z+h/2,cz,1,sz,h,-1);
                addFace(faceQuad,sides[4],cx,z+h/2,cz+sz/2,4,sx,h,-1);
                addFace(faceQuad,sides[5],cx,z+h/2,cz-sz/2,5,sx,h,-1);
              }else addInstGeom(stairSides,sides,cx,z+h/2,cz,sx,h,sz);
              addFace(faceQuad,materials.stairTreads,cx,z+h,cz,2,sx,sz);
            }
          } else if(b===7){
            const xyLifts=liftsByXY.get(y*lw+x);
            const shaft=xyLifts?.find(({lift})=>z>=shaftBases.get(lift)&&z<lift.max);
            if(!shaft)box('column',x,z+.5,y,.22,1,.22);
          }
          else if(b!==null) box(b===2||b===3||b===5||b===6?'field':'metal',x,z+.5,y,.75,1,.75);
          // Adjacent flooded cells form a column, not stacked visible surfaces.
          if((c.terrain&4) && !(cell(x,y,z+1)?.terrain&4)){
            world.userData.hasWater=true;
            addFace(faceQuad,materials.water,x,z+(((c.terrain>>>17)&3)+1)*.24+.0125,y,2);
          }
          if(c.terrain&8) wallPanels(c,x,y,z);
          if(c.terrain&32){const aux=c.terrain>>>28;if(aux===0)box('monster',x,(lift?lift.pose.floor:z)+.2,y,.35,.4,.35);else if((aux===7||aux>=14)&&!characters.some(c=>!c.player.fitness&&c.player.x===x&&c.player.y===y&&c.player.floor===z))box('metal',x,(lift?lift.pose.floor:z)+.08,y,.5,.12,.3);}
          if(inventory.at(x,y,z)) box('item',x,(lift?lift.pose.floor:z)+.12,y,.22,.22,.22);
          const monster=battle.at(x,y,z);
          if(monster){
            addInstGeom(body,monster.hitFlash?white:materials.monster,x,z+.48,y);
            if(monster.shield>0)addInstGeom(body,shieldMaterial,x,z+.48,y,1.15,1.15,1.15);
          }
          if(battle.grenadeAt(x,y,z))box('item',x,z+.2,y,.12,.12,.12);
        }
    designCell=-1;
    // One telescoping hydraulic support follows the same pose as the platform.
    // It also fills the departing cell during descent until the platform arrives.
    for(let i=0;i<lifts.length;i++){
      const {lift,pose:lp}=lifts[i];
      if(Math.abs(lp.x-player.x)>drawDistance||Math.abs(lp.y-player.y)>drawDistance)continue;
      const base=shaftBases.get(lift),height=Math.max(0,lp.floor-base);
      if(height>0){const column=mesh(cube,materials.column,lp.x,base+height/2,lp.y,.22,height,.22);column.userData.columnTravel=lp.floor;fixedTextureHeight(column,height,-height);}
    }
    for(const p of players) if(p!==player&&!characters.some(c=>c.player===p)&&p.fitness&&!p.exited){
      const lift=liftsByXY.get(p.y*lw+p.x)?.find(({lift})=>lift.height===p.floor);
      addInstGeom(body,materials.person,p.x,(lift?lift.pose.floor:p.floor)+.48,p.y);
    }
    if(world.userData.batches){
      for(const batch of world.userData.batches.values()){
        if(batch.count>0){
          batch.mesh.count=batch.count;
          batch.mesh.visible=true;
          const cx=(batch.minX+batch.maxX)*.5,cy=(batch.minY+batch.maxY)*.5,cz=(batch.minZ+batch.maxZ)*.5;
          const hx=(batch.maxX-batch.minX)*.5+.75,hy=(batch.maxY-batch.minY)*.5+.75,hz=(batch.maxZ-batch.minZ)*.5+.75;
          batch.mesh.boundingSphere.center.set(cx,cy,cz);
          batch.mesh.boundingSphere.radius=Math.hypot(hx,hy,hz);
          batch.mesh.instanceMatrix.needsUpdate=true;
        }else batch.mesh.visible=false;
      }
    }
    for(let i=meshCursor;i<(world.userData.meshPool?.length??0);i++) world.userData.meshPool[i].visible=false;
    world.userData.fixtures=fixtures;
    }
    for(const leaves of world.userData.doorLeaves)updateDoorLeaves(leaves,doorPoses.get(leaves.key).opening);
    for(const c of characters){
      const p=c.player,cp=characterMotion.pose(p,now);
      const lift=liftsByXY.get(p.y*level.width+p.x)?.find(({lift})=>lift.height===p.floor);
      c.actor.position.set(cp.x,(lift?lift.pose.floor:cp.floor)+.05,cp.y);
      c.actor.rotation.y=Math.PI-cp.angle;c.actor.visible=p!==player&&!p.exited;
      const stepDelta=c.time===undefined?0:now-c.time;
      if(!p.fitness){
        if(!c.dead){c.dead=true;c.deathFinished=false;c.deathStart=now;if(c.death){c.mixer.stopAllAction();c.death.reset().play();}else{for(const action of Object.values(c.actions))action.paused=true;}}
        if(c.death){
          if(stepDelta>0||c.time===undefined)c.mixer.update(Math.min(.05,stepDelta/1000));
          c.deathFinished=c.death.time>=c.death.getClip().duration;
        }else{
          // Models without a death clip keep their last skeletal pose and topple.
          const t=Math.min(1,(now-c.deathStart)/650),ease=t*t*(3-2*t);
          c.actor.rotation.z=-Math.PI/2*ease;c.actor.position.y+=.16*ease;c.deathFinished=t===1;
        }
        c.time=now;continue;
      }
      if(c.dead){c.dead=false;c.deathFinished=false;c.actor.rotation.z=0;c.mixer.stopAllAction();c.active=c.actions[c.idle];c.active.reset().play();}
      const travelling=Math.hypot(cp.x-p.x,cp.y-p.y)>.001,next=c.actions[travelling?c.walk:c.idle];
      if(next!==c.active){c.active.fadeOut(.12);next.reset().fadeIn(.12).play();c.active=next;}
      if(stepDelta>0||c.time===undefined)c.mixer.update(Math.min(.05,stepDelta/1000));
      c.time=now;
    }
    world.userData.characterFrame=Math.floor(now/33);
    const fixtures=world.userData.fixtures;
    // Eye-level presentation offset only; logical movement and targeting stay tile-based.
    const forwardX=Math.sin(pose.angle),forwardZ=-Math.cos(pose.angle);
    const eyeHeight=.76,eyeBack=.08;
    camera.position.set(pose.x-forwardX*eyeBack,pose.floor+eyeHeight,pose.y-forwardZ*eyeBack);
    camera.lookAt(camera.position.x+forwardX,camera.position.y,camera.position.z+forwardZ);
    const waterX=Math.floor(camera.position.x+.5),waterY=Math.floor(camera.position.z+.5),waterFloor=Math.floor(camera.position.y);
    let waterDepth=0;
    if(waterX>=0&&waterY>=0&&waterX<level.width&&waterY<level.depth&&waterFloor>=0&&waterFloor<level.height){
      let top=waterFloor,water=level.cell(waterX,waterY,top).terrain;
      if(water&4){
        while(top+1<level.height && (level.cell(waterX,waterY,top+1).terrain&4))top++;
        water=level.cell(waterX,waterY,top).terrain;
        waterDepth=Math.max(0,top+(((water>>>17)&3)+1)*.24-camera.position.y);
      }
    }
    // Restore per-view settings afterwards; other players may be above water.
    const dryBackground=scene.background,dryFog=scene.fog;
    if(waterDepth>0){
      const darkness=Math.max(.3,1-waterDepth*.12);
      underwaterColor.setRGB(.035*darkness,.17*darkness,.22*darkness);
      underwaterFog.color.copy(underwaterColor);
      underwaterFog.far=Math.max(2.5,8-waterDepth*1.2);
      scene.background=underwaterColor;
      scene.fog=underwaterFog;
    }
    fixtures.sort((a,b)=>a.distanceToSquared(camera.position)-b.distanceToSquared(camera.position));
    wantedLamps.clear();
    for(let i=0;i<fixtures.length&&wantedLamps.size<lampSlots.length;i++){
      const p=fixtures[i];
      if(p.distanceToSquared(camera.position)>=25)break;
      wantedLamps.set(p.x+':'+p.y+':'+p.z,p);
    }
    const state=world.userData.lamps??=lampSlots.map(()=>({key:null,position:new THREE.Vector3(),strength:0}));
    const dt=Math.min(.05,Math.max(0,(now-(world.userData.lampTime??now))/1000));
    world.userData.lampTime=now;world.userData.lightsAnimating=false;
    assignedLamps.clear();
    for(let i=0;i<state.length;i++)if(state[i].key)assignedLamps.add(state[i].key);
    for(let i=0;i<state.length;i++){
      const s=state[i];
      if(!wantedLamps.has(s.key)){
        s.strength=Math.max(0,s.strength-dt*6);
        if(s.strength===0){assignedLamps.delete(s.key);s.key=null;}
      }
      if(!s.key){
        for(const [key,pos] of wantedLamps){
          if(!assignedLamps.has(key)){s.key=key;s.position.copy(pos);assignedLamps.add(key);break;}
        }
      }
      const target=wantedLamps.has(s.key)?1:0;
      if(target)s.strength=Math.min(1,s.strength+dt*6);
      if(s.strength!==target)world.userData.lightsAnimating=true;
      lampSlots[i].position.copy(s.position);lampSlots[i].intensity=7*s.strength;
      lampSlots[i].visible=s.strength>0;
    }
    flameTime.value=now/1000;
    const firePoses=flameMotion.poses(battle.flames,now);
    const fireMeshes=world.userData.fireMeshes??=[];
    const fires=[];
    // Record actual interpolated travel, so trails bend around bounces instead
    // of snapping into a straight line along the new heading.
    for(const {flame,pose,power} of firePoses){
      const id=flame.id??flame,position=new THREE.Vector3(pose.x,pose.floor+.4,pose.y);
      let trail=flameTrails.get(id);
      if(!trail){trail={samples:[],power};flameTrails.set(id,trail);}
      trail.power=power;trail.position=position;trail.updated=now;
      if(!trail.samples.length || now-trail.samples[0].time>=30){
        trail.samples.unshift({position:position.clone(),time:now});
      }
      fires.push({position,power});
    }
    let fireCursor=0;
    const drawPuff=(position,power,size)=>{
      let fire=fireMeshes[fireCursor++];
      if(!fire){
        fire=new THREE.Mesh(flamePlane,flameMaterial);
        fire.onBeforeRender=function(){flamePower.value=this.userData.firePower;flameMaterial.uniformsNeedUpdate=true;};
        fireMeshes[fireCursor-1]=fire;
      }
      if(!fire.parent)world.add(fire);
      fire.visible=true;fire.position.copy(position);
      // Camera-facing radial shading has no crossed-plane silhouette, even head-on.
      fire.quaternion.copy(camera.quaternion);fire.scale.setScalar(size);
      fire.userData.firePower=power;
    };
    for(const [id,trail] of flameTrails){
      trail.samples=trail.samples.filter(sample=>now-sample.time<300).slice(0,10);
      if(!trail.samples.length){flameTrails.delete(id);continue;}
      const size=1.9*Math.sqrt(trail.power);
      for(let i=trail.samples.length-1;i>=0;i--){
        const sample=trail.samples[i],fade=1-(now-sample.time)/300;
        drawPuff(sample.position,trail.power*fade*fade*.3,size*(.5+.4*fade));
      }
      if(now-trail.updated<35)drawPuff(trail.position,trail.power,size);
    }
    for(let i=fireCursor;i<fireMeshes.length;i++)fireMeshes[i].visible=false;
    world.userData.fires=fires;
    fires.sort((a,b)=>a.position.distanceToSquared(camera.position)-b.position.distanceToSquared(camera.position));
    for(let i=0;i<fireLights.length;i++){
      const light=fireLights[i],fire=fires[i];light.visible=!!fire;light.intensity=0;
      if(fire){light.position.copy(fire.position);const phase=fire.position.x*7.3+fire.position.z*13.1;
        light.intensity=3.5*fire.power*(1+.15*Math.sin(now*.017+phase)+.08*Math.sin(now*.031+phase));}
    }
    world.userData.fireFrame=Math.floor(now/33);
    waterTime.value=now/1000;world.userData.waterFrame=Math.floor(now/33);
    explosions.update(battle.explosions??[],now,camera);
    rain?.update(camera.position,now);
    if(appearance)appearance.render();else renderer.render(scene,camera);
    scene.background=dryBackground;scene.fog=dryFog;
    damageOverlay.render(player,now);
    ctx.canvas.webglDamage=true;
    ctx.drawImage(renderer.domElement,0,0,ctx.canvas.width,ctx.canvas.height);
    const ground=inventory.at(player.x,player.y,player.floor);
    if(ground){
      const icon=itemIcons.get(equipment.items[ground.id].image);
      ctx.fillStyle='#183e40';ctx.fillRect(8,200,128,128);
      ctx.strokeStyle='#b8b39a';ctx.lineWidth=4;ctx.strokeRect(10,202,124,124);
      if(icon){const scale=Math.min(112/icon.width,112/icon.height);ctx.drawImage(icon,72-icon.width*scale/2,264-icon.height*scale/2,icon.width*scale,icon.height*scale);}
    }
  }
  return {render,weather:!!rain,animating:(p,now)=>(characters.some(c=>c.player!==p&&!c.player.exited&&(c.player.fitness||!c.deathFinished))&&views.get(p)?.userData.characterFrame!==Math.floor(now/33))||explosions.active()||(flameTrails.size>0 && views.get(p)?.userData.fireFrame!==Math.floor(now/33))||(views.get(p)?.userData.fires?.length>0 && views.get(p).userData.fireFrame!==Math.floor(now/33))||(views.get(p)?.userData.hasWater && views.get(p).userData.waterFrame!==Math.floor(now/33))||damageOverlay.active(p,now)||views.get(p)?.userData.lightsAnimating||doorMotion.active()||blocks.active(now)||characters.some(c=>characterMotion.active(c.player,now))||motion.active(p,now)||liftViews.some(lift=>liftMotion.active(lift,now)),dispose(){decorations.dispose();designed.dispose();appearance?.dispose();shieldMaterial.dispose();explosions.dispose();flamePlane.dispose();flameMaterial.dispose();damageOverlay.dispose();for(const batch of allBatches)batch.mesh.dispose();allBatches.clear();for(const c of characters){c.mixer.stopAllAction();c.actor.traverse(o=>{if(o.isMesh){o.geometry.dispose();for(const m of Array.isArray(o.material)?o.material:[o.material]){for(const value of Object.values(m))if(value?.isTexture)value.dispose();m.dispose();}}});}skyTexture?.dispose();rain?.dispose();renderer.dispose();for(const geometry of movingGeometry)geometry.dispose();lampHousing.dispose();lampGlow.dispose();panelPlane.dispose();faceQuad.dispose();stairSides.dispose();for(const m of panels.values()){m.map.dispose();m.dispose();}cube.dispose();body.dispose();white.dispose();for(const m of Object.values(materials)){m.map?.dispose();m.normalMap?.dispose();m.roughnessMap?.dispose();m.bumpMap?.dispose();m.specularIntensityMap?.dispose();m.dispose();}}};
}
