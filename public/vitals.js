/* Pontos de vida, energia, estamina e integridade da alma: alteração rápida e pontos temporários.
   Digite −15 para tirar, +10 para somar ou 30 para definir o valor atual.
   Temporários (Livro de Regras, p. 366): não se acumulam — fica o maior valor — e o limite é metade do máximo comum,
   salvo efeitos que digam o contrário. Dano à alma ignora PV temporários. */
let resEditing=null,resFlash=null;
const lastBars={};
const resourceFields={pv:{used:'damage',temp:'tempPV'},pe:{used:'spent',temp:'tempPE'},stamina:{used:'staminaSpent',temp:'tempStamina'}};
function tempOf(a,t){const k=resourceFields[t]?.temp;return k?Math.max(0,Math.trunc(Number(a[k])||0)):0}
function resCurrent(a,t,r=liveResources(a)){
  if(t==='soul')return r.soulStatus.cur;
  const max=r[t]??0,value=max-(Number(a[resourceFields[t]?.used])||0);
  return t==='pv'?Math.min(max,value):clamp(value,0,max);
}
function resWords(a,t){
  if(t==='pv')return {short:'PV',sub:'Dano',add:'Cura',temp:'Temporários'};
  if(t==='pe'||t==='stamina')return {short:t==='stamina'||resourceClass(a)==='Restringido'?'estamina':'PE',sub:'Gastar',add:'Recuperar',temp:'Temporários'};
  return {short:'integridade',sub:'Dano',add:'Recuperar'};
}
function parseRes(v){const m=String(v??'').replace(/[−–]/g,'-').replace(/\s/g,'').match(/^([+-]?)(\d{1,5})$/);return m?{sign:m[1],n:Number(m[2])}:null}
function applyRes(a,t,op,n,opts={}){
  const signed=t==='pv'&&op==='set';
  n=clamp(Math.trunc(Number(n)||0),signed?-Number.MAX_SAFE_INTEGER:0,Number.MAX_SAFE_INTEGER);
  const r=liveResources(a),before={cur:resCurrent(a,t,r),temp:tempOf(a,t)};
  if(t==='soul'){
    const prev=r.soul-before.cur;let next=prev;
    if(op==='sub')next=prev+n;else if(op==='add')next=prev-n;else if(op==='set')next=r.soul-n;
    next=clamp(next,0,r.soul);
    if(next!==prev){
      a.soulDamage=next;
      a.soulWound=clamp((Number(a.soulWound)||0)+next-prev,0,Rules.resources(primaryCoreSheet(a)).pv);
    }
  }else{
    if(!Object.hasOwn(resourceFields,t)||r[t]==null)return {before,after:before};
    const {used:k,temp:tk}=resourceFields[t],max=r[t],temp=before.temp;
    const pv=t==='pv',limit=pv?Number.MAX_SAFE_INTEGER:max,death=pv?deathProgress(a):null;
    if(op==='sub'){
      if(pv&&opts.applyRd)n=amountAfterReduction(n,r.rd);
      const absorb=Math.min(temp,n),hit=n-absorb;
      a[tk]=temp-absorb;a[k]=clamp((Number(a[k])||0)+hit,0,limit);
      if(pv&&hit&&!death.dead&&r.soulStatus.key!=='destruida'){
        if(before.cur<=0)markDeathFailure(a);
        else if(resCurrent(a,t,r)<-max)setDeathProgress(a,{...death,successes:0,dead:'damage'});
      }
    }
    else if(op==='add'&&!death?.dead){
      const cur=before.cur+n,stable=pv&&max>0&&before.cur<=0&&n>0&&cur>=0;
      a[k]=clamp(max-(stable?Math.max(1,cur):cur),0,limit);
      if(stable)setDeathProgress(a,{...death,successes:0});
    }
    else if(op==='set'){
      a[k]=clamp(max-n,0,limit);
      if(pv&&n>0&&max>0){
        if(death.dead)delete a.deathSaves;
        else setDeathProgress(a,{...death,successes:0});
      }
    }
    else if(op==='temp')a[tk]=opts.stack?temp+n:Math.max(temp,Math.min(n,Math.floor(max/2)));
    else if(op==='cleartemp')a[tk]=0;
  }
  reconcile(a);
  return {before,after:{cur:resCurrent(a,t),temp:tempOf(a,t)}};
}
function resOp(sign){return sign==='-'?'sub':sign==='+'?'add':'set'}
const resAmount=(t,op,p)=>t==='pv'&&op==='set'&&p.sign==='-'?-p.n:p.n;
function resPreview(a,t,op,input,stack){
  const p=parseRes(input),w=resWords(a,t);
  if(!p)return String(input||'').trim()?'Use só números: −15, +10 ou 30.':'Digite −15 para tirar, +10 para somar ou um número para definir o valor.';
  if(op==='auto')op=resOp(p.sign);
  const b=structuredClone(a),{before,after}=applyRes(b,t,op,resAmount(t,op,p),{stack}),max=liveResources(b)[t];
  if(op==='temp'){const cap=Math.floor(max/2);return 'Temporários '+before.temp+' → '+after.temp+(stack?' (acumulando)':p.n>cap&&after.temp===cap?' (limite: metade do máximo, '+cap+')':after.temp===before.temp&&p.n<before.temp?' (fica o maior valor)':'')}
  let text=(t==='soul'?'Integridade ':w.short.charAt(0).toUpperCase()+w.short.slice(1)+' ')+before.cur+' → '+after.cur+' / '+max;
  if(after.temp!==before.temp)text+=' · temporários '+before.temp+' → '+after.temp;
  if(t==='pv'){
    const was=lifeState(a).key,now=lifeState(b).key;
    if(now!==was)text+=now==='portas'?' · Portas da morte':now==='morto'?' · Morte':now==='machucado'?' · Machucado':'';
    if(now==='portas')text+=' · Medicina DT '+deathDC(after.cur);
  }
  if(t==='soul'){const was=soulState(a).key,now=soulState(b);if(now.key!==was)text+=' · '+now.label}
  return text;
}
function resEditor(a,t){
  const w=resWords(a,t),hasTemp=t!=='soul',temp=tempOf(a,t);
  return '<form class="reseditor" id="resform" data-type="'+t+'" autocomplete="off">'+
    '<div class="resinput"><input name="amount" inputmode="numeric" enterkeyhint="done" maxlength="7" placeholder="−15, +10 ou 30" aria-label="Valor para '+esc(w.short)+'" aria-describedby="respreview"></div>'+
    '<div class="resops">'+
      opButton('sub','op-sub',icon('minus')+esc(w.sub))+opButton('add','op-add',icon('plus')+esc(w.add))+(hasTemp?opButton('temp','op-temp',icon('shieldhalf')+esc(w.temp)):'')+opButton('set','op-set','Definir')+
    '</div>'+
    '<output id="respreview" class="respreview" aria-live="polite">'+esc(resPreview(a,t,'auto','',false))+'</output>'+
    '<div class="resextra">'+
      (hasTemp?'<label class="stackcheck"><input type="checkbox" name="stack"> Efeito que acumula e ignora o limite</label>':'')+
      (hasTemp&&temp?button('restemp0','Zerar temporários ('+temp+')','linkbtn',t):'')+
      button('rescancel','Fechar','linkbtn',t)+
    '</div></form>';
}
function opButton(op,cls,label){return '<button type="submit" name="op" value="'+op+'" class="'+cls+'"><span class="oplabel">'+label+'</span><small class="opres" aria-hidden="true"></small></button>'}
// Mostra, em cada botão, como o valor ficaria; e na linha de prévia, o que o Enter faz.
function refreshRes(f,hover){
  const a=c(),t=f.dataset.type,raw=f.elements.amount.value,p=parseRes(raw),stack=!!f.elements.stack?.checked;
  f.querySelectorAll('button[name=op]').forEach(b=>{const out=b.querySelector('.opres');if(!p){out.textContent='';return}const s=structuredClone(a),r=applyRes(s,t,b.value,resAmount(t,b.value,p),{stack});out.textContent=b.value==='temp'?'fica +'+r.after.temp:'fica '+r.after.cur+(r.after.temp!==r.before.temp?' · temp. '+r.after.temp:'')});
  const op=hover||(p?resOp(p.sign):'auto'),names={sub:resWords(a,t).sub,add:resWords(a,t).add,set:'Definir',temp:resWords(a,t).temp||''};
  f.querySelector('.respreview').textContent=(p&&!hover?'Enter = '+names[op]+': ':'')+resPreview(a,t,hover||'auto',raw,stack);
}
function closeResEditor(){if(!resEditing)return;resEditing=null;const f=$('#resform');f?.closest('.resource')?.classList.remove('editing');f?.remove()}
function submitRes(f,op){
  const a=c(),t=f.dataset.type,p=parseRes(f.elements.amount.value);
  if(!p){f.elements.amount.focus();f.querySelector('.respreview').textContent=resPreview(a,t,op,f.elements.amount.value,false);f.classList.remove('shake');void f.offsetWidth;f.classList.add('shake');return}
  if(op==='auto')op=resOp(p.sign);
  const stack=!!f.elements.stack?.checked,{before,after}=adjustResource(a,t,op,resAmount(t,op,p),{stack}),w=resWords(a,t);
  resEditing=null;resFlash={id:a.id,t,delta:after.cur-before.cur,temp:after.temp-before.temp};save();render();
  const parts=[];if(after.cur!==before.cur)parts.push(sign(after.cur-before.cur)+' '+w.short);if(after.temp!==before.temp)parts.push('temporários '+before.temp+' → '+after.temp);
  const msg=parts.length?parts.join(' · '):'Nada mudou: '+w.short+' já está no limite.';notify(msg.charAt(0).toUpperCase()+msg.slice(1));
}
function openResEditor(t){
  resEditing=resEditing===t?null:t;render();
  const input=$('#resform input[name="amount"]');
  if(input){
    input.focus({preventScroll:true});
    $('#resform').scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  }
}
// Clique fora do editor fecha antes de qualquer outra ação redesenhar a ficha.
document.addEventListener('click',e=>{if(resEditing&&!e.target.closest('.reseditor,[data-act="resedit"]'))closeResEditor()},true);
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]');
  if(!b)return;const act=b.dataset.act,v=b.dataset.v,a=c();
  if(act==='resedit')openResEditor(v);
  if(act==='rescancel'||act==='editresource')closeResEditor();
  if(act==='restemp0'){adjustResource(a,v,'cleartemp',0);resFlash={id:a.id,t:v,delta:0,temp:-1};resEditing=null;save();render();notify('Temporários zerados')}
});
document.addEventListener('submit',e=>{const f=e.target;if(f.id!=='resform')return;e.preventDefault();submitRes(f,e.submitter?.value||'auto')});
document.addEventListener('keydown',e=>{
  const f=e.target.closest?.('#resform');if(!f)return;
  if(e.key==='Escape'){e.preventDefault();closeResEditor();$('[data-act="resedit"][data-v="'+f.dataset.type+'"]')?.focus();return}
  if(e.key==='Enter'&&e.target.name==='amount'){e.preventDefault();submitRes(f,'auto')}
});
document.addEventListener('input',e=>{const f=e.target.form;if(f?.id==='resform')refreshRes(f)});
document.addEventListener('change',e=>{const f=e.target.form;if(f?.id!=='resform'||e.target.name!=='stack')return;refreshRes(f,e.target.checked?'temp':'')});
// Passar o mouse (ou o foco) por Dano, Cura, Temporários ou Definir mostra o resultado antes de aplicar.
function opPreview(e,leaving){
  const b=e.target.closest?.('#resform button[name="op"]');if(!b)return;const f=b.form,stack=!!f.elements.stack?.checked;
  refreshRes(f,leaving?(stack?'temp':''):b.value);
}
document.addEventListener('mouseover',e=>opPreview(e,false));document.addEventListener('mouseout',e=>opPreview(e,true));
document.addEventListener('focusin',e=>opPreview(e,false));document.addEventListener('focusout',e=>opPreview(e,true));
// Depois de cada renderização: barras deslizam do valor anterior e o número alterado sobe na tela.
function afterRender(a){
  const calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.querySelectorAll('.resource[data-res]').forEach(row=>{
    const t=row.dataset.res,track=row.querySelector('.track'),pct=Number(track?.dataset.pct),id=a.id+':'+t,prev=lastBars[id];lastBars[id]=pct;
    if(!track||prev===undefined||prev===pct||calm)return;
    const fill=track.querySelector('.fill'),ghost=track.querySelector('.ghost'),ease='cubic-bezier(.2,.8,.2,1)';
    fill.animate([{width:prev+'%'},{width:pct+'%'}],{duration:420,easing:ease});
    if(pct<prev)ghost.animate([{width:prev+'%'},{width:prev+'%',offset:.35},{width:pct+'%'}],{duration:900,easing:ease});
  });
  if(resFlash&&resFlash.id===a.id){
    const f=resFlash;resFlash=null;const value=document.querySelector('.resource[data-res="'+f.t+'"] .rvalue');
    if(value&&(f.delta||f.temp)){
      const tag=document.createElement('span');tag.className='rdelta '+(f.delta<0?'neg':f.delta>0?'pos':'tmp');tag.setAttribute('aria-hidden','true');
      tag.textContent=f.delta?sign(f.delta):(f.temp>0?'+'+f.temp+' temp.':'temp.');value.append(tag);setTimeout(()=>tag.remove(),1300);
    }
  }
}
