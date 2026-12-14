import {isRecord} from './sheet-validation.mjs';

const noteFields=['secrets','potential','unknown','behavior','hooks','future','restricted'];
const privateKey=key=>'mestre/registro-confidencial/'+key.slice('escudo/'.length)+'.json';

export async function readPrivateRegistry(bucket,key){
  const row=await bucket.get(privateKey(key));
  if(!row)return {revision:null,notes:{},updatedAt:null};
  const record=await row.json();
  return {revision:row.etag,notes:record.notes,updatedAt:record.updatedAt};
}

export async function savePrivateRegistry(bucket,key,body){
  if(!isRecord(body)||!isRecord(body.notes)||Object.keys(body).some(key=>!['revision','notes'].includes(key))||
    (body.revision!==null&&(typeof body.revision!=='string'||!body.revision.length||body.revision.length>256)))return [{},400];
  const notes={};
  for(const [field,text] of Object.entries(body.notes)){
    if(!noteFields.includes(field)||typeof text!=='string'||text.length>8000)return [{},400];
    if(text.trim())notes[field]=text.trim();
  }
  const updatedAt=Date.now();
  const onlyIf=body.revision===null?{etagDoesNotMatch:'*'}:{etagMatches:body.revision};
  const saved=await bucket.put(privateKey(key),JSON.stringify({notes,updatedAt}),{onlyIf});
  return saved?[{revision:saved.etag,notes,updatedAt},200]:[{error:'As anotações foram alteradas em outra sessão.'},409];
}
