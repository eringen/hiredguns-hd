import {cellKey} from './level-design.mjs';

export const footstepProfiles={
  stone:{volume:1,cutoff:9000,filter:'lowpass',resonance:.7},
  dirt:{volume:.65,cutoff:1600,filter:'lowpass',resonance:.7},
  metal:{volume:.9,cutoff:650,filter:'highpass',resonance:1.5,layer:'MetalClang',layerVolume:.07},
  water:{volume:.6,cutoff:700,filter:'lowpass',resonance:1},
  silent:{volume:0,cutoff:9000,filter:'lowpass',resonance:.7}
};
const assignments=new WeakMap();
function index(level){
  if(assignments.has(level))return assignments.get(level);
  const byCell=new Map();
  for(const a of level.design?.surfaces??[]){
    if(a.faces&&!a.faces.includes('up'))continue;
    if(a.surface&&!['*','floors','ground','metal','stairTreads','landings','elevator','caps'].includes(a.surface))continue;
    for(const c of a.group?level.design.groups[a.group].cells:a.cells){const k=cellKey(level,c);if(!byCell.has(k))byCell.set(k,[]);byCell.get(k).push(a);}
  }
  assignments.set(level,byCell);return byCell;
}
export function footstepCue(level,character,x,y,floor){
  const c=level.cell(x,y,floor),below=floor?level.cell(x,y,floor-1):null;
  const native=c.floorType===0?'dirt':c.floorType===2?'metal':'stone';
  const surface=c.floorType===0?'ground':c.floorType===2?'metal':'floors';
  const support=c.floorType===null&&below?.blockType===0?[x,y,floor-1]:[x,y,floor];
  const candidates=index(level).get(cellKey(level,support))??[];
  const a=candidates.findLast(a=>!a.surface||a.surface==='*'||a.surface===surface||a.surface==='caps'||(surface==='metal'&&a.surface==='elevator')||['stairTreads','landings'].includes(a.surface));
  const material=a?level.design.materials[a.material]:null;
  const profile=(c.terrain&4)?'water':material?.footstep&&material.footstep!=='auto'?material.footstep:native;
  const p=footstepProfiles[profile]??footstepProfiles.stone;
  const actor=level.design?.audio?.characters?.[character.id]??{};
  return {name:actor.sample||'step',period:character.stepPeriod,volume:63*p.volume*(actor.volume??1),effect:{filter:p.filter,cutoff:p.cutoff,resonance:p.resonance,rate:actor.pitch??1,layer:material?.contact||p.layer,layerVolume:material?.contact ? .25 : p.layerVolume},profile};
}
export function playFootstep(sound,level,player,channel=0){
  const c=footstepCue(level,player.character,player.x,player.y,player.floor);sound(c.name,c.period,channel,c.volume,0,c.effect);
}
export async function loadFootstepAudio(level){
  const urls=new Set([...Object.values(level.design?.materials??{}).map(m=>m.contact),...Object.values(level.design?.audio?.characters??{}).map(c=>c.sample)].filter(Boolean));
  if(!urls.size)return {};
  const decoder=new OfflineAudioContext(2,1,44100);
  return Object.fromEntries(await Promise.all([...urls].map(async url=>{const r=await fetch(url);if(!r.ok)throw Error('Could not load footstep '+url);return [url,{audio:await decoder.decodeAudioData(await r.arrayBuffer()),playbackRate:1}];})));
}
