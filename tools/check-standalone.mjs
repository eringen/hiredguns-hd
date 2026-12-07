import assert from 'node:assert/strict';
import {readdir,readFile,lstat} from 'node:fs/promises';
import {dirname,extname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readLevel} from '../web/game/level.mjs';

const root=fileURLToPath(new URL('../web/',import.meta.url)),legacy=/\.(?:map|bin|dat|adf|hdf|iff|ilbm|med|mod|raw)$/i;
async function walk(dir){const result=[];for(const entry of await readdir(dir,{withFileTypes:true})){const path=resolve(dir,entry.name);assert.ok(!entry.isSymbolicLink(),`External asset link: ${path}`);if(entry.isDirectory())result.push(...await walk(path));else result.push(path);}return result;}
const files=await walk(root);
for(const path of files){
  assert.ok(!legacy.test(path),`Original binary asset remains: ${path}`);
  if(extname(path)==='.json')JSON.parse(await readFile(path,'utf8'));
  if(extname(path)!=='.mjs')continue;
  const source=await readFile(path,'utf8');
  for(const [,url] of source.matchAll(/(?:from\s*|import\s*\()\s*['"]([^'"]+)['"]/g)){
    let target;
    if(url.startsWith('.'))target=resolve(dirname(path),url);
    else if(url==='three')target=resolve(root,'vendor/three/three.module.js');
    else if(url.startsWith('three/addons/'))target=resolve(root,'vendor',url);
    else if(url.startsWith('/'))target=resolve(root,'.'+url);
    else assert.fail(`External runtime import: ${path} -> ${url}`);
    assert.ok(target.startsWith(root),`Import leaves the standalone game: ${path} -> ${url}`);assert.ok((await lstat(target)).isFile(),`Missing runtime module: ${target}`);
  }
  for(const [,literal] of source.matchAll(/['"`]([^'"`\n]+)['"`]/g))assert.ok(!legacy.test(literal),`Legacy data reference: ${path} -> ${literal}`);
}
const catalog=JSON.parse(await readFile(resolve(root,'levels.json'),'utf8'));
for(const entry of catalog){const map=JSON.parse(await readFile(resolve(root,`maps/${entry.id}.json`),'utf8'));const level=readLevel(map);assert.ok(level.width&&level.depth&&level.height);}
assert.ok(!(await readdir(root)).some(name=>name.endsWith('.mjs')),'Game modules must use the independent /game/ namespace');
console.log(`Standalone HD verified: ${catalog.length} JSON missions, ${files.length} packaged files, no original binary files or external runtime imports.`);
