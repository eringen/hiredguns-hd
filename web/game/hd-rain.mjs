import * as THREE from '../vendor/three/three.module.js';

// One draw call per view. Absolute time keeps the four cameras' weather in sync.
export function createRain(level,scene){
  const count=500,positions=new Float32Array(count*6);
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.BufferAttribute(positions,3).setUsage(THREE.DynamicDrawUsage));
  const material=new THREE.LineBasicMaterial({color:0xa1bdcc,transparent:true,opacity:.32,depthWrite:false});
  const rain=new THREE.LineSegments(geometry,material);rain.frustumCulled=false;scene.add(rain);
  const hash=n=>{const v=Math.sin(n*127.1+311.7)*43758.5453;return v-Math.floor(v);};
  function update(camera,now){
    const heights=new Map(),time=now/1000;
    function roof(x,y){
      const cx=Math.floor(x+.5),cy=Math.floor(y+.5),key=cy*level.width+cx;
      if(cx<0||cy<0||cx>=level.width||cy>=level.depth)return Infinity;
      if(!heights.has(key)){
        let top=0;
        for(let z=0;z<level.height;z++){
          const c=level.cell(cx,cy,z);
          if(c.floorType!==null && c.floorType!==1)top=Math.max(top,z+.02);
          if(c.blockType===0||c.blockType===1)top=Math.max(top,z+1);
        }
        heights.set(key,top);
      }
      return heights.get(key);
    }
    const baseX=Math.floor(camera.x/8)*8,baseZ=Math.floor(camera.z/8)*8;
    for(let i=0;i<count;i++){
      const x=baseX-8+hash(i*3)*24,z=baseZ-8+hash(i*3+1)*24;
      const y=camera.y+6-((time*6+hash(i*3+2)*9)%9),floor=roof(x,z),at=i*6;
      const visible=y>floor+.03;
      positions.set([x,visible?y:-100,z,x+.025,visible?Math.max(floor+.03,y-.22):-100,z+.01],at);
    }
    geometry.attributes.position.needsUpdate=true;
  }
  return {update,dispose(){scene.remove(rain);geometry.dispose();material.dispose();}};
}
