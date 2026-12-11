import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import * as THREE from 'three';
// Shared rendering only; the authoring controls live under tools/level-editor.
export function createEnvironment({scene,renderer,getCamera,getProject}){
  const group=new THREE.Group();group.userData.editorGlow=true;scene.add(group);
  const circle=new THREE.CircleGeometry(1,20),quad=new THREE.PlaneGeometry(1,1);
  const originalBackground=scene.background;let sky=null;
  const project=()=>getProject();
  function clear(){for(const child of [...group.children]){child.material?.dispose();group.remove(child);}}
  function draw(){
    clear();
    for(const g of (project().glows??[])){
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
  async function loadSky(){sky?.dispose();sky=null;const s=project().sky;if(s?.url){sky=await new THREE.TextureLoader().loadAsync(s.url);sky.colorSpace=THREE.SRGBColorSpace;sky.mapping=THREE.EquirectangularReflectionMapping;scene.background=sky;}else scene.background=originalBackground;scene.backgroundRotation.y=(s?.rotation??0)*Math.PI/180;scene.backgroundIntensity=s?.brightness??1;}
  let composer=null,renderPass=null,bloomPass=null,lastWidth=0,lastHeight=0;
  const sizeVec=new THREE.Vector2();
  return {draw,loadSky,
    render(){
      const settings=project().bloom;
      if(!settings?.enabled){renderer.render(scene,getCamera());return;}
      if(!composer){
        composer=new EffectComposer(renderer);renderPass=new RenderPass(scene,getCamera());
        bloomPass=new UnrealBloomPass(new THREE.Vector2(1,1),.8,.4,.85);
        composer.addPass(renderPass);composer.addPass(bloomPass);composer.addPass(new OutputPass());
      }
      const size=renderer.getSize(sizeVec);
      if(size.x!==lastWidth||size.y!==lastHeight){composer.setSize(size.x,size.y);lastWidth=size.x;lastHeight=size.y;}
      renderPass.camera=getCamera();bloomPass.strength=Math.max(0,Math.min(3,Number(settings.strength)||0));composer.render();
    },
    async reload(){draw();await loadSky();},
    dispose(){clear();scene.remove(group);circle.dispose();quad.dispose();sky?.dispose();for(const pass of composer?.passes??[])pass.dispose?.();composer?.dispose();}
  };
}
