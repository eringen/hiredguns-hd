import {loadAudio,movementAudio} from '/game/samples.mjs';
import {footstepCue,loadFootstepAudio} from '/game/footsteps.mjs';
// Animation-triggered footsteps and procedural foliage rustling.
export async function characterAudio({level,character}){
 let context,footstep,ready=false,nextRustle=4+Math.random()*8;
 const samples=await loadAudio(['Footstep','MetalClang']);Object.assign(samples,await loadFootstepAudio(level));samples.step=samples.Footstep;const play=movementAudio(samples);
 const enabled=()=>document.getElementById('ambient').checked&&!document.hidden;
 async function unlock(){if(!enabled())return;context??=new AudioContext();await context.resume();play.unlock();ready=true;}
 addEventListener('pointerdown',()=>{unlock().catch(console.error)});addEventListener('keydown',()=>{unlock().catch(console.error)});
 function step(x,y,floor){if(!ready||!enabled())return;const c=footstepCue(level,character,x,y,floor);play(c.name,c.period,0,c.volume*.32,0,c.effect);}
 function rustle(){const length=.7+Math.random()*.8,buffer=context.createBuffer(1,Math.floor(context.sampleRate*length),context.sampleRate),data=buffer.getChannelData(0);let smooth=0;for(let i=0;i<data.length;i++){smooth=.75*smooth+.25*(Math.random()*2-1);data[i]=smooth*(.4+.6*Math.sin(i/context.sampleRate*21)**2);}
 const voice=context.createBufferSource(),filter=context.createBiquadFilter(),gain=context.createGain(),pan=context.createStereoPanner();voice.buffer=buffer;filter.type='bandpass';filter.frequency.value=1600;filter.Q.value=.5;pan.pan.value=(Math.random()*2-1)*.3;const now=context.currentTime;gain.gain.setValueAtTime(0,now);gain.gain.linearRampToValueAtTime(.13,now+.18);gain.gain.linearRampToValueAtTime(0,now+length);voice.connect(filter).connect(gain).connect(pan).connect(context.destination);voice.onended=()=>{voice.disconnect();filter.disconnect();gain.disconnect();pan.disconnect();};voice.start();}
 return {step,update(dt,outdoors){if(!ready||!enabled())return;nextRustle-=dt;if(nextRustle<=0){if(outdoors)rustle();nextRustle=5+Math.random()*12;}}};
}
