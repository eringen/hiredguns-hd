// Only loaded with an explicit local preview URL; production maps stay authoritative.
async function database(){
  return new Promise((resolve,reject)=>{const r=indexedDB.open('hiredguns-level-editor',1);r.onupgradeneeded=()=>r.result.createObjectStore('maps');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
}
export async function loadMapDraft(id){
  const db=await database();return new Promise((resolve,reject)=>{const r=db.transaction('maps').objectStore('maps').get(id);r.onsuccess=()=>{resolve(r.result??null);db.close();};r.onerror=()=>{reject(r.error);db.close();};});
}
export async function saveMapDraft(id,map){
  const db=await database();return new Promise((resolve,reject)=>{const tx=db.transaction('maps','readwrite');if(map)tx.objectStore('maps').put(map,id);else tx.objectStore('maps').delete(id);tx.oncomplete=()=>{resolve();db.close();};tx.onerror=()=>{reject(tx.error);db.close();};});
}
