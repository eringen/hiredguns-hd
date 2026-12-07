import test from 'node:test';
import assert from 'node:assert/strict';
import {loadJSON} from '../web/game/load-json.mjs';

test('HD data loads as JSON with a fresh request',async t=>{
  const data={version:1,terrain:[1,2,3]},calls=[];
  t.mock.method(globalThis,'fetch',async(path,options)=>{calls.push({path,options});return {ok:true,json:async()=>data,arrayBuffer(){throw Error('JSON must not pass through a binary reader');}};});
  assert.equal(await loadJSON('maps/7.json'),data);
  assert.deepEqual(calls,[{path:'maps/7.json',options:{cache:'no-store'}}]);
});
test('legacy game-data formats are rejected before fetching',async t=>{
  let called=false;t.mock.method(globalThis,'fetch',async()=>{called=true;});
  for(const path of ['maps/7.map','view-palette.bin','Messages.dat',new Uint8Array(4)])await assert.rejects(loadJSON(path),/Expected a JSON game-data URL/);
  assert.equal(called,false);
});
test('missing JSON reports the requested document',async t=>{
  t.mock.method(globalThis,'fetch',async()=>({ok:false}));
  await assert.rejects(loadJSON('maps/999.json'),/Could not load maps\/999.json/);
});
