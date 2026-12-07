import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

// These meshes never enter readLevel's terrain or any gameplay occupancy table.
export async function designDecor({level,scene,surfaces,editor=false}){
  const root=new THREE.Group();root.userData.designDecor=true;scene.add(root);
  const loader=new THREE.TextureLoader(),models=new GLTFLoader();
  const normals={north:[0,0,-1],south:[0,0,1],east:[1,0,0],west:[-1,0,0],up:[0,1,0],down:[0,-1,0]};
  const basic=new THREE.MeshStandardMaterial({color:'#887660',roughness:.95});
  for(const e of level.design?.entities??[]){
    if(!['sign','decal','decoration','light'].includes(e.kind)&&!editor)continue;
    const group=new THREE.Group();group.userData.entityId=e.id;group.userData.floor=e.cell[2];root.add(group);
    const [x,y,z]=e.cell;group.position.set(x,z,y);if(e.offset)group.position.add(new THREE.Vector3(...e.offset));
    if(e.kind==='light'){
      const light=new THREE.PointLight(e.color??'#ffe0b0',e.intensity??3,e.reach??5,2);group.add(light);light.position.y=.5;
      if(editor)group.add(new THREE.Mesh(new THREE.SphereGeometry(.06),new THREE.MeshBasicMaterial({color:light.color})));
    }else if(e.kind==='sign'||e.kind==='decal'){
      let map;
      if(e.kind==='sign'){
        const c=document.createElement('canvas');c.width=512;c.height=256;const ctx=c.getContext('2d');ctx.fillStyle='#172322';ctx.fillRect(0,0,512,256);ctx.fillStyle=e.color??'#f0e2b7';ctx.font='bold 40px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
        const lines=e.text.split('\n');lines.forEach((line,i)=>ctx.fillText(line,256,128+(i-(lines.length-1)/2)*48,480));map=new THREE.CanvasTexture(c);
      }else if(e.url)map=await loader.loadAsync(e.url);
      if(map)map.colorSpace=THREE.SRGBColorSpace;
      const mat=new THREE.MeshStandardMaterial({map,color:e.kind==='sign'?'#ffffff':e.color??'#66503d',transparent:true,opacity:e.opacity??1,roughness:1,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,side:THREE.DoubleSide});
      const panel=new THREE.Mesh(new THREE.PlaneGeometry(...(e.size??[.8,.4])),mat),normal=new THREE.Vector3(...normals[e.face??'south']);
      panel.position.y=.5;panel.position.addScaledVector(normal,.505);panel.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),normal);panel.rotateZ((e.rotation??0)*Math.PI/180);group.add(panel);
    }else if(e.kind==='decoration'){
      if(e.shape==='model')group.add((await models.loadAsync(e.url)).scene);
      else{
        const mat=e.material?surfaces.material(e.material,basic):basic.clone();if(e.color)mat.color.set(e.color);
        // Deterministic scatter: exporting or reopening never moves the debris.
        let seed=[...e.id].reduce((a,c)=>(a*31+c.charCodeAt(0))>>>0,1);const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
        const count=e.shape==='dirt'?1:7;
        for(let i=0;i<count;i++){
          const geometry=e.shape==='debris'?new THREE.BoxGeometry(.18,.06,.27):new THREE.DodecahedronGeometry(e.shape==='dirt'?.48:.07+rand()*.09,0);
          const m=new THREE.Mesh(geometry,mat);m.position.set(count===1?0:(rand()-.5)*.7,e.shape==='dirt'?.025:.04,count===1?0:(rand()-.5)*.7);if(e.shape==='dirt')m.scale.y=.13;m.rotation.y=rand()*Math.PI;m.castShadow=m.receiveShadow=true;group.add(m);
        }
      }
      group.scale.fromArray(e.size??[1,1,1]);group.rotation.y=(e.rotation??0)*Math.PI/180;
    }else if(editor){
      const colors={monster:0xff7755,loot:0x99dd66,lift:0xffcc33,button:0x66aaff};
      const marker=new THREE.Mesh(new THREE.OctahedronGeometry(.16),new THREE.MeshBasicMaterial({color:colors[e.kind]??0xffffff,wireframe:true}));marker.position.y=.4;group.add(marker);
      if(e.kind==='monster'&&e.shield){const shield=new THREE.Mesh(new THREE.SphereGeometry(.25,12,8),new THREE.MeshBasicMaterial({color:0x55bbff,wireframe:true,transparent:true,opacity:.4}));shield.position.y=.4;group.add(shield);}
    }
  }
  root.dispose=()=>{const geometries=new Set(),materials=new Set(),textures=new Set();root.traverse(o=>{if(o.geometry)geometries.add(o.geometry);for(const m of o.material?(Array.isArray(o.material)?o.material:[o.material]):[]){materials.add(m);for(const v of Object.values(m))if(v?.isTexture)textures.add(v);}});for(const t of textures)t.dispose();for(const m of materials)m.dispose();for(const g of geometries)g.dispose();basic.dispose();scene.remove(root);};
  return root;
}
