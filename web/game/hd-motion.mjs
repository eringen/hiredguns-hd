// Visual interpolation only; never changes authoritative player coordinates.
export function cameraMotion(duration=180,{teleport=true}={}) {
  const states=new WeakMap();
  function sample(s,now){
    const t=Math.max(0,Math.min(1,(now-s.start)/s.duration)),ease=t*t*(3-2*t);
    return {
      x:s.from.x+(s.to.x-s.from.x)*ease,
      y:s.from.y+(s.to.y-s.from.y)*ease,
      floor:s.from.floor+(s.to.floor-s.from.floor)*ease,
      angle:s.from.angle+(s.to.angle-s.from.angle)*ease
    };
  }
  function pose(p,now,transitionDuration=duration){
    const target={x:p.x,y:p.y,floor:p.floor,angle:p.dir*Math.PI/2};
    let s=states.get(p);
    if(!s){s={from:target,to:target,start:now-duration,duration,dir:p.dir};states.set(p,s);}
    if(s.to.x!==p.x||s.to.y!==p.y||s.to.floor!==p.floor||s.dir!==p.dir){
      if(s.to.floor===p.floor) transitionDuration=duration;
      const from=sample(s,now);
      const delta=Math.atan2(Math.sin(target.angle-from.angle),Math.cos(target.angle-from.angle));
      target.angle=from.angle+delta;
      // Adjacent vertical steps animate; larger jumps are teleports.
      const snap=teleport && (Math.abs(p.x-s.to.x)+Math.abs(p.y-s.to.y)>1||Math.abs(p.floor-s.to.floor)>1);
      s={from:snap?target:from,to:target,start:snap?now-transitionDuration:now,duration:transitionDuration,dir:p.dir};states.set(p,s);
    }
    s.done=now>=s.start+s.duration;
    return sample(s,now);
  }
  return {pose,active(p,now){const s=states.get(p);return !!s&&!s.done;}};
}

// Interpolate authoritative scalar updates without changing simulation values.
export function scalarMotion(duration=120){
  const states=new Map();
  const value=(s,now)=>{const t=Math.max(0,Math.min(1,(now-s.start)/duration));return s.from+(s.to-s.from)*t*t*(3-2*t);};
  return {
    pose(key,target,now){let s=states.get(key);if(!s){s={from:target,to:target,start:now-duration};states.set(key,s);}if(s.to!==target){s={from:value(s,now),to:target,start:now};states.set(key,s);}s.done=now>=s.start+duration;return value(s,now);},
    active(){return [...states.values()].some(s=>!s.done);}
  };
}

// Pushable list slots remain stable in both machinery and network snapshots.
// Never infer identity from neighboring cells: a push and fall can arrive together.
export function pushableMotion(level){
  const motion=cameraMotion(180,{teleport:false}),actors=[];
  return {
    poses(now){return new Map(level.pushables.map((block,i)=>{
      const key=block.key,actor=actors[i]??(actors[i]={});
      Object.assign(actor,{x:key%level.width,y:Math.floor(key/level.width)%level.depth,
        floor:Math.floor(key/(level.width*level.depth)),dir:0});
      return [key,motion.pose(actor,now)];
    }));},
    active(now){return actors.some(actor=>motion.active(actor,now));}
  };
}

// Flames retain IDs across snapshots; use the 200 ms combat cadence for travel.
export function projectileMotion(){
  const states=new Map();
  const sample=(s,now)=>{
    const t=Math.max(0,Math.min(1,(now-s.start)/s.duration));
    return {
      x:s.from.x+(s.to.x-s.from.x)*t,
      y:s.from.y+(s.to.y-s.from.y)*t,
      floor:s.from.floor+(s.to.floor-s.from.floor)*t
    };
  };
  return {poses(flames,now){
    const live=new Set();
    const result=flames.map(flame=>{
      const id=flame.id??flame;live.add(id);
      const target={x:flame.x,y:flame.y,floor:flame.floor};
      const duration=Math.max(1,flame.speed)*200;
      let s=states.get(id);
      if(!s){s={from:flame.origin??target,to:target,start:now,duration};states.set(id,s);}
      if(['x','y','floor'].some(k=>s.to[k]!==target[k])){
        s={from:sample(s,now),to:target,start:now,duration};states.set(id,s);
      }
      return {flame,pose:sample(s,now),power:Math.max(.25,Math.min(3,flame.density/4))};
    });
    for(const id of states.keys())if(!live.has(id))states.delete(id);
    return result;
  }};
}
