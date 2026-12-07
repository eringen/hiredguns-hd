// Authoring data is optional. Legacy mission planes remain the unchanged baseline.
export const faces = ['east','west','up','down','south','north'];
const fail = message => { throw new Error('Level design: ' + message); };
const number = (v,min,max) => Number.isFinite(v) && v>=min && v<=max;
const integer = (v,min,max) => Number.isInteger(v) && number(v,min,max);
const vector = (v,n,min,max) => Array.isArray(v) && v.length===n && v.every(x=>number(x,min,max));
const name = v => typeof v==='string' && !['__proto__','constructor','prototype'].includes(v) && /^[a-zA-Z0-9_-]{1,64}$/.test(v);
export const cellKey = (map,[x,y,z]) => (z*map.depth+y)*map.width+x;
export const cellPosition = (map,key) => [key%map.width,Math.floor(key/map.width)%map.depth,Math.floor(key/(map.width*map.depth))];
export function validateAppearance(project){
  if(!project)return;
  if(project.version!==1||!project.surfaces||typeof project.surfaces!=='object')fail('invalid appearance project');
  for(const s of Object.values(project.surfaces))for(const l of [s.base,s.overlay])if(!l||!number(l.scale,.01,1000)||!number(l.x,-10000,10000)||!number(l.y,-10000,10000)||!number(l.angle,-36000,36000)||!l.textures)fail('invalid global surface mapping');
  if(project.glows!==undefined&&(!Array.isArray(project.glows)||project.glows.length>16||project.glows.some(g=>!Array.isArray(g.points)||g.points.length>300||g.points.some(p=>!vector(p.position,3,-10000,10000)||!vector(p.normal,3,-1,1)))))fail('invalid glow data');
}
export function validateDesign(map) {
  const d=map.design;if(d===undefined)return;
  if(d?.version!==1)fail('unsupported version');
  const cell=c=>Array.isArray(c)&&c.length===3&&c.every((v,i)=>integer(v,0,[map.width,map.depth,map.height][i]-1));
  const list=(v,label,max)=>{if(!Array.isArray(v)||v.length>max)fail('invalid '+label);return v;};
  const groups=d.groups??{},materials=d.materials??{};
  if(!groups||Array.isArray(groups)||!materials||Array.isArray(materials))fail('invalid groups or materials');
  for(const [id,g] of Object.entries(groups)){
    if(!name(id)||!list(g.cells,'group cells',map.width*map.depth*map.height).length||g.cells.some(c=>!cell(c)))fail('invalid group '+id);
  }
  for(const [id,m] of Object.entries(materials)){
    if(!name(id)||!m||!['standard','emissive','unlit'].includes(m.shader??'standard'))fail('invalid material '+id);
    for(const channel of ['url','normal','roughnessMap'])if(m[channel]!==undefined&&(typeof m[channel]!=='string'||!m[channel].length))fail('invalid texture URL');
    if(m.color!==undefined&&!/^#[0-9a-f]{6}$/i.test(m.color))fail('invalid material colour');
    for(const k of ['roughness','metalness','opacity'])if(m[k]!==undefined&&!number(m[k],0,1))fail('invalid '+k);
    if(m.intensity!==undefined&&!number(m.intensity,0,10))fail('invalid emissive intensity');
    if(m.footstep!==undefined&&!['auto','stone','dirt','metal','water','silent'].includes(m.footstep))fail('invalid footstep profile');
    if(m.contact!==undefined&&typeof m.contact!=='string')fail('invalid contact sample');
    const t=m.mapping??{};
    if(t.projection!==undefined&&!['planar','box'].includes(t.projection))fail('invalid texture projection');
    if(!['world','cell','group'].includes(t.space??'world') || (t.scale!==undefined&&!vector(t.scale,2,.01,1000)) || (t.offset!==undefined&&!vector(t.offset,2,-10000,10000)) || (t.rotation!==undefined&&!number(t.rotation,-36000,36000)))fail('invalid mapping for '+id);
  }
  for(const a of list(d.surfaces??[],'surfaces',4096)){
    if(!Object.hasOwn(materials,a.material))fail('unknown material '+a.material);
    if(a.group!==undefined ? !Object.hasOwn(groups,a.group) : !list(a.cells,'surface cells',map.width*map.depth*map.height).length||a.cells.some(c=>!cell(c)))fail('invalid surface selection');
    if(a.surface!==undefined&&typeof a.surface!=='string')fail('invalid surface type');
    if(a.faces!==undefined&&(!list(a.faces,'faces',6).length||a.faces.some(f=>!faces.includes(f))))fail('invalid surface faces');
  }
  const overrides=new Set();
  for(const c of list(d.cells??[],'cell overrides',map.width*map.depth*map.height)){
    if(!cell(c.cell))fail('invalid cell override');
    const key=cellKey(map,c.cell);if(overrides.has(key))fail('duplicate cell override');overrides.add(key);
    for(const plane of ['terrain','automap','contents'])if(c[plane]!==undefined&&!integer(c[plane],0,0xffffffff))fail('invalid '+plane+' word');
  }
  const ids=new Set(),occupied=new Set(),slots=new Set();
  for(const e of list(d.entities??[],'entities',2048)){
    if(!name(e.id)||ids.has(e.id)||!cell(e.cell))fail('invalid or duplicate entity '+e.id);ids.add(e.id);
    if(!['monster','loot','button','lift','sign','light','decoration','decal'].includes(e.kind))fail('unknown entity kind');
    if(['monster','loot','button','lift'].includes(e.kind)){
      const key=cellKey(map,e.cell);if(occupied.has(key))fail('overlapping gameplay placements');occupied.add(key);
    }
    if(e.kind==='monster'){
      if(!integer(e.type,0,255)||!integer(e.health??65535,1,1000000000)||!integer(e.shield??0,0,1000000000)||!integer(e.direction??0,0,3)||!integer(e.delay??0,0,4095))fail('invalid monster');
    }
    if(e.kind==='loot'&&(!integer(e.item,0,255)||!integer(e.ammo??0,0,255)||!integer(e.damage??0,0,255)))fail('invalid loot');
    if(e.kind==='button'||e.kind==='lift'){
      const slot=e.kind+':'+e.slot;
      if(!integer(e.slot,0,31)||slots.has(slot))fail('invalid or duplicate machinery slot');slots.add(slot);
    }
    if(e.kind==='button')for(const action of [e.press,e.release]){
      if(!action||![0,1,2,3,4,5,6,7,9,10,11,12,14,15,16,17,18].includes(action.op)||!integer(action.target,0,action.op<=7?map.width*map.depth*map.height-1:31))fail('invalid button action');
    }
    if(e.kind==='lift'&&(!integer(e.min,0,e.cell[2])||!integer(e.max,e.cell[2],map.height-1)||e.max<=e.min||!integer(e.direction??0,0,2)||!integer(e.auto??3,0,3)||!cellKey(map,e.cell)))fail('invalid lift shaft');
    if(e.kind==='light'&&(!number(e.intensity??3,0,100)||!number(e.reach??5,.1,100)))fail('invalid light');
    if(['sign','decal'].includes(e.kind)&&(!faces.includes(e.face??'south')||!vector(e.size??[.8,.4],2,.01,100)))fail('invalid panel');
    if(e.kind==='sign'&&(typeof e.text!=='string'||e.text.length>400))fail('invalid sign text');
    if(e.kind==='decoration'&&(!['dirt','stones','debris','model'].includes(e.shape??'stones')||(e.shape==='model'&&typeof e.url!=='string')||!vector(e.size??[1,1,1],3,.01,100)))fail('invalid decoration');
    if(e.offset!==undefined&&!vector(e.offset,3,-100,100))fail('invalid placement offset');
    if(e.rotation!==undefined&&!number(e.rotation,-36000,36000))fail('invalid rotation');
    if(e.color!==undefined&&!/^#[0-9a-f]{6}$/i.test(e.color))fail('invalid entity colour');
    if(e.opacity!==undefined&&!number(e.opacity,0,1))fail('invalid opacity');
    if(e.material!==undefined&&!Object.hasOwn(materials,e.material))fail('unknown decoration material');
    if(e.url!==undefined&&typeof e.url!=='string')fail('invalid asset URL');
  }
  if((d.entities??[]).filter(e=>e.kind==='light').length>16)fail('maximum 16 placed lights');
  for(const [id,c] of Object.entries(d.audio?.characters??{}))if(!integer(Number(id),0,11)||!number(c.pitch??1,.1,4)||!number(c.volume??1,0,2)||(c.sample!==undefined&&typeof c.sample!=='string'))fail('invalid character footstep');
}

export function compileDesign(source) {
  validateAppearance(source.presentation?.project);
  validateDesign(source);if(!source.design)return source;
  const map={...source,terrain:[...source.terrain],automap:[...source.automap],contents:[...source.contents],buttons:structuredClone(source.buttons),lifts:structuredClone(source.lifts),monsterSpawns:{}};
  for(const c of source.design.cells??[])for(const plane of ['terrain','automap','contents'])if(c[plane]!==undefined)map[plane][cellKey(map,c.cell)]=c[plane];
  for(const e of source.design.entities??[]){
    const k=cellKey(map,e.cell);
    if(e.kind==='monster'){
      if(map.terrain[k]&2)fail('monster '+e.id+' needs an open cell');
      map.terrain[k]=(map.terrain[k]&~(15<<28))|32;
      map.automap[k]=((map.automap[k]&4095)|(e.type<<12)|((e.delay??0)<<20))>>>0;
      map.monsterSpawns[k]={health:e.health??65535,shield:e.shield??0,direction:e.direction??0,id:e.id};
    }else if(e.kind==='loot'){
      map.terrain[k]=((map.terrain[k]&~(15<<28))|32|(2<<28))>>>0;
      map.contents[k]=((map.contents[k]&0xff000000)|e.item|((e.damage??0)<<8)|((e.ammo??0)<<16))>>>0;
    }else if(e.kind==='button'){
      map.buttons[e.slot]={used:255,actions:[e.press.op,e.release.op],targets:[e.press.target,e.release.target]};
      map.terrain[k]=((map.terrain[k]&~((3<<19)|(31<<23)))|8|(2<<19)|(e.slot<<23))>>>0;
    }else if(e.kind==='lift'){
      const [x,y,height]=e.cell,previous=map.lifts[e.slot];
      if(previous?.key&&previous.key!==k)map.terrain[previous.key]&=~(1|(3<<9));
      map.lifts[e.slot]={key:k,height,min:e.min,max:e.max,dir:e.direction??0,weight:1,up:0,down:0,auto:e.auto??3};
      for(let z=e.min;z<=e.max;z++){
        const key=cellKey(map,[x,y,z]);map.terrain[key]&=~(1|(3<<9)|2|(63<<11)|64);
        if(z<height)map.terrain[key]|=2|(7<<11);
      }
      map.terrain[k]|=1|(2<<9);
    }
  }
  return map;
}
