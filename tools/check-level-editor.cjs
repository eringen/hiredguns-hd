// Requires Playwright and Chrome; run against tools/serve.py.
const {chromium}=require('playwright');
const fs=require('fs');const base=process.argv[2]||'http://127.0.0.1:8000';const output='build/level-editor';fs.mkdirSync(output,{recursive:true});const assert=require('node:assert/strict');
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});try{const page=await browser.newPage({viewport:{width:1600,height:1000}});const errors=[],requests=new Set();page.on('request',r=>requests.add(new URL(r.url()).pathname));page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,1400));});
await page.goto(base+'/tools/level-editor/?map=7');await page.waitForFunction(()=>window.levelEditor||document.getElementById('error')?.textContent,null,{timeout:120000});assert.equal(await page.locator('#error').textContent(),'');
await page.waitForFunction(()=>window.levelViewer?.ready,null,{timeout:120000});
assert.equal(await page.locator('#occlusion').count(),0);assert.ok(!requests.has('/isometric-textures/models/soldier.glb'),'Editor does not load Cheule');
await page.locator('#editor-link').click();await page.waitForURL(url=>url.pathname==='/game/'&&url.searchParams.get('map')==='7');
await page.waitForFunction(()=>document.body.classList.contains('mission')||/^(Could not|Expected|Unsupported|Invalid|.+ is not defined)/.test(document.querySelector('#status')?.textContent??''),null,{timeout:120000});assert.ok(await page.locator('body').evaluate(b=>b.classList.contains('mission')),await page.locator('#status').textContent());assert.match(await page.locator('body').innerText(),/Clavius/);
await page.screenshot({path:output+'/open-game.png'});
await page.goto(base+'/tools/level-editor/?map=7');await page.waitForFunction(()=>window.levelEditor,null,{timeout:120000});
await page.locator('#le-from').fill('15,13,11');await page.locator('#le-to').fill('16,14,11');await page.locator('#le-select').click();await page.locator('#le-group').fill('courtyard');await page.locator('#le-save-group').click();
await page.locator('#le-material').fill('test_steel');
// Use a real checked-in texture selected from this map.
const texture=await page.evaluate(()=>window.levelEditor.getDocument().presentation.textures.ground.url);await page.locator('#le-url').fill(texture);await page.locator('#le-space').selectOption('group');await page.locator('#le-projection').selectOption('box');await page.locator('#le-footstep').selectOption('metal');await page.locator('#le-face').selectOption('all');await page.locator('#le-wrap').click();
await page.locator('details').filter({has:page.locator('#le-kind')}).locator('summary').click();await page.locator('#le-kind').selectOption('decoration');await page.locator('#le-id').fill('rubble');await page.locator('#le-shape').selectOption('debris');await page.locator('#le-place').click();
await page.locator('#le-kind').selectOption('decal');await page.locator('#le-id').fill('wall_stain');await page.locator('#le-entity-face').selectOption('up');await page.locator('#le-place').click();
await page.locator('#le-kind').selectOption('monster');await page.locator('#le-id').fill('guard');await page.locator('#le-monster').selectOption('33');await page.locator('#le-health').fill('120000');await page.locator('#le-shield').fill('90000');await page.locator('#le-place').click();
assert.equal(await page.evaluate(()=>window.levelEditor.getDocument().design.entities.length),3);
await page.locator('#le-rebuild').click();await page.waitForFunction(()=>window.levelEditor&&window.levelViewer?.ready,null,{timeout:120000});await page.waitForTimeout(2500);assert.equal(await page.locator('#error').textContent(),'');
const data=await page.evaluate(()=>({design:window.levelEditor.getDocument().design,decor:window.levelViewer.scene.children.find(x=>x.userData.designDecor)?.children.length,materials:window.levelViewer.scene.children.flatMap(x=>x.children).filter(x=>x.userData.cellKey===6133).map(x=>Array.isArray(x.material)?x.material.map(m=>m.customProgramCacheKey()):x.material?.customProgramCacheKey())}));assert.equal(data.decor,3);assert.ok(JSON.stringify(data.materials).includes('design-test_steel'));
await page.screenshot({path:output+'/editor.png'});
await page.evaluate(async()=>{
 const THREE=await import('/vendor/three/three.module.js'),{designSurfaces}=await import('/game/design-surfaces.mjs');
 const renderer=new THREE.WebGLRenderer();renderer.setSize(64,64);const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(45,1,.1,100);camera.position.z=6;
 const base=new THREE.MeshStandardMaterial({color:'#bbaaff'}),level={width:3,depth:1,height:1,design:{materials:{},surfaces:[]}};
 for(const [i,shader] of ['standard','emissive','unlit'].entries()){level.design.materials[shader]={shader,mapping:{space:'cell',projection:'box',scale:[1,1]}};level.design.surfaces.push({material:shader,surface:'walls',cells:[[i,0,0]]});}
 const bindings=await designSurfaces(level,{walls:base,stairWalls:base},renderer);let compiled=0;
 base.onBeforeCompile=()=>compiled++;base.roughness=.42;
 const geometry=new THREE.BoxGeometry(1,1,1);for(let i=0;i<3;i++){const material=bindings.bind(base,i,true);if(material===base||material[0]===base)throw Error('Aliased surface was not mapped');const mesh=new THREE.Mesh(geometry,material);mesh.position.x=i-1;scene.add(mesh);}
 bindings.refresh();await renderer.compileAsync(scene,camera);renderer.render(scene,camera);if(!compiled)throw Error('Global material edits were not inherited');bindings.dispose();geometry.dispose();base.dispose();renderer.dispose();
});

const downloadPromise=page.waitForEvent('download');await page.locator('#te-export').click();const download=await downloadPromise;await download.saveAs(output+'/map.json');const exported=JSON.parse(fs.readFileSync(output+'/map.json'));assert.equal(exported.design.entities[2].shield,90000);
const reloaded=page.waitForEvent('load');await page.locator('#te-import').setInputFiles(output+'/map.json');await reloaded;await page.waitForFunction(()=>window.levelEditor?.getDocument().design.entities.length===3);await page.waitForFunction(()=>window.levelViewer?.ready,null,{timeout:120000});
assert.equal(await page.evaluate(()=>window.levelEditor.getDocument().design.materials.test_steel.mapping.projection),'box');
await page.locator('#le-play').click();await page.waitForTimeout(8000);assert.match(await page.locator('body').innerText(),/Clavius/);await page.screenshot({path:output+'/game.png'});assert.deepEqual(errors,[]);assert.ok(![...requests].some(p=>/\.(map|bin|dat|adf|hdf|iff|med|mod|raw)$/i.test(p)),'No original binary requests');assert.ok([...requests].filter(p=>p.endsWith('.mjs')).every(p=>p.startsWith('/game/')||p.startsWith('/tools/level-editor/')),'All modules belong to the HD game or its editor');console.log('Passed Open game, HD module isolation, JSON-only data, cell groups, wrapping, props, decals, shields, export/import and draft preview.');}finally{await browser.close();}})().catch(error=>{console.error(error);process.exit(1);});
