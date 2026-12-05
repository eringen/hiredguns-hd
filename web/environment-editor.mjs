import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import * as THREE from 'three';
export function environmentEditor({panel,scene,renderer,getCamera,getProject,message}){
  const section=document.createElement('section');section.innerHTML=`<hr><h2>Glow painter</h2>
<label><input id="ee-paint" type="checkbox"> Paint on surfaces (disables camera drag)</label>
<label>Shape <select id="ee-shape"><option value="point">Point / circle</option><option value="stroke">Freehand stroke</option><option value="rectangle">Rectangle (drag)</option></select></label>
<label>Glow colour <input id="ee-color" type="color" value="#80ddff"></label>
<label>Brush radius (cells) <input id="ee-radius" type="number" min=".01" max="1" step=".01" value=".05"></label>
<label>Glow brightness <input id="ee-bright" type="range" min="0" max="5" step=".1" value="1"></label>
<label>Light intensity <input id="ee-power" type="range" min="0" max="20" step=".1" value="3"></label>
<label>Light reach (cells) <input id="ee-reach" type="number" min=".1" max="15" step=".1" value="3"></label>
<label>Placed glow <select id="ee-selected"><option value="">New glow</option></select></label><button id="ee-delete">Delete selected glow</button>
<hr><h2>Bloom</h2><label><input id="ee-bloom" type="checkbox"> Enable bloom</label><label>Bloom intensity <input id="ee-bloom-strength" type="range" min="0" max="3" step=".05" value=".8"></label><output id="ee-bloom-value">0.80</output><small> · affects glows and other bright surfaces</small>
<hr><h2>Level sky</h2><label>Panorama (equirectangular PNG/JPEG/WebP) <input id="ee-sky" type="file" accept="image/png,image/jpeg,image/webp"></label>
<label>Sky rotation <input id="ee-rotation" type="range" min="0" max="360" step="1" value="0"></label>
<label>Sky brightness <input id="ee-sky-bright" type="range" min="0" max="3" step=".05" value="1"></label><button id="ee-sky-reset">Restore original sky</button>`;panel.append(section);
  const $=id=>section.querySelector('#ee-'+id),group=new THREE.Group();group.userData.editorGlow=true;scene.add(group);
  const circle=new THREE.CircleGeometry(1,20),quad=new THREE.PlaneGeometry(1,1),ray=new THREE.Raycaster();
  const originalBackground=scene.background;let sky=null,drag=null;
  const project=()=>{const p=getProject();p.glows??=[];return p;};
  const settings=()=>({color:$('color').value,radius:Number($('radius').value),brightness:Number($('bright').value),intensity:Number($('power').value),reach:Number($('reach').value)});
  function clear(){for(const child of [...group.children]){child.material?.dispose();group.remove(child);}}
  function draw(){
    clear();
    for(const g of project().glows){
      const color=new THREE.Color(g.color).multiplyScalar(g.brightness);
      for(const p of g.points){
        const m=new THREE.Mesh(g.shape==='rectangle'?quad:circle,new THREE.MeshBasicMaterial({color,side:THREE.DoubleSide,toneMapped:false,depthWrite:false}));
        const normal=new THREE.Vector3(...p.normal);m.position.fromArray(p.position).addScaledVector(normal,.001);m.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),normal);
        if(g.shape==='rectangle')m.scale.set(g.width??g.radius*2,g.height??g.radius*2,1);else m.scale.setScalar(g.radius);
        m.userData.editorGlow=true;group.add(m);
      }
      if(g.points.length){const light=new THREE.PointLight(g.color,g.intensity,g.reach,2);const center=new THREE.Vector3();for(const p of g.points)center.add(new THREE.Vector3(...p.position));center.divideScalar(g.points.length).addScaledVector(new THREE.Vector3(...g.points[0].normal),.12);light.position.copy(center);group.add(light);}
    }
  }
  function list(){const selected=$('selected').value;$('selected').replaceChildren(new Option('New glow',''),...project().glows.map((g,i)=>new Option((i+1)+': '+g.shape,String(i))));$('selected').value=selected;}
  function hit(e){
    // Raycaster also returns meshes beneath hidden floor groups. Only visible
    // ancestors count, otherwise a hidden upper floor catches the brush in air.
    scene.updateMatrixWorld(true);getCamera().updateMatrixWorld(true);
    const r=renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2((e.clientX-r.left)*2/r.width-1,1-(e.clientY-r.top)*2/r.height),getCamera());
    return ray.intersectObjects(scene.children,true).find(h=>{
      if(!h.object.isMesh||!h.face)return false;
      for(let node=h.object;node;node=node.parent)if(!node.visible||node.userData.editorGlow)return false;
      const material=Array.isArray(h.object.material)?h.object.material[h.face.materialIndex]:h.object.material;
      return material?.visible!==false && !(material?.transparent && material.opacity<.95);
    });
  }
  function point(h){
    const normal=h.face.normal.clone().applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(h.object.matrixWorld));
    if(normal.dot(ray.ray.direction)>0)normal.negate();
    return {position:h.point.toArray(),normal:normal.toArray()};
  }
  const consume=e=>{e.preventDefault();e.stopImmediatePropagation();};
  renderer.domElement.addEventListener('pointerdown',e=>{
    if(!$('paint').checked||e.button!==0)return;consume(e);const h=hit(e);if(!h)return;
    if(project().glows.length>=16){message('Limit: 16 glow lights per level. Delete a glow to add another.');return;}
    const g={...settings(),shape:$('shape').value,points:[point(h)]};project().glows.push(g);drag={id:e.pointerId,g,start:h.point.clone(),object:h.object};renderer.domElement.setPointerCapture(e.pointerId);list();$('selected').value=String(project().glows.length-1);draw();
  },true);
  renderer.domElement.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return;consume(e);const h=hit(e);if(!h||h.object!==drag.object)return;const g=drag.g,current=point(h),first=g.points[0];
    // Do not bridge different faces of a box: that chord would float in space.
    const normal=new THREE.Vector3(...first.normal);
    if(normal.dot(new THREE.Vector3(...current.normal))<.999 || Math.abs(h.point.clone().sub(drag.start).dot(normal))>.002)return;
    if(g.shape==='stroke'&&g.points.length<300){const last=g.points.at(-1),a=new THREE.Vector3(...last.position),distance=a.distanceTo(h.point),steps=Math.min(40,Math.ceil(distance/Math.max(.01,g.radius*.7)));for(let i=1;i<=steps&&g.points.length<300;i++)g.points.push({position:a.clone().lerp(h.point,i/steps).toArray(),normal:last.normal});}
    else if(g.shape==='rectangle'){
      const normal=new THREE.Vector3(...g.points[0].normal),rotation=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,0,1),normal);
      const delta=h.point.clone().sub(drag.start).applyQuaternion(rotation.clone().invert());g.width=Math.max(.01,Math.abs(delta.x));g.height=Math.max(.01,Math.abs(delta.y));g.points[0].position=drag.start.clone().lerp(h.point,.5).toArray();
    }
    draw();
  },true);
  for(const type of ['pointerup','pointercancel'])renderer.domElement.addEventListener(type,e=>{if(!drag||drag.id!==e.pointerId)return;consume(e);drag=null;message('Glow placed. Save in browser or export the project to keep it.');},true);
  $('selected').onchange=()=>{const g=project().glows[Number($('selected').value)];if($('selected').value===''||!g)return;for(const [id,key] of [['color','color'],['radius','radius'],['bright','brightness'],['power','intensity'],['reach','reach']])$(id).value=g[key];};
  for(const id of ['color','radius','bright','power','reach'])$(id).oninput=()=>{if($('selected').value==='')return;const g=project().glows[Number($('selected').value)];if(g){Object.assign(g,settings());draw();}};
  $('delete').onclick=()=>{if($('selected').value==='')return;project().glows.splice(Number($('selected').value),1);$('selected').value='';list();draw();};
  async function loadSky(){sky?.dispose();sky=null;const s=project().sky;if(s?.url){sky=await new THREE.TextureLoader().loadAsync(s.url);sky.colorSpace=THREE.SRGBColorSpace;sky.mapping=THREE.EquirectangularReflectionMapping;scene.background=sky;}else scene.background=originalBackground;scene.backgroundRotation.y=(s?.rotation??0)*Math.PI/180;scene.backgroundIntensity=s?.brightness??1;$('rotation').value=s?.rotation??0;$('sky-bright').value=s?.brightness??1;}
  $('sky').onchange=async()=>{try{const file=$('sky').files[0];if(!file)return;const url=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.readAsDataURL(file);});project().sky={url,rotation:0,brightness:1};await loadSky();message('Sky loaded for this level.');}catch(e){message(e.message);}};
  for(const id of ['rotation','sky-bright'])$(id).oninput=()=>{if(!project().sky)return;project().sky.rotation=Number($('rotation').value);project().sky.brightness=Number($('sky-bright').value);scene.backgroundRotation.y=project().sky.rotation*Math.PI/180;scene.backgroundIntensity=project().sky.brightness;};
  $('sky-reset').onclick=async()=>{delete project().sky;await loadSky();};
  let composer=null,renderPass=null,bloomPass=null,lastWidth=0,lastHeight=0;
  function syncBloom(){
    const b=project().bloom??{enabled:false,strength:.8};
    $('bloom').checked=!!b.enabled;$('bloom-strength').value=b.strength;
    $('bloom-value').textContent=Number(b.strength).toFixed(2);
  }
  for(const id of ['bloom','bloom-strength'])$(id).oninput=()=>{
    project().bloom={enabled:$('bloom').checked,strength:Number($('bloom-strength').value)};syncBloom();
  };
  return {
    render(){
      const settings=project().bloom;
      if(!settings?.enabled){renderer.render(scene,getCamera());return;}
      if(!composer){
        composer=new EffectComposer(renderer);renderPass=new RenderPass(scene,getCamera());
        bloomPass=new UnrealBloomPass(new THREE.Vector2(1,1),.8,.4,.85);
        composer.addPass(renderPass);composer.addPass(bloomPass);composer.addPass(new OutputPass());
      }
      const size=renderer.getSize(new THREE.Vector2());
      if(size.x!==lastWidth||size.y!==lastHeight){composer.setSize(size.x,size.y);lastWidth=size.x;lastHeight=size.y;}
      renderPass.camera=getCamera();bloomPass.strength=Math.max(0,Math.min(3,Number(settings.strength)||0));composer.render();
    },
    async reload(){list();draw();syncBloom();await loadSky();}
  };
}
