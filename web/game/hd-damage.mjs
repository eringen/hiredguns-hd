import * as THREE from '../vendor/three/three.module.js';
// Resolution-independent claw cuts drawn analytically in the fragment shader.
// No image texture or rasterized intermediate is used.
export async function createDamageOverlay(renderer){
  const scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(0,144,84,0,-1,1),states=new WeakMap();
  const vertexShader=`varying vec2 cutUv;
void main(){cutUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`;
  const fragmentShader=`varying vec2 cutUv;
uniform float opacity;
uniform float reveal;
uniform float heavy;
void main(){
  vec2 p=cutUv;
  float cuts=0.0,rims=0.0,shadow=0.0;
  for(int i=0;i<4;i++){
    float finger=float(i);
    float start=.02+finger*.035,end=.98-finger*.07;
    float t=clamp((p.y-start)/(end-start),0.0,1.0);
    float diagonal=mix(1.0-t,t,heavy);
    float center=-.12+finger*.18+diagonal*.72+.025*sin(t*6.283+finger);

    float taper=pow(max(0.0,sin(t*3.14159265)),.8);
    float width=mix(.022,.055,heavy)*taper*(1.0+.12*sin(t*35.0+finger));
    float distanceToCut=abs(p.x-center);
    float aa=max(fwidth(p.x-center),.0002);
    float extent=smoothstep(start,start+aa,p.y)*(1.0-smoothstep(end-aa,end,p.y));
    float drawn=smoothstep(1.0-reveal-.035,1.0-reveal+.035,t)*extent;
    cuts=max(cuts,(1.0-smoothstep(width-aa,width+aa,distanceToCut))*drawn);
    rims=max(rims,(1.0-smoothstep(width+aa,width+aa*3.0,distanceToCut))*drawn);
    shadow=max(shadow,(1.0-smoothstep(width+aa*2.0,width+aa*6.0,distanceToCut))*drawn*.3);
  }
  float alpha=max(rims*.7,max(cuts,shadow))*opacity;
  if(alpha<.001)discard;
  vec3 color=mix(vec3(.12,.015,.01),vec3(.80,.055,.025),cuts);
  color=mix(color,vec3(1.0,.42,.28),max(0.0,rims-cuts)*.6);
  gl_FragColor=vec4(color,alpha);
}`;
  const entries=['claws','bigClaws'].map((key,i)=>{
    const material=new THREE.ShaderMaterial({vertexShader,fragmentShader,uniforms:{opacity:{value:0},reveal:{value:0},heavy:{value:i}},transparent:true,depthTest:false,depthWrite:false,toneMapped:false});
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(1,1),material);scene.add(mesh);
    return {key,width:i?80:48,height:i?82:63,left:i?32:20,top:i?2:0,material,mesh};
  });
  const poisonMaterial=new THREE.ShaderMaterial({vertexShader,fragmentShader:`
varying vec2 cutUv;uniform float opacity;uniform float seed;uniform float lingering;
float hash(float x){return fract(sin(x*127.1+seed)*43758.5453);}
void main(){
  vec2 p=cutUv*vec2(144.0/84.0,1.0);float splatter=0.0;
  for(int i=0;i<18;i++){
    float n=float(i);vec2 center=vec2(hash(n+1.0)*1.714,hash(n+31.0));
    float radius=.008+.035*hash(n+62.0);
    vec2 delta=p-center;float angle=atan(delta.y,delta.x);
    float edge=radius*(1.0+.2*sin(angle*5.0+n)+.12*sin(angle*9.0));
    float d=length(delta),aa=max(fwidth(d),.0005);
    splatter=max(splatter,1.0-smoothstep(edge-aa,edge+aa,d));
  }
  float edgeTint=smoothstep(.1,.7,length(cutUv-.5));
  gl_FragColor=vec4(mix(vec3(.15,.65,.04),vec3(.3,.9,.08),splatter),lingering*.045+opacity*(.10+.15*edgeTint+.5*splatter));
}`,uniforms:{opacity:{value:0},seed:{value:0},lingering:{value:0}},transparent:true,depthTest:false,depthWrite:false,toneMapped:false});
  const poisonMesh=new THREE.Mesh(new THREE.PlaneGeometry(144,84),poisonMaterial);poisonMesh.position.set(72,42,0);scene.add(poisonMesh);
  const drowningMaterial=new THREE.ShaderMaterial({vertexShader,fragmentShader:`
varying vec2 cutUv;uniform float progress;uniform float seed;uniform float lingering;
float hash(float n){return fract(sin(n*127.1+seed)*43758.5453);}
void main(){
  vec2 p=cutUv*vec2(144.0/84.0,1.0);float bubbles=0.0,glints=0.0;
  for(int i=0;i<6;i++){
    float n=float(i),radius=.009+.05*pow(hash(n+41.0),1.5);
    vec2 center=vec2(hash(n+1.0)*1.714,hash(n+21.0)*.85-.15+progress*(.35+.3*hash(n+61.0)));
    center.x+=.014*sin(progress*8.0+n);
    vec2 d=p-center;float distance=length(d),aa=max(fwidth(distance),.0005);
    float ring=1.0-smoothstep(.0015,.0015+aa,abs(distance-radius));
    bubbles=max(bubbles,ring*.65+(1.0-smoothstep(radius-aa,radius+aa,distance))*.08);
    glints=max(glints,1.0-smoothstep(radius*.12,radius*.12+aa,length(d-vec2(-.35,.5)*radius)));
  }
  float fade=pow(max(0.0,1.0-progress),2.0);
  vec3 color=mix(vec3(.04,.28,.8),vec3(.65,.9,1.0),clamp(bubbles+glints,0.0,1.0));
  gl_FragColor=vec4(color,lingering*.045+fade*(.16+bubbles*.5+glints*.25));
}`,uniforms:{progress:{value:1},seed:{value:0},lingering:{value:0}},transparent:true,depthTest:false,depthWrite:false,toneMapped:false});
  const drowningMesh=new THREE.Mesh(new THREE.PlaneGeometry(144,84),drowningMaterial);drowningMesh.position.set(72,42,0);scene.add(drowningMesh);
  function state(p){if(!states.has(p))states.set(p,{});return states.get(p);}
  function active(p){const s=state(p);return s.poisoned!==!!p.poison||s.drowningNow!==!!(p.underwater&&p.drowningFrames)||(p.drowningFlashFrames??0)>(s.drowning?.frames??0)||s.drowning?.active||(p.poisonFlashFrames??0)>(s.poison?.frames??0)||s.poison?.active||entries.some(({key})=>(p[key]?.frames??0)>(s[key]?.frames??0)||s[key]?.active);}
  function render(p,now){
    const s=state(p);let visible=false;
    s.poisoned=!!p.poison;s.drowningNow=!!(p.underwater&&p.drowningFrames);
    poisonMaterial.uniforms.lingering.value=Number(s.poisoned);
    drowningMaterial.uniforms.lingering.value=Number(s.drowningNow);
    for(const e of entries){
      const frames=p[e.key]?.frames??0;let hit=s[e.key];
      if(frames>(hit?.frames??0))hit=s[e.key]={start:now,x:p[e.key].x,active:true};
      if(hit)hit.frames=frames;
      if(hit && !frames && hit.end===undefined)hit.end=now;
      const t=hit?(now-hit.start)/650:1;
      const fading=hit?.end!==undefined?Math.max(0,1-(now-hit.end)/180):1;
      e.mesh.visible=!!hit && (frames>0||fading>0) && !p.flashFrames;
      if(hit)hit.active=frames>0||fading>0;
      if(!e.mesh.visible)continue;
      visible=true;
      const strike=Math.min(1,t/.18),ease=1-(1-strike)**3;
      const fade=fading;
      e.material.uniforms.opacity.value=.76*Math.min(1,t/.04)*fade*fade;
      e.material.uniforms.reveal.value=ease;
      e.mesh.scale.set(e.width,e.height,1);
      e.mesh.position.set(hit.x-e.left+e.width/2+(1-ease)*5,84-e.top-e.height/2+(1-ease)*7,0);
    }
    const frames=p.poisonFlashFrames??0;
    if(frames>(s.poison?.frames??0))s.poison={start:now,frames,active:true,seed:now%1000};
    if(s.poison){
      const hit=s.poison,t=(now-hit.start)/350;hit.frames=frames;hit.active=t<1;
      poisonMesh.visible=hit.active||s.poisoned;
      poisonMaterial.uniforms.opacity.value=Math.max(0,1-t)**2;
      poisonMaterial.uniforms.seed.value=hit.seed;
      visible ||= poisonMesh.visible;
    }else {poisonMesh.visible=s.poisoned;poisonMaterial.uniforms.opacity.value=0;visible ||= s.poisoned;}
    const drowningFrames=p.drowningFlashFrames??0;
    if(drowningFrames>(s.drowning?.frames??0))s.drowning={start:now,frames:drowningFrames,active:true,seed:now%1000};
    if(s.drowning){
      const hit=s.drowning,t=(now-hit.start)/450;hit.frames=drowningFrames;hit.active=t<1;
      drowningMesh.visible=hit.active||s.drowningNow;drowningMaterial.uniforms.progress.value=t;drowningMaterial.uniforms.seed.value=hit.seed;
      visible ||= drowningMesh.visible;
    }else {drowningMesh.visible=s.drowningNow;drowningMaterial.uniforms.progress.value=1;visible ||= s.drowningNow;}
    if(visible){const clear=renderer.autoClear;renderer.autoClear=false;renderer.clearDepth();renderer.render(scene,camera);renderer.autoClear=clear;}
  }
  return {active,render,dispose(){drowningMesh.geometry.dispose();drowningMaterial.dispose();poisonMesh.geometry.dispose();poisonMaterial.dispose();for(const e of entries){e.material.dispose();e.mesh.geometry.dispose();}}};
}
