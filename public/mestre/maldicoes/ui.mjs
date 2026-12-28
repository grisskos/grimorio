export const tipos={threat:'Ameaça',npc:'NPC narrativo',fighter:'NPC combatente'};
export const posturas={neutral:'Neutro',ally:'Aliado',hostile:'Hostil'};
export const origens=['Espírito Amaldiçoado','Feiticeiro Jujutsu','Usuário de Maldição','Não-Feiticeiro','Restrito Celeste','Restrição de Corpo por Energia','Corpo Amaldiçoado'];
export const graus=['4º Grau','3º Grau','2º Grau','1º Grau','Grau Especial'];
export const patamares=['Lacaio','Capanga','Comum','Desafio','Calamidade'];
export const narrativa={alias:'Apelidos',age:'Idade',affiliation:'Afiliação',place:'Localização',status:'Estado narrativo',appearance:'Aparência',personality:'Personalidade',story:'História',goals:'Objetivos',relations:'Relações',secrets:'Segredos',notes:'Notas do mestre'};
export const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const norm=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export const btn=(action,label,id='',style='')=>'<button type="button" class="btn '+style+'" data-do="'+action+'" data-id="'+esc(id)+'">'+label+'</button>';
export const opts=(values,v)=>Object.entries(Array.isArray(values)?Object.fromEntries(values.map(k=>[k,k])):values).map(([k,label])=>'<option value="'+esc(k)+'"'+(String(v)===k?' selected':'')+'>'+esc(label)+'</option>').join('');
export const field=(k,label,v='',type='text',attrs='')=>'<label'+(type==='area'?' class="wide"':'')+'>'+esc(label)+
 (type==='area'?'<textarea rows="3" maxlength="64000" name="'+k+'" '+attrs+'>'+esc(v)+'</textarea>':
 typeof type==='object'?'<select name="'+k+'" '+attrs+'>'+opts(type,v)+'</select>':
 '<input type="'+type+'" name="'+k+'" value="'+esc(v)+'" '+attrs+'>')+'</label>';
export const check=(k,label,v)=>'<label class="check"><input type="checkbox" name="'+k+'" '+(v?'checked':'')+'>'+esc(label)+'</label>';
export const grid=html=>'<div class="columns">'+html+'</div>';
export const section=(title,html,open=false)=>'<details '+(open?'open':'')+'><summary>'+esc(title)+'</summary>'+html+'</details>';
export const img=(hash,cls='')=>hash?'<img alt="" class="'+cls+'" data-photo="'+esc(hash)+'">':'<span class="blank '+cls+'">'+icon('scroll')+'</span>';
let timer;
export function notify(msg){clearTimeout(timer);$('#aviso').textContent=msg;$('#aviso').hidden=false;timer=setTimeout(()=>$('#aviso').hidden=true,msg.length>40?6000:1800)}
export function modal(title,html){
 $('#titulo').textContent=title;$('#miolo').innerHTML=html;
 $('#fechar').onclick=()=>$('#folha').close();
 if(!$('#folha').open)$('#folha').showModal();
 $('#folha').scrollTop=0;
}
export const endpoint='/api/master/maldicoes';
export async function request(url,body,method='PUT'){
 const r=await apiFetch(url,body?{method,headers:{'content-type':'application/json','X-Grimorio-Account':account},body:JSON.stringify(body)}:{});
 if(r.status===401||r.status===403){location.replace('/');throw Error('Acesso encerrado.')}
 const x=await r.json();
 if(!r.ok)throw Error(x.error||'Falha ao acessar a biblioteca. Confira a conexão.');
 return x;
}
const photos=new Map();
const observer=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(entries=>{
 for(const {isIntersecting,target} of entries)if(isIntersecting){
   observer.unobserve(target);
   const id=target.dataset.photo;
   if(!/^[a-f0-9]{64}$/.test(id))continue;
   if(!photos.has(id))photos.set(id,apiFetch('/api/gear-images?id='+id).then(r=>{if(!r.ok)throw Error();return r.blob()}));
   photos.get(id).then(b=>{if(target.isConnected){target.src=URL.createObjectURL(b);target.onload=target.onerror=()=>URL.revokeObjectURL(target.src)}}).catch(()=>{photos.delete(id);target.alt='Imagem indisponível'});
   if(photos.size>48)photos.delete(photos.keys().next().value);
 }
});
export function observe(){observer.disconnect();document.querySelectorAll('img[data-photo]:not([src])').forEach(i=>observer.observe(i))}
export async function photo(file){
 if(!file||file.size>12000000||!/^image\/(png|jpeg|webp)$/.test(file.type))throw Error('Use PNG, JPEG ou WebP de até 12 MB.');
 const bitmap=await createImageBitmap(file);
 const canvas=document.createElement('canvas'),ratio=Math.min(1,900/Math.max(bitmap.width,bitmap.height));
 canvas.width=Math.max(1,bitmap.width*ratio);canvas.height=Math.max(1,bitmap.height*ratio);
 canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
 let blob;
 for(let quality=.9;quality>.18;quality-=.14){
  blob=await new Promise(r=>canvas.toBlob(r,'image/webp',quality));
  if(blob?.size<=120000)break;
 }
 if(!blob||blob.size>120000)throw Error('Use uma imagem de menor resolução.');
 const id=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())),v=>v.toString(16).padStart(2,'0')).join('');
 if(!photos.has(id)){
  const r=await apiFetch('/api/gear-images?id='+id,{method:'PUT',headers:{'content-type':blob.type,'X-Grimorio-Account':account},body:blob});
  if(!r.ok)throw Error('A imagem não pôde ser guardada.');
  photos.set(id,Promise.resolve(blob));
 }
 return id;
}
