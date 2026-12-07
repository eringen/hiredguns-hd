import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readLevel,formatLevel} from '../web/level.mjs';
import {validateDesign,cellKey} from '../web/level-design.mjs';
import {inventorySession} from '../web/inventory.mjs';
import {combat} from '../web/combat.mjs';
import {machinery} from '../web/machinery.mjs';
import {footstepCue} from '../web/footsteps.mjs';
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
