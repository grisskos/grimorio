/* Imagem do personagem: enviada pelo jogador, reduzida no navegador e guardada à parte de cada ficha. */
const portraitStore='grimorio-portrait-',portraitCache=new Map();
const safePortrait=src=>typeof src==='string'&&/^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$/.test(src)?src:null;
const portraitStates={machucado:'Machucado',almaCritica:'Alma crítica'};
const portraitJobs=new WeakMap();
function portraitOf(a){
  return safePortrait(portraitCache.get(a.id));
}
function statePortrait(a,life,soul){
  if(soul==='critica'){
    const critical=safePortrait(a.statePortraits?.almaCritica);
    if(critical)return critical;
  }
  return life==='machucado'?safePortrait(a.statePortraits?.machucado):null;
}
function portraitArt(a,small=false,variant=null){
  const src=variant||portraitOf(a)||(a.demo?'portrait.webp':'');
  return src?'<img src="'+esc(src)+'" alt="'+(small?'':'Retrato de '+esc(a.name))+'">':'<div class="sigil">'+seal+'</div>';
}
function loadImage(file){
  if(window.createImageBitmap)return createImageBitmap(file).catch(()=>loadImageTag(file));
  return loadImageTag(file);
}
function loadImageTag(file){
  return new Promise((ok,fail)=>{const url=URL.createObjectURL(file),img=new Image();
    img.onload=()=>{URL.revokeObjectURL(url);ok(img)};img.onerror=()=>{URL.revokeObjectURL(url);fail(Error('Não foi possível ler esta imagem. Use JPG, PNG ou WebP.'))};img.src=url});
}
async function shrinkPortrait(file,maxSide=768){
  if(!file||!/^image\//.test(file.type))throw Error('Escolha um arquivo de imagem (JPG, PNG, WebP ou GIF).');
  if(file.size>40*1024*1024)throw Error('Imagem grande demais. Use um arquivo de até 40 MB.');
  const img=await loadImage(file),w=img.width||img.naturalWidth,h=img.height||img.naturalHeight;
  if(!w||!h)throw Error('Não foi possível ler esta imagem. Use JPG, PNG ou WebP.');
  const scale=Math.min(1,maxSide/Math.max(w,h)),cw=Math.max(1,Math.round(w*scale)),ch=Math.max(1,Math.round(h*scale));
  const canvas=document.createElement('canvas');canvas.width=cw;canvas.height=ch;
  const g=canvas.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(img,0,0,cw,ch);img.close?.();
  let url=canvas.toDataURL('image/webp',.86);
  if(!url.startsWith('data:image/webp')){
    const flat=document.createElement('canvas');flat.width=cw;flat.height=ch;
    const f=flat.getContext('2d');f.fillStyle='#a14743';f.fillRect(0,0,cw,ch);f.drawImage(canvas,0,0);
    url=flat.toDataURL('image/jpeg',.88);
  }
  return url;
}
// Miniatura (72 px) que vai no resumo da ficha, para o escudo do mestre mostrar o rosto no canto do cartão.
const thumbCache=new Map();
function makeThumb(src){
  return new Promise(ok=>{
    if(!safePortrait(src)){ok(null);return}
    const img=new Image();
    img.onload=()=>{try{const w=img.naturalWidth,h=img.naturalHeight,side=Math.min(w,h),S=72,cv=document.createElement('canvas');cv.width=cv.height=S;
      const g=cv.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(img,(w-side)/2,Math.max(0,(h-side)*.2),side,side,0,0,S,S);
      let url=cv.toDataURL('image/webp',.78);if(!url.startsWith('data:image/webp'))url=cv.toDataURL('image/jpeg',.82);ok(url)}catch{ok(null)}};
    img.onerror=()=>ok(null);img.src=src;
  });
}
function ensureThumb(id,src){
  if(!src){thumbCache.set(id,{src:null,thumb:null,promise:Promise.resolve(null)});return Promise.resolve(null)}
  const cur=thumbCache.get(id);if(cur&&cur.src===src)return cur.promise;
  const entry={src,thumb:undefined};entry.promise=makeThumb(src).then(t=>{entry.thumb=t;return t});thumbCache.set(id,entry);return entry.promise;
}
function thumbOf(id){return thumbCache.get(id)?.thumb||null}
function npcPortraitFields(thumb,fallback){
  const own=safePortrait(thumb),image=own||safePortrait(fallback);
  return '<div class="npc-portrait-field">'+(image?'<img class="relationship-avatar" src="'+esc(image)+'" alt="Retrato atual do NPC">':'')+
    '<label>'+(image?'Trocar retrato':'Retrato do NPC')+'<input type="file" name="portrait" accept="image/*"></label>'+
    (own?'<label class="carrycheck"><input type="checkbox" name="clearPortrait"> '+(fallback?'Usar retrato da mesa':'Remover retrato')+'</label>':'')+
    '<p class="micro" data-npc-photo-error role="alert"></p></div>';
}
async function npcPortraitValue(data,old){
  const file=data.get('portrait');
  if(!file?.size)return data.has('clearPortrait')?null:safePortrait(old);
  const thumb=await makeThumb(await shrinkPortrait(file,192));
  if(!thumb||thumb.length>30000)throw Error('Não foi possível preparar o retrato. Escolha outra imagem.');
  return thumb;
}
function portraitSettings(a){
  return '<div class="portrait-grid">'+[['normal','Principal'],...Object.entries(portraitStates)].map(([key,label])=>{
    const normal=key==='normal',src=normal?portraitOf(a):safePortrait(a.statePortraits?.[key]);
    const preview=normal?portraitArt(a,true):src?'<img src="'+esc(src)+'" alt="">':'<div class="sigil">'+seal+'</div>';
    const inputId=normal?'portraitfile':'portrait-variant-'+key;
    return '<section class="portrait-slot" data-portrait-slot="'+key+'"><h3>'+label+'</h3><div class="portrait-settings-art">'+preview+
      button(normal?'portrait':'portraitvariantpick',icon('edit'),'portrait-change',key,(src?'Trocar':'Adicionar')+' retrato: '+label)+'</div>'+
      '<input type="file" id="'+inputId+'" data-portrait-input="'+key+'" accept="image/*" hidden>'+
      (src?normal?'<details class="portrait-remove"><summary>Remover</summary><p>Voltar ao retrato padrão?</p>'+button('portraitconfirm','Remover imagem','btn small')+'</details>':
        button('portraitvariantremove','Remover','linkbtn',key,'Remover retrato: '+label):'')+'</section>';
  }).join('')+'</div>';
}
function openPortraitSettings(a){openModal('Retratos do personagem','<div id="portrait-settings" data-portrait-dialog>'+portraitSettings(a)+'</div>')}
function refreshPortraitSettings(a,key){
  const fields=$('#portrait-settings');
  if(c()!==a||!dialog.open||!fields)return;
  fields.innerHTML=portraitSettings(a);
  fields.querySelector('[data-portrait-slot="'+key+'"] .portrait-change')?.focus?.({preventScroll:true});
}
function writePortraitVariant(a,key,src){
  const variants={...a.statePortraits};
  if(src)variants[key]=src;else delete variants[key];
  if(Object.keys(variants).length)a.statePortraits=variants;
  else delete a.statePortraits;
  save();render();refreshPortraitSettings(a,key);
}
async function setPortraitSlot(a,key,file){
  const normal=key==='normal';
  if(!a||(!normal&&!Object.hasOwn(portraitStates,key)))return;
  const jobs=portraitJobs.get(a)||new Map(),job=Symbol(),editing=gmEdit;
  jobs.set(key,job);portraitJobs.set(a,jobs);
  const current=()=>jobs.get(key)===job&&gmEdit===editing&&state.sheets.includes(a);
  try{
    const src=await shrinkPortrait(file,normal?768:512);
    if(!current())return;
    if(normal){
      const thumb=await makeThumb(src);
      if(!current())return;
      portraitCache.set(a.id,src);
      thumbCache.set(a.id,{src,thumb,promise:Promise.resolve(thumb)});
      save();render();refreshPortraitSettings(a,key);
    }else writePortraitVariant(a,key,src);
    notify(normal?'Imagem do personagem atualizada':'Retrato de estado atualizado');
  }catch(err){if(jobs.get(key)===job)notify(err.message||'Não foi possível usar esta imagem.')}
  finally{if(jobs.get(key)===job)jobs.delete(key)}
}
function clearPortrait(a){
  portraitJobs.get(a)?.delete('normal');
  portraitCache.set(a.id,null);ensureThumb(a.id,null);save();
}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]'),a=c();if(!b||!a)return;
  const act=b.dataset.act,key=b.dataset.v;
  if(act==='portraitsettings')openPortraitSettings(a);
  if(act==='portrait'||(act==='portraitvariantpick'&&Object.hasOwn(portraitStates,key))){
    const input=$(act==='portrait'?'#portraitfile':'#portrait-variant-'+key);
    if(input){input.value='';input.click()}
  }
  if(act==='portraitconfirm'){
    clearPortrait(a);render();refreshPortraitSettings(a,'normal');notify('Imagem removida');
  }
  if(act==='portraitvariantremove'&&Object.hasOwn(portraitStates,key)){
    portraitJobs.get(a)?.delete(key);
    writePortraitVariant(a,key,null);notify('Retrato de estado removido');
  }
});
document.addEventListener('change',e=>{
  const input=e.target,file=input.files?.[0];
  if(file&&input.dataset.portraitInput)setPortraitSlot(c(),input.dataset.portraitInput,file);
});
dialog.addEventListener('close',()=>{if($('#portrait-settings[data-portrait-dialog]'))$('.portrait-shortcut')?.focus?.({preventScroll:true})});
const dropArt=e=>e.target.closest?.('.portrait-settings-art');
document.addEventListener('dragover',e=>{const art=dropArt(e);if(art&&[...(e.dataTransfer?.types||[])].includes('Files')){e.preventDefault();e.dataTransfer.dropEffect='copy';art.classList.add('dropping')}});
document.addEventListener('dragleave',e=>{const art=dropArt(e);if(art&&!art.contains(e.relatedTarget))art.classList.remove('dropping')});
document.addEventListener('drop',e=>{const art=dropArt(e);if(!art)return;e.preventDefault();art.classList.remove('dropping');const file=e.dataTransfer?.files?.[0];if(file)setPortraitSlot(c(),art.closest('[data-portrait-slot]').dataset.portraitSlot,file)});
