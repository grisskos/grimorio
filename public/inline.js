/* Edição no próprio lugar: clicar em um valor da ficha (nome, atributo, nível, Defesa, máximos, níveis de aptidão, ofícios…)
   troca o valor por um campo ali mesmo. Enter ou sair do campo salva; Esc desfaz. Nenhuma janela é aberta. */
let inlineKey=null,inlineAbilityPlace=null;
function skillLabel(a,name){
  if(name==='Ofício'){const n=(a?.oficios||[])[0];return n?'Ofício ('+n+')':'Ofício'}
  if(name==='Ofício 2'){const n=(a?.oficios||[])[1];return n?'Ofício ('+n+')':'Segundo ofício'}
  return name;
}
const maxProp={pv:'pvAdjust',pe:'peAdjust',soul:'soulAdjust'};
const inlineDefs={
  name:{type:'text',label:()=>'Nome do personagem',get:a=>a.name,set:(a,v)=>{v=v.trim();if(!v)throw Error('O nome não pode ficar vazio.');a.name=v.slice(0,72)},max:72},
  kind:{type:'select',label:()=>'Tipo',options:()=>[['Feiticeiro','Feiticeiro'],['Maldição','Maldição']],get:a=>a.kind,set:(a,v)=>{a.kind=v}},
  className:{type:'select',label:()=>'Especialização',options:a=>primaryClassChoices(a.origin,a).map(c=>[c,c]),get:a=>a.className,set:(a,v)=>{if(primaryClassChoices(a.origin,a).includes(v))a.className=v}},
  techniqueAttr:{type:'select',label:()=>'Atributo da energia',options:()=>[['','Padrão da especialização'],['INT','Inteligência'],['SAB','Sabedoria'],['PRE','Presença']],get:a=>a.techniqueAttr||'',set:(a,v)=>{a.techniqueAttr=v||null}},
  level:{type:'number',label:()=>'Nível',min:()=>1,max:maxLevel,get:a=>a.level,set:(a,v)=>{a.level=v}},
  attr:{type:'number',label:(a,k)=>Rules.attrs[k],min:()=>1,max:()=>40,get:(a,k)=>a.attrs[k],set:(a,v,k)=>{a.attrs[k]=v}},
  apt:{type:'number',label:(a,k)=>'Nível de aptidão em '+Rules.aptitudes[k],min:()=>0,max:()=>5,get:(a,k)=>a.aptitudes?.[k]||0,set:(a,v,k)=>{a.aptitudes={...(a.aptitudes||{}),[k]:v}}},
  max:{type:'number',label:(a,k)=>k==='pv'?'PV máximos':k==='pe'?liveResources(a).resourceLabel+' máxima':'Integridade máxima',min:()=>0,max:()=>99999,get:(a,k)=>liveResources(a)[k],
    set:(a,v,k)=>{const cur=liveResources(a)[k];a[maxProp[k]]=(Number(a[maxProp[k]])||0)+(v-cur)}},
  defense:{type:'number',label:()=>'Defesa',min:()=>0,max:()=>999,get:a=>liveResources(a).defense,set:(a,v)=>{a.defenseAdjust=(Number(a.defenseAdjust)||0)+(v-liveResources(a).defense)}},
  movement:{type:'number',label:()=>'Deslocamento (m)',decimal:()=>true,min:()=>0,max:()=>999,get:a=>liveResources(a).movement,
    set:(a,v)=>extSet(a,'movement',Number((extGet(a,'movement')+v-rawMovement(a,inventory(a))).toFixed(6)))},
  mod:{type:'number',label:()=>'Modificador da rolagem livre',min:()=>-99,max:()=>99,get:()=>modifier,set:(a,v)=>{modifier=v},nosave:true},
  oficio:{type:'text',label:(a,k)=>k==='0'?'Nome do primeiro ofício':'Nome do segundo ofício',get:(a,k)=>(a.oficios||[])[k]||'',set:(a,v,k)=>{const o=[...(a.oficios||['',''])];o[k]=v.trim().slice(0,40);a.oficios=o},max:40,placeholder:'Ex.: Ferreiro'},
  pick:{type:'select',label:(a,k)=>'Escolha de '+(abilityById(k)?.name||''),options:(a,k)=>abilityById(k)?.pick==='attr'?Object.keys(Rules.attrs).map(x=>[x,Rules.attrs[x]]):[['','Escolha uma perícia'],...Rules.skills.map(s=>[s.name,skillLabel(a,s.name)])],
    get:(a,k)=>(a.picks||{})[k]||'',set:(a,v,k)=>{a.picks={...(a.picks||{}),[k]:v}}}
};
function inlineParts(key){const i=key.indexOf(':');return i<0?[key,undefined]:[key.slice(0,i),key.slice(i+1)]}
// Valor exibido: um botão que vira campo ao ser clicado.
function inl(key,display,cls='',extraLabel='',place=null){
  const [name,k]=inlineParts(key),def=inlineDefs[name],a=c(),label=def.label(a,k);
  if(inlineKey===key&&(place===null||place===(inlineAbilityPlace||'sheet'))){
    const id='inl-'+key.replace(/[^a-z0-9]/gi,'-');
    if(def.type==='select')return '<select id="'+id+'" class="inlinput '+cls+'" data-inline="'+esc(key)+'" aria-label="'+esc(label)+'">'+def.options(a,k).map(([v,l])=>'<option value="'+esc(v)+'" '+(String(v)===String(def.get(a,k))?'selected':'')+'>'+esc(l)+'</option>').join('')+'</select>';
    const num=def.type==='number',textNumber=num&&(def.signed||def.decimal?.(a,k));
    const attrs=textNumber?'inputmode="decimal" maxlength="14"':
      num?'inputmode="numeric" step="1" min="'+def.min(a,k)+'" max="'+def.max(a,k)+'"':'maxlength="'+(def.max||80)+'"';
    return '<input id="'+id+'" class="inlinput '+cls+(num?' num':'')+'" data-inline="'+esc(key)+'" type="'+(num&&!textNumber?'number':'text')+'" '+attrs+' value="'+esc(def.get(a,k))+'" placeholder="'+esc(def.placeholder||'')+'" aria-label="'+esc(label)+'" enterkeyhint="done" autocomplete="off">';
  }
  return '<button type="button" class="inl '+cls+'" data-act="inline" data-v="'+esc(key)+'" title="Clique para editar: '+esc(label)+'">'+display+'<span class="sr-only">, editar '+esc(label)+extraLabel+'</span></button>';
}
function focusInline(){const el=document.querySelector('[data-inline]');if(!el)return;el.focus({preventScroll:true});if(el.select)el.select();el.scrollIntoView({block:'nearest'})}
function openInline(key,place){const open=document.querySelector('[data-inline]');if(open)commitInline(open,false);inlineKey=key;inlineAbilityPlace=place;render({keepBuffForm:key.startsWith('ext:')});focusInline()}
function commitInline(el,rerender=true){
  const key=el.dataset.inline;if(!key||el.dataset.done)return;el.dataset.done='1';
  const [name,k]=inlineParts(key),def=inlineDefs[name],a=c();let v=el.value;
  try{
    if(def.type==='number'){
      const decimal=def.decimal?.(a,k),raw=String(v).trim().replace(/[−–]/g,'-');
      const valid=decimal?/^[+-]?\d+(?:[.,]\d+)?$/:/^[+-]?\d+$/;
      if(!valid.test(raw))throw Error(decimal?'Digite um número, como 1,5 ou −3.':'Digite um número inteiro.');
      v=Number(raw.replace(',','.'));const lo=def.min(a,k),hi=def.max(a,k);if(v<lo||v>hi)throw Error(def.label(a,k)+': use um valor entre '+lo+' e '+hi+'.');
    }
    if(String(def.get(a,k))!==String(v)){def.set(a,v,k);if(!def.nosave){reconcile(a);save()}if(name==='level'||name==='className')notifyChoices(a)}
  }catch(err){notify(err.message);delete el.dataset.done;el.focus();el.select?.();return}
  if(inlineKey===key)inlineKey=null;
  if(name==='pick')keepOpen=k;
  if(rerender){render({keepBuffForm:name==='ext'});const b=document.querySelector('[data-act="inline"][data-v="'+CSS.escape(key)+'"]');if(b&&document.activeElement===document.body)b.focus({preventScroll:true})}
}
function cancelInline(el){el.dataset.done='1';const key=inlineKey;inlineKey=null;render({keepBuffForm:key?.startsWith('ext:')});document.querySelector('[data-act="inline"][data-v="'+CSS.escape(key||'')+'"]')?.focus({preventScroll:true})}
function notifyChoices(a){const pend=pendingChoices(a);notify((a.level?'Nível '+a.level:'')+(pend?' · '+(pend===1?'1 escolha pendente':pend+' escolhas pendentes'):''))}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act="inline"]');if(b)openInline(b.dataset.v,b.closest?.('[data-ability-place]')?.dataset.abilityPlace||null)});
document.addEventListener('keydown',e=>{
  const el=e.target.closest?.('[data-inline]');if(!el)return;
  if(e.key==='Enter'){e.preventDefault();commitInline(el)}
  else if(e.key==='Escape'){e.preventDefault();cancelInline(el)}
});
document.addEventListener('change',e=>{const el=e.target.closest?.('select[data-inline]');if(el)commitInline(el)});
document.addEventListener('focusout',e=>{const el=e.target.closest?.('[data-inline]');if(el)setTimeout(()=>{if(el.isConnected)commitInline(el)},0)});
// Origem: várias escolhas juntas (clã, perícias da origem, anatomia), editadas no próprio cartão do personagem.
function originInline(a){
  return '<form class="form origininline" id="origininline">'+originForm(a)+'<div id="originopts" class="fgrid">'+originConfig(a)+'</div><div class="entryactions"><button class="add small">Salvar origem</button>'+button('origincancel','Cancelar','btn small')+'</div></form>';
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(!b)return;if(b.dataset.act==='originedit'){inlineKey='origin';render();$('#origininline select')?.focus()}if(b.dataset.act==='origincancel'){inlineKey=null;render()}});
document.addEventListener('submit',e=>{
  const f=e.target;if(f.id!=='origininline')return;e.preventDefault();
  const a=c(),d=Object.fromEntries(new FormData(f));
  if(d.origin===mutantOrigin&&!primaryClassChoices(d.origin,a).includes(a.className)){notify('Use Editar ficha para escolher uma especialização que ainda não pertence a outro núcleo.');return}
  a.origin=d.origin;a.clan=d.origin==='Herdado'?d.clan:'';a.originSkills=[d.pick0,d.pick1].filter(Boolean);a.originMode=d.originMode||'Treinado';a.shadowEyes=!!d.shadowEyes;syncAnatomy(a);applyCustomOrigin(a,d);
  if(a.origin==='Restringido'){a.className='Restringido';a.multi=[]}
  if(isMutant(a))a.multi=[];
  inlineKey=null;reconcile(a);save();render();notify('Origem salva');
});
