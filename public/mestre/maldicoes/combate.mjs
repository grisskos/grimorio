import {stats,calculate} from './motor.mjs';
import {btn,esc,section,grid,field,check} from './ui.mjs';
import {record,resource,dice,startState} from './ficha.mjs';
import {available,withOrigin,pools,damageTypes} from './galeria.mjs';

const names=['Falha crítica','Falha','Sucesso','Sucesso crítico'];
export function inPhase(base,id){
 const p=base.phases?.find(x=>x.id===id&&!x.disabled);
 if(!p)return base;
 const e=structuredClone(base);
 e.changes??={};e.attrs??={};
 for(const k in stats)if(p[k]!=null&&p[k]!=='')e.changes[k]={value:p[k]};
 for(const k in Rules.attrs)if(p[k]!=null&&p[k]!=='')e.attrs[k]=p[k];
 for(const k of ['techniques','protections','portrait','token'])if(p[k])e[k]=p[k];
 e.name=p.rename||e.name;
 return e;
}
export function soul(s,v,e){
 const r=s.soul/v.soul;
 if(!e.settings?.soulRules||!v.soul)return ['',0,0];
 return r<=0?['Morto',0,0]:r<.25?['Crítico · Exposto e Fragilizado · desvantagem',8,5]:r<.5?['Instável · Exposto',6,3]:r<.75?['Danificado',3,2]:['Estável',0,0];
}
export const fortitudeCD=s=>25+Math.floor(Math.max(0,-s.pv)/50);
export function resetActions(s,v,e){
 s.left=Object.fromEntries(Object.keys(pools).filter(k=>k!=='livre').map(k=>[k,k==='extra'?Number(e.settings?.extra||0):v[k]??0]));
 if(s.dying)s.loss=Math.ceil(Object.values(s.left).reduce((a,b)=>a+b,0)/2);
}
export function fresh(e,v){
 const s={...startState(v),spent:{},ready:{},phase:'',partial:v.parcial||0,total:v.total||0};
 resetActions(s,v,e);
 if(e.settings?.guard)s.temp=v.guarda||0;
 return s;
}
export function transition(base,s,key,book){
 const p=base.phases?.find(x=>!x.disabled&&x.id===key);
 if(!p&&key)throw Error('Fase indisponível.');
 const e=inPhase(base,key),v=calculate(e,book).final;
 for(const k of ['pv','pe','soul','temp']){
  const max=k==='temp'?0:v[k];
  const policy=p?.[k+'Policy'];
  if(policy==='set')s[k]=Number(p[k+'Start']||0);
  else if(policy==='fill'||s[k]==null)s[k]=max;
 }
 s.phase=key;s.lastHit=null;
 resetActions(s,v,e);
 return e;
}
export function advance(base,s,book,action=''){
 const list=(base.phases||[]).filter(x=>!x.disabled),next=list[list.findIndex(x=>x.id===s.phase)+1];
 if(!next?.auto)return;
 const limit=Number(next.threshold),v=calculate(inPhase(base,s.phase),book).final;
 const reached={round:s.round>=limit,pv:s.pv!=null&&s.pv<=limit,pct:v.pv>0&&s.pv!=null&&100*s.pv/v.pv<=limit,action:!!action&&action===next.after};
 if(reached[next.trigger]===true)transition(base,s,next.id,book);
}
export function spend(x,s,v,e){
 const k=x.pool||'livre',cfg=e.settings||{};
 const cost=Number(x.cost||0)+(Number(x.cost)>0?soul(s,v,e)[2]:0);
 if(s.ready[x.id]>s.round)throw Error('Em recarga até a rodada '+s.ready[x.id]+'.');
 if(x.limit!==''&&x.limit!=null&&(s.spent[x.id]||0)>=x.limit)throw Error('Usos esgotados.');
 if(cost>Number(s.pe))throw Error('Energia insuficiente.');
 if(cfg.economy&&k!=='livre'&&!(s.left[k]>0))throw Error('Sem ações deste tipo.');
 if(cfg.economy&&k!=='livre'&&s.dying&&Object.values(s.left).reduce((a,b)=>a+b,0)<=s.loss)throw Error('Limite de ações de Desafiando a Morte atingido.');
 if(cost)s.pe-=cost;
 if(cfg.economy&&k!=='livre')s.left[k]--;
 s.spent[x.id]=(s.spent[x.id]||0)+1;
 if(x.cooldown)s.ready[x.id]=s.round+Number(x.cooldown);
}
export function d20(s,v,e,label,n,random=dice,extra={}){
 const [,penalty]=soul(s,v,e);
 const a=random(20),b=penalty===8?random(20):null,face=b?Math.min(a,b):a;
 const parts=[b?'2d20 com desvantagem ['+a+', '+b+']':'1d20 ['+a+']',Number(n)>=0?'+ '+n:'− '+Math.abs(n)];
 if(penalty)parts.push('− '+penalty+' Alma');
 return record(s,label,{face,total:face+Number(n)-penalty,parts},extra);
}
export function heal(s,v,e,value){
 if(v.pv==null||s.pv==null)throw Error('Defina os pontos de vida.');
 const amount=s.dying?value/2:value;
 if(e.settings?.overflow){
  const cfg=e.settings;
  const conversion=readOverflowHealing({overflowEnabled:true,overflowPercent:cfg.percent??100,overflowCap:cfg.cap??'',overflowRound:cfg.round});
  s.temp=Math.max(s.temp,overflowPoints(Math.max(0,s.pv+amount-v.pv),conversion));
 }
 resource(s,'pv',amount,v.pv);
}
function ability(x,s,v,e,table){
 spend(x,s,v,e);
 const hit=d20(s,v,e,x.name,x.hit!==''&&x.hit!=null?x.hit:v.acerto??0,dice,{critFrom:x.critical||20});
 const mode=e.settings?.black;
 let kokusen=false;
 if(mode==='official'&&x.melee&&hit.face>=20-(s.streak||0)){
  kokusen=true;
  s.streak=Math.min((s.streak||0)+1,Math.floor(+e.settings.cl/2)||0);
  s.streakUntil=s.round+1;
 }else if(mode==='house'&&table?.house?.kokusen&&hit.face===20&&v.bt){
  const sides=Number(e.nd)<=15?12:10,check=dice(sides);
  kokusen=check<v.bt;
  hit.expr+=' · Kokusen d'+sides+' ['+check+'] < '+v.bt;
 }
 hit.kokusen=kokusen;
 if(kokusen)hit.kokusenCue={id:crypto.randomUUID(),at:Date.now()};
 s.lastHit={id:x.id,kokusen};
}
function damage(x,s,v,e,critical){
 const raw=x.dice||(x.kind==='Ofensiva'?v.dados:'');
 if(!raw&&!x.fixed)throw Error('Configure o dano ou cura na ação.');
 const terms=readTerms(raw),mult=critical?Number(x.mult||2):1;
 const first=terms.find(t=>t.sides&&t.direction===1);
 if(!Number.isInteger(mult)||mult>100||mult<1)throw Error('Use multiplicador inteiro de 1 a 100.');
 for(const t of terms)if(t.sides&&t.direction>0)t.count*=mult;
 const black=s.lastHit?.id===x.id&&s.lastHit.kokusen;
 if(black&&e.settings?.black==='house'&&first)first.count+=v.bt;
 if(terms.reduce((n,t)=>n+(t.count||0),0)>1000)throw Error('Use até 1.000 dados com crítico.');
 let result=resolvePool(terms,Number(x.reroll)||0,x.trigger&&x.trigger!=='Nenhuma'?'offer':false,dice);
 if(result.maxima?.length){
  result=finishSpellExplosion(result,result.maxima,x.trigger==='Máxima',dice);
  result.parts.push('Explosão + '+result.burst.extra.map(d=>d.value).join(' + ')+' + '+result.burst.bonus);
 }
 if(x.fixed){result.total+=Number(x.fixed);result.parts.push('fixo '+x.fixed)}
 if(black&&e.settings?.black==='official'){result.total*=1.5;result.parts.push('Raio Negro × 1,5 · ignora RD e resistência')}
 if(x.kind==='Cura'){
  spend(x,s,v,e);heal(s,v,e,Math.max(0,result.total));
 }
 record(s,x.name+(critical?' · crítico':'')+(x.damageType?' · '+x.damageType:''),result,{face:0,sides:0});
 if(s.lastHit?.id===x.id)s.lastHit=null;
}
export function runCombat(action,key,s,base,book,table,catalog,form){
 const e=inPhase(base,s.phase),v=calculate(e,book).final,cfg=e.settings||{};
 const amount=Number(form.amount||0);
 if(!Number.isFinite(amount)||amount<0)throw Error('Informe uma quantidade positiva.');
 if(action==='turn'){
  s.round++;resetActions(s,v,e);
  if(s.round>s.streakUntil)s.streak=0;
  if(cfg.guard)s.temp=Math.max(s.temp,v.guarda||0);
 }
 if(action==='phase')transition(base,s,key,book);
 if(action==='conditions')s.conditions=form.conditions;
 if(action==='soulDamage'){
  if(!v.soul)throw Error('Defina a Alma máxima antes de aplicar dano.');
  const raw=amount/3;
  if(!Number.isInteger(raw)&&!form.roundSoul)throw Error('Escolha como arredondar o dano à alma.');
  const loss=form.roundSoul==='up'?Math.ceil(raw):Math.floor(raw);
  resource(s,'soul',-loss,v.soul);
  record(s,'Dano à alma',{total:loss,parts:[amount+' ÷ 3']});
 }
 if(action==='roll'){
  const [name,n]=key.split('|');
  if(book.page(21).some(x=>x.pericia===name.split(' · ')[0]))spend({id:'pericia',pool:'comum'},s,v,e);
  d20(s,v,e,name,n);
 }
 if(action==='gain'&&key==='pv')heal(s,v,e,amount);
 else if(['reduce','gain'].includes(action))resource(s,key,(action==='reduce'?-1:1)*amount,key==='temp'?Number.MAX_SAFE_INTEGER:v[key]);
 if(action==='adjust'){
  if(!(key in s.left))throw Error('Ação inválida.');
  s.left[key]=amount;
 }
 if(action==='guard'){
  if(!v.pvPorAtaque)throw Error('Defina os PV temporários por ataque.');
  s.temp=Math.max(s.temp,v.pvPorAtaque);
 }
 if(action==='partial'){
  if(!s.partial)throw Error('Sem usos de Resistência Parcial.');
  const i=+form.degree;
  s.partial--;record(s,'Resistência Parcial',{total:s.partial,parts:[names[i]+' → '+names[i+1]+' · usos restantes']});
 }
 if(action==='dying'){
  s.dying=!s.dying;s.finish=false;
  s.loss=s.dying?Math.ceil(Object.values(s.left).reduce((a,b)=>a+b,0)/2):0;
 }
 if(action==='fort'){
  const cd=fortitudeCD(s);
  s.finish=d20(s,v,e,'Desafiando a Morte · CD '+cd,v.Fortitude??0).total<cd;
 }
 if(action==='restore'){
  if(key==='reverse'&&(e.origin==='Espírito Amaldiçoado'||v.reversa==null)||key==='regen'&&v.regeneracao==null)throw Error('Sem referência de cura para esta origem e BT.');
  const cost=form.wound==='limb'?10:form.wound==='internal'?8:key==='regen'?4:2;
  spend({id:key,cost,pool:form.pool},s,v,e);
  const value=form.wound==='life'?Math.max(0,key==='regen'?v.regeneracao:v.reversa):0;
  if(value)heal(s,v,e,value);
  record(s,key==='regen'?'Regeneração':'Energia Reversa',{total:value,parts:[cost+' PE · '+({life:'PV',internal:'Ferida interna',limb:'Membro'})[form.wound]]});
 }
 if(action==='incoming'){
  const defs=(e.defenses||[]).filter(d=>available(d,s.phase)).map(d=>({...d,types:d.general?[]:[d.damageType]}));
  if(Number(form.penetration)<0)throw Error('A penetração deve ser positiva.');
  const general=Math.max(Math.min(v.rd||0,v.rdIrredutivel||0),(v.rd||0)-Number(form.penetration||0));
  const result=damageResolution([{type:form.type,amount}],{general,defenses:defs,settings:table?.mechanics?.damage||{}});
  resource(s,'pv',-result.total,v.pv);
  record(s,'Dano recebido',{total:result.total,parts:[form.type,amount+' bruto']});
 }
 let used='';
 if(['hit','damage','crit','use'].includes(action)){
  const x=[...(e.actions||[]),...withOrigin(e,catalog)].find(x=>x.id===key&&available(x,s.phase));
  if(!x)throw Error('Ação indisponível nesta fase.');
  if(action==='hit')ability(x,s,v,e,table);
  else if(action==='use'){spend(x,s,v,e);record(s,x.name,{total:s.spent[x.id],parts:['Uso registrado']})}
  else damage(x,s,v,e,action==='crit');
  if(action==='hit'||action==='use'||x.kind==='Cura')used=key;
 }
 if(action!=='phase')advance(base,s,book,used);
}
export function battleTools(e,s,v,table){
 const cfg=e.settings||{},toggle=(enabled,html)=>enabled?html:'';
 const phase=e.phases?.find(p=>p.id===s.phase);
 return '<div class="row tests">'+(phase?'<b>'+esc(phase.name)+'</b>':'')+toggle(e.phases?.length,btn('phase','Base')+(e.phases||[]).filter(x=>!x.disabled).map(x=>btn('phase',esc(x.name),x.id,s.phase===x.id?'active':'')).join(''))+
 (s.pv!=null&&s.pv<=v.pv/2?'<b>Machucado</b>':'')+esc(soul(s,v,e)[0])+'</div>'+
 (phase?'<p class="prose">'+esc(phase.text)+'</p>':'')+
 toggle(cfg.economy,'<div class="row tests"><small>Definir com a quantidade</small>'+Object.entries(s.left).map(([k,v])=>btn('adjust',pools[k]+' · '+v,k)).join('')+'</div>')+
 '<div class="row tests">'+toggle(cfg.attackTemp,btn('guard','Proteção por ataque · '+(v.pvPorAtaque??'—')))+
 toggle(cfg.partial,field('degree','Resultado do TR','0',{'0':names[0],'1':names[1],'2':names[2]})+btn('partial','Melhorar TR · '+s.partial))+
 toggle(cfg.death,btn('dying',s.dying?'Encerrar estado':'Desafiar a morte'))+
 (s.dying?btn('fort','Fortitude · CD '+fortitudeCD(s))+'<b>−'+s.loss+' ações · cura pela metade'+(s.finish?' · pode ser finalizado com ação completa':'')+'</b>':'')+'</div>'+
 section('Aplicar dano com defesas',grid(field('type','Tipo de dano','',damageTypes(table))+field('penetration','Ignorar RD geral',0,'number','min="0"')+btn('incoming','Aplicar quantidade')))+
 toggle(v.soul,section('Aplicar dano à alma · p. 59',grid(field('roundSoul','Dividir quantidade por 3','',{'':'Sem arredondamento',down:'Para baixo',up:'Para cima'})+btn('soulDamage','Aplicar à alma'))))+
 toggle(cfg.regen||cfg.reverse,section('Recuperação',grid(field('wound','Objetivo','life',{life:'PV',limb:'Membro · 10 PE',internal:'Ferida interna · 8 PE'})+field('pool','Ação','comum',{comum:'Comum',rapida:'Rápida'})+toggle(cfg.regen,btn('restore','Regeneração · 4 PE','regen'))+toggle(cfg.reverse,btn('restore','Energia Reversa · 2 PE','reverse')))));
}
export function actionsHtml(e,s,v,catalog){
 const groups=[['Ações',e.actions||[]],['Defesas especiais',e.defenses||[]],['Características e dotes',withOrigin(e,catalog)]];
 return groups.map(([label,list],i)=>{
  const entries=list.filter(x=>s?available(x,s.phase):!x.disabled);
  if(!entries.length)return '';
  return '<h2>'+label+'</h2>'+entries.map(x=>{
   const count=x.limit!==''&&x.limit!=null?x.limit-(s?.spent[x.id]||0):null;
   const phase=e.phases?.find(p=>p.id===x.phase);
   const line=[x.category,x.page?'p. '+x.page:'',x.kind,phase?.name,pools[x.pool],x.cost?x.cost+' PE':'',x.cooldown?'recarga '+x.cooldown:'',s?.ready[x.id]>s?.round?'volta na rodada '+s.ready[x.id]:'',count!=null?count+' usos':'',x.general?'Geral':x.damageType,x.value,i===0?x.dice||v.dados:'',x.fixed?'fixo '+x.fixed:'',x.save,x.save?'CD '+(x.dc!==''?x.dc:v.cd):'',x.range?'alcance '+x.range:'',x.area?'área '+x.area:'',x.targets,x.conditions,x.optional?'opcional':''].filter(Boolean);
   const ready=s&&i!==1;
   return '<div class="item"><div class="spread"><div><b>'+esc(x.name)+'</b><div>'+esc(line.join(' · '))+'</div></div>'+
    (ready?'<div class="row">'+(i===0&&x.kind==='Ofensiva'?btn('hit','Acerto',x.id)+btn('damage','Dano',x.id)+btn('crit','Crítico',x.id):
     i===0&&x.kind==='Cura'?btn('damage','Curar',x.id):btn('use','Usar',x.id)+(i===0&&x.dice?btn('damage','Rolar',x.id):''))+'</div>':'')+'</div>'+
     (x.text||x.requires?section('Detalhes','<p class="prose">'+esc([x.requires,x.text].filter(Boolean).join('\n'))+'</p>'):'')+'</div>';
  }).join('');
 }).join('');
}
