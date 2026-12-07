import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readLevel,formatLevel} from '../web/game/level.mjs';
import {validateDesign,cellKey} from '../web/game/level-design.mjs';
import {inventorySession} from '../web/game/inventory.mjs';
import {combat} from '../web/game/combat.mjs';
import {machinery} from '../web/game/machinery.mjs';
import {footstepCue} from '../web/game/footsteps.mjs';
import {movementAudio} from '../web/game/samples.mjs';
const equipment=JSON.parse(readFileSync(new URL('../web/equipment.json',import.meta.url)));
function fixture(){
  const map=JSON.parse(readFileSync(new URL('../web/maps/7.json',import.meta.url)));
  map.terrain.fill(1|(3<<9));map.automap.fill(0);map.contents.fill(0);
  map.buttons=Array.from({length:32},()=>({used:0,actions:[0,0],targets:[0,0]}));
  map.lifts=Array.from({length:32},()=>({key:0}));map.doors=Array.from({length:32},()=>({key:0}));
  map.starts=[{x:10,y:10,floor:1},{x:9,y:10,floor:1},{x:9,y:11,floor:1},{x:9,y:12,floor:1}];
  map.design={version:1,groups:{},materials:{},surfaces:[],cells:[],entities:[]};return map;
}
test('all 47 legacy maps round trip without authored changes',()=>{
  for(let id=1;id<=47;id++){
    const map=JSON.parse(readFileSync(new URL(`../web/maps/${id}.json`,import.meta.url)));
    assert.deepEqual(JSON.parse(formatLevel(map)),map);const level=readLevel(map);
    const p=map.starts[0],key=cellKey(map,[p.x,p.y,p.floor]);assert.equal(level.cell(p.x,p.y,p.floor).terrain,map.terrain[key]);
  }
});
test('authoring overlays preserve source data and room isolation',()=>{
  const map=fixture();map.design.entities=[{id:'loot',kind:'loot',cell:[10,11,1],item:28,ammo:20,damage:7}];
  const before=structuredClone(map),a=readLevel(map),b=readLevel(map);
  const bag=inventorySession(a,equipment);assert.deepEqual(bag.at(10,11,1),{id:28,ammo:20,damage:7});
  a.setTerrain(cellKey(map,[10,11,1]),0);assert.notEqual(a.cell(10,11,1).terrain,b.cell(10,11,1).terrain);assert.deepEqual(map,before);
});
test('monster health, shields and facing participate in combat and saved state',()=>{
  const map=fixture();map.design.entities=[{id:'guard',kind:'monster',cell:[11,10,1],type:33,health:300000,shield:1000,direction:3}];
  const level=readLevel(map),bag=inventorySession(level,equipment),battle=combat(level,equipment,bag,()=>{});battle.start();
  const guard=battle.at(11,10,1);assert.equal(guard.fitness,300000);assert.equal(guard.shield,1000);assert.equal(guard.dir,3);
  const gun=equipment.items.findIndex(i=>i?.category===0&&i.damagePerHit&&i.burst),def=equipment.items[gun];
  Object.assign(bag.players[0],{dir:1,held:{id:gun,ammo:1,damage:0}});battle.use(bag.players[0]);
  const damage=Math.floor(def.damagePerHit*def.burst*512/equipment.monsters[33].physique)*100;
  assert.equal(guard.shield,Math.max(0,1000-damage));assert.equal(guard.fitness,300000-Math.max(0,damage-1000));
  const saved=structuredClone(battle.snapshot());battle.restore(saved);assert.equal(battle.at(11,10,1).shield,saved.actors[0].shield);
});
test('a placed button operates a placed lift and carries its rider',()=>{
  const map=fixture();map.design.entities=[{id:'lift',kind:'lift',cell:[8,8,1],slot:0,min:1,max:3,auto:0},{id:'switch',kind:'button',cell:[8,9,1],slot:0,press:{op:9,target:0},release:{op:11,target:0}}];
  const level=readLevel(map),bag=inventorySession(level,equipment),p=bag.players[0];Object.assign(p,{x:8,y:8,floor:1});
  const machines=machinery(level,bag.players);machines.panel(8,9,1);assert.equal(level.lifts[0].dir,1);assert.equal(machines.liftsTick(),true);assert.equal(p.floor,2);assert.equal(level.lifts[0].height,2);
});
test('decorations, stains, signs and lights do not change collision planes',()=>{
  const map=fixture();map.design.entities=[{id:'rocks',kind:'decoration',cell:[10,10,1],shape:'stones'},{id:'stain',kind:'decal',cell:[10,10,1],face:'north',size:[1,1]},{id:'sign',kind:'sign',cell:[10,10,1],text:'Storage'},{id:'lamp',kind:'light',cell:[10,10,1]}];
  const level=readLevel(map);for(let i=0;i<map.terrain.length;i++){const x=i%map.width,y=Math.floor(i/map.width)%map.depth,z=Math.floor(i/(map.width*map.depth));assert.equal(level.cell(x,y,z).terrain,map.terrain[i]);}
});
test('surface footsteps retain each character sample, pitch and volume',()=>{
  const map=fixture();map.design.groups.deck={cells:[[10,10,1],[11,10,1]]};map.design.materials.steel={footstep:'metal',contact:'/art/audio/custom-metal.wav'};map.design.surfaces=[{group:'deck',material:'steel',faces:['up']}];
  map.design.audio={characters:{0:{sample:'/art/audio/boots.wav',pitch:.8,volume:.5}}};const level=readLevel(map);
  const cue=footstepCue(level,equipment.characters[0],10,10,1);assert.equal(cue.profile,'metal');assert.equal(cue.name,'/art/audio/boots.wav');assert.equal(cue.period,equipment.characters[0].stepPeriod);assert.equal(cue.effect.rate,.8);assert.equal(cue.effect.layer,'/art/audio/custom-metal.wav');assert.equal(cue.volume,63*.9*.5);
  const other=footstepCue(level,equipment.characters[1],10,10,1);assert.equal(other.name,'step');assert.equal(other.effect.rate,1);assert.equal(other.period,equipment.characters[1].stepPeriod);
  assert.equal(footstepCue(level,equipment.characters[0],12,10,1).profile,'stone');
  level.setTerrain(cellKey(map,[10,10,1]),level.cell(10,10,1).terrain|4);assert.equal(footstepCue(level,equipment.characters[0],10,10,1).profile,'water');
});
test('reject malformed selections, mapping, health, machinery and audio',()=>{
  const cases=[d=>d.groups.bad={cells:[[999,0,0]]},d=>d.materials.bad={mapping:{scale:[0,1]}},d=>d.surfaces.push({material:'missing',cells:[[1,1,1]]}),d=>d.entities.push({id:'bad',kind:'monster',cell:[1,1,1],type:1,health:-1}),d=>d.entities.push({id:'bad',kind:'button',cell:[1,1,1],slot:32}),d=>d.audio={characters:{0:{pitch:0}}}];
  for(const mutate of cases){const map=fixture();mutate(map.design);assert.throws(()=>validateDesign(map),/Level design:/);}
});
test('audio playback combines the character voice, surface filter and contact layer',()=>{
  const sources=[],filters=[],gains=[],node=()=>({connect(){},disconnect(){}});
  const previous=globalThis.window,previousAudio=globalThis.AudioContext;
  globalThis.window={AudioContext:class {
    state='running';
    createBufferSource(){const v={...node(),playbackRate:{value:0},start(){this.started=true;}};sources.push(v);return v;}
    createBiquadFilter(){const f={...node(),frequency:{value:0},Q:{value:0}};filters.push(f);return f;}
    createGain(){const g={...node(),gain:{value:0}};gains.push(g);return g;}
    createStereoPanner(){return {...node(),pan:{value:0}};}
  }};
  globalThis.AudioContext=globalThis.window.AudioContext;
  try{
    const characterBuffer={},contactBuffer={},play=movementAudio({boots:{audio:characterBuffer,playbackRate:1},metal:{audio:contactBuffer,playbackRate:1}});
    play('boots',360,0,31.5,0,{filter:'highpass',cutoff:650,resonance:1.5,rate:.8,layer:'metal',layerVolume:.25});
    assert.equal(sources.length,2);assert.equal(sources[0].buffer,characterBuffer);assert.equal(sources[0].playbackRate.value,.8);assert.equal(sources[1].buffer,contactBuffer);
    assert.equal(filters[0].type,'highpass');assert.equal(filters[0].frequency.value,650);assert.equal(filters[0].Q.value,1.5);assert.equal(gains[0].gain.value,.5);assert.equal(gains[1].gain.value,.125);assert.ok(sources.every(s=>s.started));
  }finally{if(previous===undefined)delete globalThis.window;else globalThis.window=previous;if(previousAudio===undefined)delete globalThis.AudioContext;else globalThis.AudioContext=previousAudio;}
});
