/* Modificadores externos: números fixos que vêm de fora da ficha e se somam ao valor. */
const extFields=[
  {k:'defense',group:'Combate',label:'Defesa (CA)',get:a=>Number(a.defenseAdjust||0),set:(a,v)=>{a.defenseAdjust=v}},
  {k:'initiative',group:'Combate',label:'Iniciativa'},
  {k:'attention',group:'Combate',label:'Atenção'},
  {k:'movement',group:'Combate',label:'Deslocamento (m)',decimal:true},
  {k:'rd',group:'Combate',label:'Redução de dano'},
  {k:'hit',group:'Combate',label:'Acerto (ataques e feitiços)'},
  {k:'damage',group:'Combate',label:'Dano (ataques e feitiços)'},
  {k:'cd',group:'Combate',label:'CD da técnica'},
  {k:'pvmax',group:'Recursos',label:'PV máximos',get:a=>Number(a.pvAdjust||0),set:(a,v)=>{a.pvAdjust=v}},
  {k:'pemax',group:'Recursos',label:a=>resourceClass(a)==='Restringido'?'Estamina máxima':'Energia máxima',get:a=>Number(a.peAdjust||0),set:(a,v)=>{a.peAdjust=v}},
  {k:'soulmax',group:'Recursos',label:'Integridade máxima',get:a=>Number(a.soulAdjust||0),set:(a,v)=>{a.soulAdjust=v}},
  {k:'skills',group:'Testes',label:'Todas as perícias'},
  {k:'saves',group:'Testes',label:'Todos os testes de resistência'},
  ...Object.entries(Rules.attrs).map(([k,n])=>({k:'attr.'+k,group:'Atributos',label:n,short:k}))
];
const extField=k=>extFields.find(f=>f.k===k);
const modifierFields=a=>house(a,'lockedSoul')?extFields.filter(f=>f.k!=='soulmax'):extFields;
const extLabel=(a,f)=>typeof f.label==='function'?f.label(a):f.label;
function extGet(a,k){const f=extField(k);if(!f)return 0;if(f.get)return f.get(a);if(k.startsWith('attr.'))return Number(a.ext?.attr?.[k.slice(5)]||0);return Number(a.ext?.[k]||0)}
function extSet(a,k,v){
  const f=extField(k);if(!f)return;if(f.set){f.set(a,v);return}
  const ext={...(a.ext||{})};
  if(k.startsWith('attr.')){const at={...(ext.attr||{})};if(v)at[k.slice(5)]=v;else delete at[k.slice(5)];ext.attr=at;if(!Object.keys(at).length)delete ext.attr}
  else if(v)ext[k]=v;else delete ext[k];
  a.ext=ext;
}
// Entram nos cálculos como efeitos (os de Defesa e dos máximos já são os ajustes da ficha).
function extEffects(a){
  const out=[],src='Modificador externo',x=a.ext||{};
  for(const k of ['initiative','attention','movement','rd','hit','damage','cd','skills','saves']){const v=Number(x[k]||0);if(v)out.push({t:k,v,src})}
  for(const [k,v] of Object.entries(x.attr||{}))if(Number(v))out.push({t:'attr',k,v:Number(v),src});
  return out;
}
// Campo "outros" junto do valor.
function extPill(a,k,title=''){
  const v=extGet(a,k),display=extField(k)?.decimal?(v>=0?'+':'')+fmt(v):sign(v);
  return inl('ext:'+k,display,'adjval extpill'+(v?' on':''),title);
}
function modifierTable(a){
  const fields=modifierFields(a),groups=[...new Set(fields.map(f=>f.group))];
  return '<section class="extmods" aria-labelledby="external-modifiers-title"><h3 id="external-modifiers-title">Bônus e ajustes</h3>'+
    '<p class="sectionhint">Clique no valor para editar um modificador fixo.</p>'+
    groups.map(group=>'<section class="extgroup"><h4>'+group+'</h4><div class="extgrid">'+
      fields.filter(f=>f.group===group).map(f=>'<div class="extrow'+(extGet(a,f.k)?' on':'')+'"><span>'+esc(extLabel(a,f))+'</span>'+extPill(a,f.k)+'</div>').join('')+
      '</div></section>').join('')+'</section>';
}
function modifierSettings(a){
  const fields=modifierFields(a),groups=[...new Set(fields.map(f=>f.group))];
  const tests=(label,property,list)=>'<details><summary>'+label+'</summary><div class="fgrid topgap">'+list.map(({name})=>
    field(property==='skillAdjust'?skillLabel(a,name):name,property+':'+name,a[property]?.[name]??0,'number','min="-99" max="99"')).join('')+'</div></details>';
  return '<details><summary>Bônus e ajustes</summary><div class="form topgap"><p class="sectionhint">Ajustes fixos somados aos valores da ficha. Use Buffs para efeitos temporários.</p>'+
    groups.map(g=>'<fieldset><legend>'+g+'</legend><div class="fgrid">'+fields.filter(f=>f.group===g).map(f=>
      field(extLabel(a,f),'ext:'+f.k,extGet(a,f.k),'number','min="-999" max="999"'+(f.decimal?' step="any"':''))).join('')+'</div></fieldset>').join('')+
    tests('Por teste de resistência','saveAdjust',saveList)+tests('Por perícia','skillAdjust',Rules.skills)+'</div></details>';
}
function applyModifierSettings(a,data){
  for(const {k} of modifierFields(a)){
    const name='ext:'+k;
    if(!Object.hasOwn(data,name))continue;
    const value=Number(data[name])||0;
    if(extGet(a,k)!==value)extSet(a,k,value);
  }
  for(const [property,list] of [['skillAdjust',Rules.skills],['saveAdjust',saveList]]){
    const values={...a[property]};
    for(const {name} of list){
      if(!Object.hasOwn(data,property+':'+name))continue;
      const value=Number(data[property+':'+name])||0;
      if(value)values[name]=value;else delete values[name];
    }
    if(Object.keys(values).length||a[property])a[property]=values;
  }
}
inlineDefs.ext={type:'number',signed:true,label:(a,k)=>'Modificador externo: '+extLabel(a,extField(k)||{label:k}),min:()=>-999,max:()=>999,
  decimal:(a,k)=>Boolean(extField(k)?.decimal),get:(a,k)=>extGet(a,k),set:(a,v,k)=>extSet(a,k,v)};
