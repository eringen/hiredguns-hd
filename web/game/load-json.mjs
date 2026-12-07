// HD game data is JSON. Images, audio and GLB models have their own media loaders.
export async function loadJSON(path){
  if(typeof path!=='string'||!path.split(/[?#]/,1)[0].endsWith('.json'))throw new TypeError('Expected a JSON game-data URL');
  const response=await fetch(path,{cache:'no-store'});
  if(!response.ok)throw new Error('Could not load '+path);
  return response.json();
}
