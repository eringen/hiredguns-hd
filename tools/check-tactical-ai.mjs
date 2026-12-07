import assert from 'node:assert/strict';
import {combat} from '../web/game/combat.mjs';
const level={width:7,depth:7,height:1,firstMonster:1,secondMonster:2,style:0,cell:()=>({terrain:1,floorType:0,blockType:null,automap:0})};
const equipment={monsters:[{speed:1,bravery:0}],items:[{category:0}]};
function setup(tactical){
 const p={x:5,y:3,floor:0,dir:3,fitness:65535,held:{id:0,ammo:0}};
 const battle=combat(level,equipment,{players:[p],hit:()=>{}},()=>{},()=>{},undefined,undefined,undefined,()=>tactical);
 const monster={x:2,y:3,floor:0,type:0,dir:1,wait:1,fitness:65535};
 battle.restore({actors:[monster],flames:[],grenades:[],ticks:0,opened:[]});
 return {p,battle,monster};
}
for(const tactical of [false,true]){
 const {battle,monster}=setup(tactical);
 battle.snapshot().flames.push({x:3,y:3,floor:0,wait:100});
 battle.tick();
 assert.equal(monster.x===3 && monster.y===3,!tactical,'Only tactical AI avoids fire');
}
const {p,battle,monster}=setup(true);
p.shot={remaining:20};battle.tick();assert.equal(monster.x,2,'Wait briefly under visible gunfire');
p.shot=null;battle.use(p);assert.ok(monster.emptyUntil>0,'Observe empty weapon click');
battle.tick();assert.equal(monster.x,3,'Advance when gunfire stops');
console.log('Tactical AI fire avoidance, classic behavior and observed weapon cues passed');
