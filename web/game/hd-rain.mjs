import * as THREE from '../vendor/three/three.module.js';

// One draw call per view. Absolute time keeps the four cameras' weather in sync.
export function createRain(level,scene){
  const count=500,positions=new Float32Array(count*6);
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.BufferAttribute(positions,3).setUsage(THREE.DynamicDrawUsage));
  const material=new THREE.LineBasicMaterial({color:0xa1bdcc,transparent:true,opacity:.32,depthWrite:false});
  const rain=new THREE.LineSegments(geometry,material);rain.frustumCulled=false;scene.add(rain);
  const hash=n=>{const v=Math.sin(n*127.1+311.7)*43758.5453;return v-Math.floor(v);};
  const ox=new Float32Array(count),oz=new Float32Array(count),ophase=new Float32Array(count);
  for(let i=0;i<count;i++){ox[i]=-8+hash(i*3)*24;oz[i]=-8+hash(i*3+1)*24;ophase[i]=hash(i*3+2)*9;}
  const width=level.width,depth=level.depth,height=level.height;
  const staticRoofs=new Float32Array(width*depth);
  staticRoofs.fill(-1);
  const columnCount=width*depth;
  const roofBits=1|(3<<9)|2|(63<<11);
  const unsubscribe=level.onTerrainChange((key,previous,next)=>{
    if((previous^next)&roofBits)staticRoofs[key%columnCount]=-1;
  });
  function staticRoof(cx,cy){
    const idx=cy*width+cx;
    let top=staticRoofs[idx];
    if(top<0){
      top=0;
      for(let z=0;z<height;z++){
        const c=level.cell(cx,cy,z);
        if(c.floorType!==null && c.floorType!==1 && z+.02>top)top=z+.02;
        if(c.blockType===0 && z+1>top)top=z+1;
      }
      staticRoofs[idx]=top;
    }
    return top;
  }
  const pushableRoofs=new Map();
  let lastPushTime=-1;
  function update(camera,now){
    if(now!==lastPushTime){
      lastPushTime=now;
      pushableRoofs.clear();
      const pushables=level.pushables;
      if(pushables){
        const layerSize=width*depth;
        for(let i=0;i<pushables.length;i++){
          const key=pushables[i].key;
          const z=Math.floor(key/layerSize),rem=key-z*layerSize;
          const prev=pushableRoofs.get(rem)??0;
          if(z+1>prev)pushableRoofs.set(rem,z+1);
        }
      }
    }
    const time=now/1000;
    const baseX=Math.floor(camera.x/8)*8,baseZ=Math.floor(camera.z/8)*8;
    const camY=camera.y+6,fall=time*6;
    for(let i=0;i<count;i++){
      const x=baseX+ox[i],z=baseZ+oz[i];
      const cx=Math.floor(x+.5),cy=Math.floor(z+.5);
      let floor=Infinity;
      if(cx>=0&&cy>=0&&cx<width&&cy<depth){
        floor=staticRoof(cx,cy);
        const pr=pushableRoofs.get(cy*width+cx);
        if(pr!==undefined && pr>floor)floor=pr;
      }
      const y=camY-((fall+ophase[i])%9),at=i*6;
      const limit=floor+.03;
      if(y>limit){
        positions[at]=x;positions[at+1]=y;positions[at+2]=z;
        positions[at+3]=x+.025;positions[at+4]=y-.22>limit?y-.22:limit;positions[at+5]=z+.01;
      }else{
        positions[at]=x;positions[at+1]=-100;positions[at+2]=z;
        positions[at+3]=x+.025;positions[at+4]=-100;positions[at+5]=z+.01;
      }
    }
    geometry.attributes.position.needsUpdate=true;
  }
  return {update,dispose(){unsubscribe();scene.remove(rain);geometry.dispose();material.dispose();}};
}
