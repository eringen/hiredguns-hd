import * as THREE from 'three';
import {readLevel,formatLevel} from '/game/level.mjs';
import {cellKey,cellPosition} from '/game/level-design.mjs';
import {saveMapDraft} from '/game/map-drafts.mjs';

export function levelEditor({panel,mapId,mapDocument,equipment,scene,renderer,getCamera,getProject,message}){
  const section=document.createElement('section');section.id='level-design';panel.prepend(section);
  section.innerHTML=`<h2>Level design</h2><small>Shift-click a cell to select it. Ctrl/⌘ + Shift-click adds cells. Changes stay in this browser until exported.</small>
<p id="le-selection"></p><label>Cell / box start (x, y, floor)<input id="le-from" value="15,13,11"></label>
<label>Box end (x, y, floor)<input id="le-to" placeholder="same cell if empty"></label><button id="le-select">Select cells</button>
<label>Saved group<select id="le-groups"><option value="">New selection</option></select></label><label>Group name<input id="le-group" placeholder="loading_bay"></label><button id="le-save-group">Save selection as group</button>
<details><summary>Cell geometry</summary><label>Terrain<select id="le-terrain"><option value="floor">Stone floor</option><option value="ground">Dirt floor</option><option value="metal">Metal floor</option><option value="wall">Solid wall</option><option value="empty">Empty air</option><option value="north">Stairs north</option><option value="east">Stairs east</option><option value="south">Stairs south</option><option value="west">Stairs west</option></select></label><button id="le-paint">Paint selected cells</button></details>
<details open><summary>Texture wrapping & footsteps</summary>
<label>Material<select id="le-materials"><option value="">New material</option></select></label><label>Material name<input id="le-material" value="custom"></label>
<label>Colour texture URL<input id="le-url" placeholder="/isometric-textures/stone.jpg"></label><label>Normal map URL<input id="le-normal"></label><label>Roughness map URL<input id="le-roughnessMap"></label>
<label>Tint<input id="le-color" type="color" value="#ffffff"></label><label>Shader<select id="le-shader"><option>standard</option><option>emissive</option><option>unlit</option></select></label>
<label>Roughness<input id="le-roughness" type="number" min="0" max="1" step=".05" value=".9"></label><label>Metalness<input id="le-metalness" type="number" min="0" max="1" step=".05" value="0"></label><label>Emissive brightness<input id="le-intensity" type="number" min="0" max="10" step=".1" value="1"></label>
<label>Wrap coordinates<select id="le-space"><option value="world">Continuous in world</option><option value="group">Continuous across selection / group</option><option value="cell">Restart on each cell</option></select></label>
<label>Projection<select id="le-projection"><option value="planar">Planar per face</option><option value="box">Wrap around box edges</option></select></label>
<label>Texture size in cells (u, v)<input id="le-scale" value="1,1"></label><label>Offset (u, v)<input id="le-offset" value="0,0"></label><label>Rotation in degrees<input id="le-angle" type="number" value="0"></label>
<label>Footstep surface<select id="le-footstep"><option value="auto">Automatic</option><option>stone</option><option>dirt</option><option>metal</option><option>water</option><option>silent</option></select></label>
<label>Optional contact sound URL<input id="le-contact" placeholder="/art/audio/metal-step.wav"></label>
<label>Apply to surface type<select id="le-surface"><option value="*">All surfaces</option>${['walls','floors','ground','metal','stairWalls','stairTreads','stairRisers','landings','elevator','column','ceiling','caps','doorUpper','doorLower','water','field'].map(n=>`<option>${n}</option>`).join('')}</select></label>
<label>Face<select id="le-face"><option value="all">All faces</option>${['north','south','east','west','up','down'].map(n=>`<option>${n}</option>`).join('')}</select></label><button id="le-wrap">Save material & wrap selection</button>
<label>Assignments<select id="le-assignments"></select></label><button id="le-remove-wrap">Remove assignment</button></details>
<details><summary>Place objects & gameplay entities</summary><label>Existing placement<select id="le-entities"><option value="">New placement</option></select></label>
<label>Kind<select id="le-kind">${['monster','loot','sign','button','lift','light','decoration','decal'].map(n=>`<option>${n}</option>`).join('')}</select></label>
<button id="le-inspect">Inspect existing object at cell</button><label>Placement ID<input id="le-id" placeholder="auto-generated"></label><small>Uses the first selected cell. Existing IDs are updated.</small>
<div data-kinds="monster"><label>Monster variant<select id="le-monster"></select></label><label>Health<input id="le-health" type="number" value="65535" min="1"></label><label>Shield<input id="le-shield" type="number" value="0" min="0"></label><label>Facing (0=N, 1=E, 2=S, 3=W)<input id="le-direction" type="number" min="0" max="3" value="0"></label><label>Hatch delay (4095 = trigger only)<input id="le-delay" type="number" value="0" min="0" max="4095"></label></div>
<div data-kinds="loot"><label>Item<select id="le-item"></select></label><label>Ammunition<input id="le-ammo" type="number" min="0" max="255" value="0"></label><label>Damage<input id="le-damage" type="number" min="0" max="255" value="0"></label></div>
<div data-kinds="button lift"><label>Machinery slot (0–31)<input id="le-slot" type="number" value="0" min="0" max="31"></label></div>
<div data-kinds="button"><label>On press<select id="le-press"></select></label><label>Press target index<input id="le-press-target" type="number" value="0"></label><label>On release<select id="le-release"></select></label><label>Release target index<input id="le-release-target" type="number" value="0"></label><small>Terrain/hatch targets: cell index. Lift/door targets: machinery slot.</small></div>
<div data-kinds="lift"><label>Bottom floor<input id="le-min" type="number" value="0"></label><label>Top floor<input id="le-max" type="number" value="1"></label><label>Auto travel<select id="le-auto"><option value="3">Both directions when occupied</option><option value="1">Up</option><option value="2">Down</option><option value="0">Buttons only</option></select></label><small>Creates a clear shaft between these floors.</small></div>
<div data-kinds="sign"><label>Sign text<textarea id="le-text">AUTHORIZED PERSONNEL</textarea></label></div>
<div data-kinds="sign decal"><label>Face<select id="le-entity-face">${['north','south','east','west','up','down'].map(n=>`<option>${n}</option>`).join('')}</select></label><label>Panel size (width, height in cells)<input id="le-panel-size" value=".8,.4"></label></div>
<div data-kinds="decoration"><label>Decoration<select id="le-shape"><option>stones</option><option>dirt</option><option>debris</option><option value="model">Custom GLB model</option></select></label><label>Size (x, height, y)<input id="le-size" value="1,1,1"></label><label>Material name (optional)<input id="le-prop-material"></label><small>Decorations and decals never block movement or shots.</small></div>
<div data-kinds="decoration decal"><label>Model / decal image URL<input id="le-asset"></label></div>
<div data-kinds="sign decal decoration light"><label>Colour<input id="le-entity-color" type="color" value="#887660"></label><label>Offset (x, height, y)<input id="le-entity-offset" value="0,0,0"></label><label>Rotation in degrees<input id="le-rotation" type="number" value="0"></label></div>
<div data-kinds="decal"><label>Opacity<input id="le-opacity" type="number" min="0" max="1" step=".05" value=".8"></label></div>
<div data-kinds="light"><label>Light intensity<input id="le-power" type="number" value="3"></label><label>Reach in cells<input id="le-reach" type="number" value="5"></label></div>
<button id="le-place">Add / update placement</button><button id="le-remove">Remove placement</button></details>
<details><summary>Character footsteps</summary><label>Character<select id="le-character"></select></label><label>Footstep sample URL<input id="le-character-sample" placeholder="Default character footstep"></label><label>Pitch multiplier<input id="le-character-pitch" type="number" min=".1" max="4" step=".05" value="1"></label><label>Volume multiplier<input id="le-character-volume" type="number" min="0" max="2" step=".05" value="1"></label><button id="le-save-character">Save character sound</button></details>
<p class="level-toolbar"><button id="le-rebuild">Rebuild preview</button><button id="le-play">Play draft</button><button id="le-undo">Undo</button><button id="le-reset">Discard browser draft</button></p>
<hr>`;
  section.prepend(section.querySelector('.level-toolbar'));
  const style=document.createElement('style');style.textContent='#texture-editor .level-toolbar{position:sticky;top:-16px;background:#122029;padding:8px 0;margin:0;z-index:10;border-bottom:1px solid #60756b}#texture-editor textarea{width:100%;box-sizing:border-box;background:#293c40;color:white;min-height:70px}#texture-editor summary{cursor:pointer;font-weight:600;padding:9px 0}#texture-editor details{border-top:1px solid #46554b;margin-top:10px}';document.head.append(style);
  const $=id=>section.querySelector('#le-'+id),num=id=>Number($(id).value),vec=id=>$(id).value.split(',').map(v=>Number(v.trim()));
  let selection=[mapDocument.starts[0]?[mapDocument.starts[0].x,mapDocument.starts[0].y,mapDocument.starts[0].floor]:[0,0,0]],history=[];
  const current=()=>({...mapDocument,presentation:{...mapDocument.presentation,project:getProject()}});
  const design=()=>mapDocument.design??={version:1,groups:{},materials:{},surfaces:[],cells:[],entities:[],audio:{characters:{}}};
  function edit(fn){const old=structuredClone(mapDocument);try{fn();readLevel(mapDocument);history.push(old);if(history.length>20)history.shift();refresh();message('Draft updated. Rebuild preview or play to see changes; export JSON to keep them in the project.');}catch(e){replace(old);message(e.message);}}
  function replace(value){for(const k of Object.keys(mapDocument))delete mapDocument[k];Object.assign(mapDocument,value);refresh();}
  function options(id,entries){const previous=$(id).value;$(id).replaceChildren(...entries.map(([v,t])=>new Option(t,v)));$(id).value=previous;}
  const selectedGroup=()=>Object.entries(design().groups??{}).find(([,g])=>JSON.stringify(g.cells)===JSON.stringify(selection))?.[0];
  function refresh(){
    const d=design();for(const k of ['groups','materials'])d[k]??={};for(const k of ['surfaces','cells','entities'])d[k]??=[];
    $('selection').textContent=`${selection.length} cells · first (${selection[0].join(', ')}) · index ${cellKey(mapDocument,selection[0])}`;
    $('from').value=selection[0].join(',');$('undo').disabled=!history.length;
    options('groups',[['','New selection'],...Object.keys(d.groups).map(k=>[k,k])]);
    options('materials',[['','New material'],...Object.keys(d.materials).map(k=>[k,k])]);
    options('entities',[['','New placement'],...d.entities.map(e=>[e.id,`${e.id} · ${e.kind} (${e.cell.join(',')})`])]);
    options('assignments',d.surfaces.map((a,i)=>[String(i),`${i+1}: ${a.material} → ${a.group??a.cells.length+' cells'} / ${a.faces?.join(',')??'all faces'}`]));
    showSelection();
  }
  const outlines=new THREE.Group();outlines.userData.editorGlow=true;scene.add(outlines);
  function showSelection(){for(const o of [...outlines.children]){o.geometry.dispose();o.material.dispose();outlines.remove(o);}for(const [x,y,z] of selection.slice(0,512)){const m=new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.01,1.01,1.01)),new THREE.LineBasicMaterial({color:0x55ffbb,depthTest:false,transparent:true,opacity:.7}));m.position.set(x,z+.5,y);m.renderOrder=100;outlines.add(m);}}
  $('select').onclick=()=>{try{const a=vec('from'),b=$('to').value.trim()?vec('to'):a;const inside=c=>c.length===3&&c.every((v,i)=>Number.isInteger(v)&&v>=0&&v<[mapDocument.width,mapDocument.depth,mapDocument.height][i]);if(!inside(a)||!inside(b))throw Error('Enter valid x, y, floor coordinates.');selection=[];for(let z=Math.min(a[2],b[2]);z<=Math.max(a[2],b[2]);z++)for(let y=Math.min(a[1],b[1]);y<=Math.max(a[1],b[1]);y++)for(let x=Math.min(a[0],b[0]);x<=Math.max(a[0],b[0]);x++)selection.push([x,y,z]);refresh();}catch(e){message(e.message);}};
  const ray=new THREE.Raycaster();renderer.domElement.addEventListener('pointerdown',e=>{if(!e.shiftKey||e.altKey||panel.querySelector('#ee-paint')?.checked)return;e.preventDefault();e.stopImmediatePropagation();scene.updateMatrixWorld(true);getCamera().updateMatrixWorld(true);const r=renderer.domElement.getBoundingClientRect();ray.setFromCamera(new THREE.Vector2((e.clientX-r.left)*2/r.width-1,1-(e.clientY-r.top)*2/r.height),getCamera());const h=ray.intersectObjects(scene.children,true).find(h=>{for(let n=h.object;n;n=n.parent)if(!n.visible||n.userData.editorGlow||n.userData.designDecor)return false;return h.object.userData.cellKey>=0;});if(!h)return;const c=cellPosition(mapDocument,h.object.userData.cellKey);if(e.ctrlKey||e.metaKey){const k=cellKey(mapDocument,c);if(!selection.some(s=>cellKey(mapDocument,s)===k))selection.push(c);}else selection=[c];$('to').value='';refresh();},true);
  $('groups').onchange=()=>{const g=design().groups[$('groups').value];if(g){selection=structuredClone(g.cells);$('group').value=$('groups').value;refresh();}};
  $('save-group').onclick=()=>edit(()=>{design().groups[$('group').value.trim()]={cells:structuredClone(selection)};});
  $('materials').onchange=()=>{const id=$('materials').value,m=design().materials[id];if(!m)return;$('material').value=id;for(const k of ['url','normal','roughnessMap','color','shader','roughness','metalness','intensity','footstep','contact'])$(k).value=m[k]??({color:'#ffffff',shader:'standard',roughness:.9,metalness:0,intensity:1,footstep:'auto'}[k]??'');const t=m.mapping??{};$('space').value=t.space??'world';$('projection').value=t.projection??'planar';$('scale').value=(t.scale??[1,1]).join(',');$('offset').value=(t.offset??[0,0]).join(',');$('angle').value=t.rotation??0;};
  $('wrap').onclick=()=>edit(()=>{const d=design(),id=$('material').value.trim();d.materials[id]={color:$('color').value,shader:$('shader').value,roughness:num('roughness'),metalness:num('metalness'),intensity:num('intensity'),footstep:$('footstep').value,mapping:{space:$('space').value,projection:$('projection').value,scale:vec('scale'),offset:vec('offset'),rotation:num('angle')}};for(const k of ['url','normal','roughnessMap','contact'])if($(k).value.trim())d.materials[id][k]=$(k).value.trim();const group=selectedGroup();d.surfaces.push({material:id,surface:$('surface').value,...(group?{group}:{cells:structuredClone(selection)}),...($('face').value==='all'?{}:{faces:[$('face').value]})});});
  $('remove-wrap').onclick=()=>edit(()=>{if($('assignments').value!=='')design().surfaces.splice(num('assignments'),1);});
  $('paint').onclick=()=>edit(()=>{const d=design(),level=readLevel(mapDocument),kind=$('terrain').value;for(const cell of selection){const k=cellKey(mapDocument,cell);let word=level.cell(...cell).terrain&~(1|(3<<9)|2|(63<<11)|64);word|=({floor:1|(3<<9),ground:1,metal:1|(2<<9),wall:2|64,empty:0,north:2|(16<<11),east:2|(17<<11),south:2|(18<<11),west:2|(19<<11)})[kind];let override=d.cells.find(o=>cellKey(mapDocument,o.cell)===k);if(!override)d.cells.push(override={cell});override.terrain=word>>>0;}});
  equipment.monsters.forEach((m,i)=>{if(m)$('monster').add(new Option(`Variant ${i} · species ${m.graphics} · physique ${m.physique}`,i));});
  equipment.items.forEach((m,i)=>{if(m)$('item').add(new Option(`${i}: ${m.name}`,i));});
  const actions={0:'Nothing',1:'Add floor',2:'Remove floor',3:'Toggle floor',4:'Add wall',5:'Remove wall',6:'Toggle wall',7:'Hatch monster',9:'Lift up',10:'Lift down',11:'Stop lift',12:'Toggle lift',14:'Open door',15:'Close door',16:'Toggle door',17:'Lock door',18:'Unlock door'};
  for(const id of ['press','release'])for(const [v,t] of Object.entries(actions))$(id).add(new Option(t,v));
  function kindChanged(){const kind=$('kind').value;for(const el of section.querySelectorAll('[data-kinds]'))el.hidden=!el.dataset.kinds.split(' ').includes(kind);if(kind==='lift'||kind==='button'){const table=mapDocument[kind==='lift'?'lifts':'buttons'];const i=table.findIndex((v,i)=>!(kind==='lift'?v.key:v.used)&&!design().entities.some(e=>e.kind===kind&&e.slot===i));$('slot').value=Math.max(0,i);}}
  $('kind').onchange=kindChanged;
  $('place').onclick=()=>edit(()=>{const kind=$('kind').value,e={id:$('id').value.trim()||kind+'-'+crypto.randomUUID().slice(0,8),kind,cell:[...selection[0]]};
    if(kind==='monster')Object.assign(e,{type:num('monster'),health:num('health'),shield:num('shield'),direction:num('direction'),delay:num('delay')});
    if(kind==='loot')Object.assign(e,{item:num('item'),ammo:num('ammo'),damage:num('damage')});
    if(kind==='button')Object.assign(e,{slot:num('slot'),press:{op:num('press'),target:num('press-target')},release:{op:num('release'),target:num('release-target')}});
    if(kind==='lift')Object.assign(e,{slot:num('slot'),min:num('min'),max:num('max'),auto:num('auto')});
    if(kind==='sign')e.text=$('text').value;
    if(['sign','decal'].includes(kind))Object.assign(e,{face:$('entity-face').value,size:vec('panel-size')});
    if(kind==='decal')Object.assign(e,{url:$('asset').value,opacity:num('opacity')});
    if(kind==='decoration'){Object.assign(e,{shape:$('shape').value,size:vec('size')});if(e.shape==='model')e.url=$('asset').value;if($('prop-material').value)e.material=$('prop-material').value;}
    if(kind==='light')Object.assign(e,{intensity:num('power'),reach:num('reach')});
    if(['sign','decal','decoration','light'].includes(kind))Object.assign(e,{color:$('entity-color').value,offset:vec('entity-offset'),rotation:num('rotation')});
    const entities=design().entities,i=entities.findIndex(v=>v.id===e.id);if(i>=0)entities[i]=e;else entities.push(e);$('id').value=e.id;
  });
  function inspect(e){if(!e){$('id').value='';return;}selection=[[...e.cell]];$('kind').value=e.kind;kindChanged();$('id').value=e.id;
    const fields={monster:'type',item:'item',health:'health',shield:'shield',direction:'direction',delay:'delay',ammo:'ammo',damage:'damage',slot:'slot',min:'min',max:'max',auto:'auto',text:'text','entity-face':'face',shape:'shape',asset:'url','prop-material':'material','entity-color':'color',rotation:'rotation',opacity:'opacity',power:'intensity',reach:'reach'};
    for(const [id,k] of Object.entries(fields))if(e[k]!==undefined)$(id).value=e[k];
    $('entity-offset').value=(e.offset??[0,0,0]).join(',');if(e.size)$(e.kind==='decoration'?'size':'panel-size').value=e.size.join(',');if(e.press){$('press').value=e.press.op;$('press-target').value=e.press.target;$('release').value=e.release.op;$('release-target').value=e.release.target;}refresh();}
  $('entities').onchange=()=>inspect(design().entities.find(e=>e.id===$('entities').value));
  $('inspect').onclick=()=>{const cell=selection[0],key=cellKey(mapDocument,cell),authored=design().entities.find(e=>cellKey(mapDocument,e.cell)===key);if(authored){inspect(authored);return;}const level=readLevel(mapDocument),c=level.cell(...cell),slot=level.lifts.findIndex(l=>l.key===key);let e;
    if(slot>=0){const l=level.lifts[slot];e={kind:'lift',slot,min:l.min,max:l.max,auto:l.auto};}
    else if(c.terrain&8 && ((c.terrain>>>19)&3)>0){const slot=(c.terrain>>>23)&31,b=level.buttons[slot];e={kind:'button',slot,press:{op:b.actions[0],target:b.targets[0]},release:{op:b.actions[1],target:b.targets[1]}};}
    else if((c.terrain&32)&&!(c.terrain>>>28))e={kind:'monster',type:(c.automap>>>12)&255,health:65535,shield:0,direction:0,delay:c.automap>>>20};
    else if((c.terrain&32)&&(c.terrain>>>28)>=2&&(c.terrain>>>28)<=6)e={kind:'loot',item:c.contents&255,ammo:(c.contents>>>16)&255,damage:(c.contents>>>8)&255};
    if(e){inspect({...e,cell:[...cell],id:'original-'+e.kind+'-'+key});message('Loaded existing '+e.kind+'. Add / update placement saves an editable override.');}else message('No editable gameplay object at this cell.');
  };
  $('remove').onclick=()=>edit(()=>{design().entities=design().entities.filter(e=>e.id!==($('entities').value||$('id').value));$('id').value='';});
  equipment.characters.forEach(c=>$('character').add(new Option(c.name,c.id)));
  $('character').onchange=()=>{const c=design().audio?.characters?.[$('character').value]??{};$('character-sample').value=c.sample??'';$('character-pitch').value=c.pitch??1;$('character-volume').value=c.volume??1;};
  $('save-character').onclick=()=>edit(()=>{const a=design().audio??={};a.characters??={};a.characters[$('character').value]={sample:$('character-sample').value.trim(),pitch:num('character-pitch'),volume:num('character-volume')};});
  $('undo').onclick=()=>{if(history.length){replace(history.pop());message('Undid the last design change. Rebuild preview to update the scene.');}};
  async function persist(){const data=current();readLevel(data);await saveMapDraft(mapId,data);return data;}
  for(const [id,target] of [['rebuild',()=>location.href],['play',()=>`/game/?map=${mapId}&squad=0,1,2,3&editorPreview=1`]])$(id).onclick=async()=>{try{await persist();location.assign(target());}catch(e){message(e.message);}};
  $('reset').onclick=async()=>{await saveMapDraft(mapId,null);location.reload();};
  refresh();kindChanged();
  // Exposed for browser verification and scripted authoring; same validation as UI.
  window.levelEditor={getDocument:()=>structuredClone(current()),get selection(){return structuredClone(selection);},select(cells){selection=structuredClone(cells);refresh();}};
  return {persist,current,importDocument(value){readLevel(value);history.push(structuredClone(mapDocument));replace(value);},exportDocument(){const data=current();readLevel(data);return formatLevel(data);}};
}
