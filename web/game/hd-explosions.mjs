import * as THREE from '../vendor/three/three.module.js';

// Short-lived presentation of authoritative detonation events, shared by all views.
export function createExplosions(scene){
  const geometry=new THREE.PlaneGeometry(1,1),entries=new Map(),seen=new Set();
  const lights=Array.from({length:4},()=>{const light=new THREE.PointLight(0xff9933,0,5,2);scene.add(light);return light;});
  const material=new THREE.ShaderMaterial({transparent:true,depthWrite:false,
    blending:THREE.AdditiveBlending,uniforms:{age:{value:0},stun:{value:0}},
    vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 vUv;uniform float age;uniform float stun;
      float hash(float n){return fract(sin(n*127.1)*43758.5453);}
      void main(){vec2 p=(vUv-.5)*2.;float r=length(p),a=atan(p.y,p.x);
        float radius=.12+.52*(1.-exp(-age*7.));
        float turbulence=sin(a*9.+age*14.)*sin(a*13.-age*9.)*.04;
        float ball=(1.-smoothstep(radius-.13,radius+turbulence,r))*exp(-age*4.);
        float flash=exp(-age*32.)*exp(-r*r*8.);
        float ring=exp(-pow((r-(.12+age*.85))*45.,2.))*exp(-age*5.);
        float sparks=0.;
        for(int i=0;i<18;i++){float n=float(i),angle=hash(n+1.)*6.283185;
          vec2 direction=vec2(cos(angle),sin(angle));
          vec2 tip=direction*age*(.5+hash(n+24.)*.7);tip.y-=age*age*.25;
          vec2 delta=p-tip;
          float along=dot(delta,direction),across=dot(delta,vec2(-direction.y,direction.x));
          sparks+=exp(-across*across*18000.-along*along*1300.)*(1.-smoothstep(.35,1.,age));
        }
        vec3 hot=mix(vec3(1.,.12,.01),vec3(1.,.85,.4),exp(-age*7.));
        hot=mix(hot,vec3(.5,.75,1.),stun);
        vec3 color=hot*ball*2.+vec3(1.,.95,.8)*flash*4.+hot*(ring+sparks)*1.5;
        float alpha=clamp(ball+flash+ring+sparks,0.,1.)*(1.-smoothstep(.8,1.1,age));
        if(alpha<.002)discard;gl_FragColor=vec4(color,alpha);
      }`});
  return {
    update(events,now,camera){
      for(const event of events){
        if(seen.has(event.id))continue;seen.add(event.id);
        const mesh=new THREE.Mesh(geometry,material);
        mesh.position.set(event.x,event.floor+.4,event.y);
        const entry={mesh,start:now,stun:event.stun};
        mesh.onBeforeRender=()=>{material.uniforms.age.value=entry.age;material.uniforms.stun.value=entry.stun?1:0;material.uniformsNeedUpdate=true;};
        scene.add(mesh);entries.set(event.id,entry);
      }
      for(const [id,e] of entries){
        e.age=(now-e.start)/1000;
        if(e.age>1.1){scene.remove(e.mesh);entries.delete(id);continue;}
        e.mesh.quaternion.copy(camera.quaternion);e.mesh.scale.setScalar(2.7);

      }
      const nearest=[...entries.values()].sort((a,b)=>a.mesh.position.distanceToSquared(camera.position)-b.mesh.position.distanceToSquared(camera.position));
      lights.forEach((light,i)=>{const e=nearest[i];light.visible=!!e;light.intensity=e?18*Math.exp(-e.age*10.):0;
        if(e){light.position.copy(e.mesh.position);light.color.set(e.stun?0x99bbff:0xff9933);}});
      // IDs are only needed while the corresponding network events remain live.
      const live=new Set(events.map(e=>e.id));
      for(const id of seen)if(!live.has(id)&&!entries.has(id))seen.delete(id);
    },
    active(){return entries.size>0;},
    dispose(){for(const e of entries.values())scene.remove(e.mesh);entries.clear();for(const light of lights)scene.remove(light);geometry.dispose();material.dispose();}
  };
}
