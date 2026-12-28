import {btn,esc,section,grid,field,img,tipos,notify} from './ui.mjs';
import {stats,saves} from './motor.mjs';
import {skillList,skillBonus} from './ficha.mjs';
import {available,pools,withOrigin,damageTypes} from './galeria.mjs';
import {soul,names,fortitudeCD,incomingDamage} from './combate.mjs';

const sign=n=>n==null?'—':n>0?'+'+n:String(n);
const line=items=>esc(items.filter(x=>x!=null&&x!=='').join(' · '));
const prose=text=>text?'<p class="prose">'+esc(text)+'</p>':'';
const empty=text=>'<p class="subtle">'+esc(text)+'</p>';
const rolls=(name,n,label=name)=>n==null?'':btn('roll','<span>'+esc(label)+'</span><b>'+icon('dice')+esc(sign(n))+'</b>',name+'|'+n,'test-btn');
const heading=(glyph,title)=>'<h2>'+icon(glyph)+title+'</h2>';
const segmented=(key,labels,current)=>'<div class="segments" role="group">'+Object.entries(labels).map(([id,label])=>
 '<button type="button" data-do="'+key+'" data-id="'+id+'" aria-pressed="'+(current===id)+'">'+label+'</button>').join('')+'</div>';

export function panelPrefs(id){
 const key='grimorio:combate:'+account+':'+id;
 let stars=new Set();
 try{stars=new Set(JSON.parse(localStorage.getItem(key)||'[]'))}catch{}
 return {tab:'attacks',source:'all',table:'',stars,toggle(id){
   if(stars.has(id))stars.delete(id);else stars.add(id);
   try{localStorage.setItem(key,JSON.stringify([...stars]))}catch{notify('Favoritos disponíveis só nesta visita.')}
 }};
}
function header({e,s,instance,instances,table}){
 const encounter=instance?.entry;
 const others=encounter&&instances.length>1?field('switchEnemy','Instância',encounter.id,Object.fromEntries(instances.map(o=>[o.id,o.name]))):'';
 return '<div class="battle-head">'+img(e.portrait||e.token,'battle-picture')+
 '<div><div class="kicker">'+line([tipos[e.kind],e.grade,e.tier,e.nd!==''&&e.nd!=null?'ND '+e.nd:''])+'</div><h1>'+esc(e.name)+'</h1>'+
 '<div class="context">'+icon(encounter?'users':'lock')+(encounter?line([table?.name,encounter.visible?'Visível':'Oculto',encounter.tokenName]):'Simulação local · ficha original preservada')+'</div></div>'+
 '<div class="battle-nav">'+others+'<div class="row"><strong>Rodada '+s.round+'</strong>'+btn('turn','Avançar rodada '+icon('refresh'),'','primary')+'</div><div class="row">'+
 (encounter?btn('persist',icon('copy')+' Guardar cópia'):'')+btn('leave',icon('arrowleft')+(encounter?' Encontro':' Voltar à ficha'))+'</div></div></div>';
}
function defenses(e,s,v){
 const defs=(e.defenses||[]).filter(x=>available(x,s.phase));
 const labels={...defenseNames,rd:'RD'};
 const list=defs.map(x=>'<div class="protection">'+icon(x.kind==='weak'?'alert':'shieldhalf')+'<div><b>'+esc(labels[x.kind])+
 (x.kind==='immune'?'':' '+esc(x.value??0)+(x.kind==='rd'?'':'%'))+'</b> · '+esc(x.general?'Geral':x.damageType)+
 '<div>'+esc(x.name)+'</div>'+prose(x.text)+'</div></div>').join('');
 const summary=['RD '+(v.rd??'—'),...Object.entries(labels).map(([k,label])=>{
  const n=defs.filter(x=>x.kind===k).length;return n?label+' ×'+n:'';
 })].filter(Boolean).join(' · ');
 return section('Defesas especiais',list+prose(e.protections)||empty('Sem defesas adicionais.'))+'<div class="def-summary">'+esc(summary)+'</div>';
}
function statsPanel({e,s,calc,book}){
 const v=calc.final,skills=skillList(book),attrs=Object.keys(Rules.attrs);
 const keys={ca:'shield',rd:'shieldhalf',acerto:'target',cd:'gauge',atencao:'activity',mov:'speed',iniciativa:'clock',bt:'award'};
 const values=Object.entries(keys).map(([k,g])=>{
  const str=k==='mov'?'Deslocamento':stats[k];
  const value=['acerto','iniciativa','bt'].includes(k)?sign(v[k]):v[k]??'—';
  const body='<span>'+icon(g)+str+'</span><b>'+(k==='iniciativa'&&v[k]!=null?icon('dice'):'')+esc(value)+(k==='mov'&&v[k]!=null?' m':'')+'</b>';
  return k==='iniciativa'&&v[k]!=null?btn('roll',body,'Iniciativa|'+v[k]):'<div>'+body+'</div>';
 }).join('');
 const groups=attrs.map(attr=>{
  const rows=skills.filter(x=>x.attr===attr).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR')).map(x=>{
   const {trained,value}=skillBonus(e,v,x);
   return rolls(x.name+(trained?' · D':''),value);
  }).join('');
  return rows?'<h3>'+esc(Rules.attrs[attr])+' · '+attr+'</h3>'+rows:'';
 }).join('');
 return '<aside class="battle-stats plate" tabindex="-1">'+heading('stats','Estatísticas')+'<div class="battle-values">'+values+'</div>'+
 heading('shield','Testes de resistência')+Object.keys(saves).map(k=>rolls(stats[k],v[k],stats[k]+' · '+saves[k])).join('')+
 defenses(e,s,v)+section('Atributos',attrs.map(k=>rolls(k,Rules.mod(e.attrs?.[k]),Rules.attrs[k]+' · '+(e.attrs?.[k]??10))).join(''))+
 section('Perícias',groups?empty('D · Dominada')+groups:empty('Defina os valores de perícia na ficha.'))+
 (e.gear?section('Equipamentos',prose(e.gear)):'')+section('Parâmetros e referências',Object.keys(stats).filter(k=>!(k in keys)&&v[k]!=null).map(k=>'<div class="pair">'+stats[k]+' <b>'+esc(v[k])+'</b></div>').join('')+calc.warnings.map(empty).join(''))+'</aside>';
}
function featureActive(x,e){
 return x.pool&&x.pool!=='livre'||x.cost>0||x.cooldown>0||x.limit!=null&&x.limit!==''||
  e.phases?.some(p=>p.trigger==='action'&&p.after===x.id)||x.activation==='active';
}
function card(x,{e,s,calc,prefs},feature){
 const v=calc.final,attack=!feature&&x.kind==='Ofensiva',cure=!feature&&x.kind==='Cura';
 const active=!feature||featureActive(x,e);
 const fav=prefs.stars.has(x.id);
 const cost=x.cost>0?Number(x.cost)+soul(s,v,e)[2]:0;
 const count=x.limit!==''&&x.limit!=null?x.limit-(s.spent[x.id]||0):null;
 const meta=line([x.category,x.page?'p. '+x.page:'',x.kind,active?pools[x.pool||'livre']:'Passiva',x.damageType,x.optional?'Opcional':'',
  cost?cost+' PE':'',count!=null?count+' usos':'',s.ready[x.id]>s.round?'Volta na rodada '+s.ready[x.id]:x.cooldown?'Recarga '+x.cooldown:'']);
 const details=[x.requires?'Pré-requisitos · '+x.requires:'',x.text,x.conditions?'Condições · '+x.conditions:''].filter(Boolean).join('\n');
 const formula=[x.dice||(attack?v.dados:''),x.fixed?sign(x.fixed):''].filter(Boolean).join(' ');
 const data=line([x.range?'Alcance '+x.range:'',x.area?'Área '+x.area:'',x.targets,x.save?x.save+' CD '+(x.dc!==''&&x.dc!=null?x.dc:v.cd??'—'):'']);
 const controls=attack?btn('hit',icon('dice')+' Acerto '+esc(sign(x.hit!==''&&x.hit!=null?x.hit:v.acerto??0)),x.id,'primary')+
    btn('damage',icon('sword')+' Dano',x.id)+btn('crit','Crítico ×'+esc(x.mult||2),x.id,'critical'):
    cure?btn('damage',icon('heart')+' Curar',x.id,'primary'):active?btn('use','Usar',x.id)+(x.dice?btn('damage',icon('dice')+' Rolar',x.id):''):'';
 const title='<b>'+esc(x.name)+'</b>';
 return '<div class="move" data-move="'+esc(x.id)+'"><button class="pin" type="button" data-do="star" data-id="'+esc(x.id)+'" aria-pressed="'+fav+'" aria-label="Favoritar '+esc(x.name)+'">'+icon('star')+'</button>'+
 (details?'<details><summary>'+title+'</summary>'+prose(details)+'</details>':title)+
 '<div class="move-meta">'+meta+'</div>'+(formula?'<strong class="formula-short">'+icon('dice')+esc(formula)+'</strong>':'')+
 (data?'<span class="distances">'+data+'</span>':'')+(controls?'<div class="row">'+controls+'</div>':'')+'</div>';
}
function effects(s){
 return (s.conditions?section('Condições da ficha',prose(s.conditions)+btn('clearConditions','Remover')):'')+
 (s.effects||[]).map(x=>'<div class="effect"><details><summary>'+icon('hourglass')+esc(x.name)+' ×'+esc(x.count)+
  (x.until?' · '+(x.until-s.round)+' rod.':' · Contínuo')+'</summary>'+prose(x.text||'Sem detalhes adicionais.')+'</details>'+
 btn('removeEffect',icon('x')+' Remover',x.id)+'</div>').join('')+
 section('Adicionar efeito',grid(field('effectName','Condição','','text','maxlength="100"')+field('duration','Rodadas · 0 para contínuo',0,'number','min="0"')+
 field('count','Contador',1,'number','min="1"')+'<label class="wide">Detalhes<textarea name="effectText" rows="3" maxlength="4000"></textarea></label>'+btn('addEffect','Adicionar','','primary')),true)+
 section('Texto de condições da ficha',field('conditions','Condições',s.conditions,'area','maxlength="4000"')+btn('conditions','Aplicar'));
}
function center(ctx){
 const {e,s,prefs,catalog,calc}=ctx,v=calc.final,cfg=e.settings||{};
 const actions=(e.actions||[]).filter(x=>available(x,s.phase)),traits=withOrigin(e,catalog).filter(x=>available(x,s.phase));
 const reaction=x=>x.kind==='Reação'||x.pool==='reacao';
 const parts={attacks:actions.filter(x=>!reaction(x)&&x.kind==='Ofensiva'),tech:actions.filter(x=>!reaction(x)&&x.kind!=='Ofensiva'),
  traits:traits.filter(x=>!reaction(x)),react:[...actions,...traits].filter(reaction),effects:[]};
 const tabs={attacks:'Ataques',tech:'Técnicas',traits:'Características e dotes',react:'Reações',effects:'Efeitos ativos'};
 const moves=parts[prefs.tab].sort((a,b)=>Number(prefs.stars.has(b.id))-Number(prefs.stars.has(a.id)));
 const extra={tech:e.techniques,traits:e.special}[prefs.tab];
 const phase=e.phases?.find(p=>p.id===s.phase);
 const indicators=[s.conditions,...(s.effects||[]).map(x=>x.name+' ×'+esc(x.count)+(x.until?' · '+(x.until-s.round)+' rod.':''))].filter(Boolean);
 return '<section class="battle-center plate" tabindex="-1">'+btn('jump',icon('stats')+' Estatísticas','stats','mobile-skip')+
 (e.phases?.length?'<div class="row phase">Fase '+btn('phase','Base','',!phase?'active':'')+e.phases.filter(p=>!p.disabled).map(p=>btn('phase',esc(p.name),p.id,p===phase?'active':'')).join('')+'</div>'+prose(phase?.text):'')+
 (cfg.economy?'<div class="economy">'+Object.entries(s.left).map(([k,n])=>'<button type="button" data-do="adjust" data-id="'+esc(k)+'" title="Definir quantidade de ações">'+esc(pools[k])+' <b>'+esc(n)+'</b></button>').join('')+'</div>':'')+
 (indicators.length?'<div class="row tokens">'+indicators.map(t=>btn('moveTab',icon('hourglass')+esc(t),'effects')).join('')+'</div>':'')+
 segmented('moveTab',tabs,prefs.tab)+(prefs.tab==='effects'?effects(s):
 (moves.map(x=>card(x,ctx,traits.includes(x))).join('')+prose(extra)||empty('Nenhuma ação nesta categoria para a fase atual.')))+
 (cfg.partial||cfg.death||s.dying||cfg.attackTemp?'<div class="row special">'+
 (cfg.attackTemp?btn('guard','Proteção por ataque · '+(v.pvPorAtaque??'—')):'')+
 (cfg.partial?field('degree','Resultado do TR','0',{'0':names[0],'1':names[1],'2':names[2]})+btn('partial','Melhorar TR · '+s.partial):'')+
 (cfg.death?btn('dying',s.dying?'Encerrar estado':'Desafiar a morte'):'')+
 (s.dying?btn('fort','Fortitude · CD '+fortitudeCD(s))+'<b>−'+s.loss+' ações · cura pela metade'+(s.finish?' · pode ser finalizado com ação completa':'')+'</b>':'')+'</div>':'')+'</section>';
}

const resources={pv:['Vida','heart','Dano','Cura'],pe:['Energia','bolt','Gastar','Recuperar'],temp:['PV temporários','shield','Retirar','Adicionar'],soul:['Alma','flame','Reduzir','Restaurar']};
function meters({s,calc,e,rules}){
 const v=calc.final,cfg=e.settings||{};
 const meter=([key,[label,glyph,minus,plus]])=>{
  const value=s[key],max=v[key],scale=key==='temp'?Math.max(1,v.pv||0,value):max;
  if(value==null||key!=='temp'&&max==null)return '';
  const status=key==='pv'&&value<=max/2?'Machucado':key==='soul'?soul(s,v,e)[0]:'';
  return '<div class="battle-track '+key+'"><div class="battle-track-top">'+icon(glyph)+'<b>'+label+'</b>'+
    '<input aria-label="Ajuste manual de '+label+'" title="Definir valor atual diretamente" type="number" step="any" data-value="'+key+'" value="'+esc(value)+'">'+
    (max!=null?'<span>/ '+esc(max)+'</span>':'')+'</div>'+
    (status?'<strong>'+icon('activity')+' '+esc(status)+'</strong>':'')+
    (scale>0?'<input aria-label="Barra de '+label+'" type="range" min="0" max="'+scale+'" step="1" title="Ajuste manual do valor atual" data-slider="'+key+'" value="'+Math.max(0,value)+'">':'')+
    '<div class="row">'+btn('reduce','− '+minus,key)+btn('gain','+ '+plus,key)+'</div>'+
    (key==='pv'?section('Dano com defesas',grid(field('type','Tipo de dano','',damageTypes(rules))+field('penetration','Ignorar RD geral',0,'number','min="0"'))+
    '<output class="preview" aria-live="polite"></output>'+btn('incoming','Aplicar dano','','primary')):'')+
    (key==='soul'&&max?section('Dano à alma · p. 59',grid(field('roundSoul','Dividir quantidade por 3','',{'':'Sem arredondamento',down:'Para baixo',up:'Para cima'})+btn('soulDamage','Aplicar à alma'))):'')+'</div>';
 };
 return '<section class="battle-res plate" tabindex="-1">'+btn('jump',icon('dice')+' Rolagens','feed','skip')+heading('heart','Recursos')+
 '<div class="qty">'+field('amount','Quantidade',1,'number','min="0" step="any"')+
 '<div>'+[-100,-10,-1,1,10,100].map(n=>btn('step',sign(n),n)).join('')+'</div></div>'+
 Object.entries(resources).map(meter).join('')+btn('jump',icon('swords')+' Ações','center','mobile-skip')+
 (cfg.regen||cfg.reverse?section('Recuperação',grid(field('wound','Objetivo','life',{life:'PV',limb:'Membro · 10 PE',internal:'Ferida interna · 8 PE'})+field('pool','Ação','comum',{comum:'Comum',rapida:'Rápida'})+
 (cfg.regen?btn('restore','Regeneração · 4 PE','regen'):'')+(cfg.reverse?btn('restore','Energia Reversa · 2 PE','reverse'):''))):'')+'</section>';
}
function logPanel({tables,prefs,table,e}){
 return '<section class="battle-feed plate" tabindex="-1">'+btn('jump',icon('heart')+' Recursos','res','skip')+heading('dice','Rolagens')+
 (e.table?empty(table?.name||'Mesa indisponível'):field('watchTable','Acompanhar mesa',prefs.table,{'':'Somente local',...Object.fromEntries(tables.map(t=>[t.id,t.name]))}))+
 segmented('source',{all:'Todas',players:'Jogadores',mine:'Minhas rolagens'},prefs.source)+
 '<div class="roll-history-list" tabindex="0" aria-label="Histórico de rolagens"></div>'+
 '<div class="share-roll"></div></section>';
}
export function mergeHistory(history,shared,name,source){
 const local=history.map(h=>({...h,actor:h.actor||name}));
 const ids=new Set(local.map(h=>h.rollId).filter(Boolean));
 const rows=shared.filter(h=>!h.byMaster||!ids.has(h.id));
 if(source==='players')return rows.filter(h=>!h.byMaster);
 return [...local,...rows.filter(h=>source==='all'||h.byMaster)].sort((a,b)=>(b.at||0)-(a.at||0));
}
function watch(ctx){
 const {prefs,e,s,table}=ctx;
 const latest=s.history.find(h=>h.face||h.poolRoll);
 tableRollFeed.watchMaster(table,(shared,error)=>{
  const host=$('.battle-feed .roll-history-list');
  if(!host)return;
  const list=mergeHistory(s.history,shared||[],e.name,prefs.source);
  paintRollHistory(host,list,'',empty(!table&&prefs.source==='players'?'Selecione uma mesa.':shared?'Nenhuma rolagem neste filtro.':'Consultando a mesa…'));
  const shareable=table&&latest?.rollId&&prefs.source!=='players'&&!shared?.some(h=>h.byMaster&&h.id===latest.rollId);
  $('.share-roll').innerHTML=(error?button('table-rolls-refresh','Tentar atualizar a mesa','btn'):'')+
   (shareable?btn('shareRoll',icon('share')+' Compartilhar · '+esc(latest.name),latest.rollId):'');
 });
}
export async function shareRoll({s,table},id){
 const h=s.history.find(h=>h.rollId===id);
 if(!h||!table)return;
 if(!Number.isSafeInteger(h.total)||h.expr.length>4096)throw Error('Esta rolagem excede o formato aceito pela mesa. O resultado ficou local.');
 if(!confirm('Compartilhar como Mestre com '+table.name+'?\n'+h.name+' · '+h.total+'\n'+h.expr))return;
 const {name,expr,total,rollId,face,sides,critFrom,kokusen}=h;
 if(await tableRollFeed.shareMaster(table.id,{name,expr,total,rollId,face,sides,critFrom,kokusen}))notify('Rolagem compartilhada.');
}
export function combatFields(root){
 return Object.fromEntries([...root.querySelectorAll('[name]')].map(f=>[f.name,f.value]));
}
function preview(ctx,root){
 const output=root.querySelector('.preview');
 if(!output)return;
 try{
  const {total,lines:[d]}=incomingDamage(ctx.e,ctx.s,ctx.calc.final,ctx.rules,combatFields(root));
  const temp=Math.min(ctx.s.temp,total);
  output.textContent=[...d.immunity,...d.resistance,...d.weakness,...d.reductions].map(x=>x.name).concat(
   [d.cancelled?'Efeitos anulados':'',total+' de dano',temp?temp+' temporários · '+(total-temp)+' PV':'']).filter(Boolean).join(' · ');
 }catch(err){output.textContent=err.message}
}
function marked(root){
 const map=new Map();
 for(const d of root.querySelectorAll('details:not(.roll-entry)')){
  const key=d.closest('[data-move]')?.dataset.move||d.querySelector('summary').textContent;
  map.set(key,d);
 }
 return map;
}
export function drawPanel(root,ctx,execute,keep=false,action=''){
 const open=keep?[...marked(root)].filter(([,d])=>d.open).map(([k])=>k):[];
 const fields=keep?combatFields(root):{};
 const active=document.activeElement,scroll=root.querySelector('.battle-feed .roll-history-list');
 const picture=keep&&root.querySelector('.battle-picture[src]');
 const scrollTop=keep?root.querySelector('.battle-rail')?.scrollTop:0;
 const focus=keep&&root.contains(active)?['do','id','slider','value'].map(k=>active.dataset[k]):null;
 const card=$('#rollcard');
 root.innerHTML=header(ctx)+'<div class="battle-grid">'+statsPanel(ctx)+center(ctx)+'<div class="battle-stack"><div class="battle-rail">'+meters(ctx)+logPanel(ctx)+'</div></div></div>';
 card.classList.remove('roll-live');
 $('.battle-stack').prepend(card);
 if(picture&&picture.dataset.photo===$('.battle-picture').dataset.photo)$('.battle-picture').replaceWith(picture);
 if(keep&&scroll&&!['source','watchTable'].includes(action))$('.battle-feed .roll-history-list').replaceWith(scroll);
 const nodes=marked(root);
 for(const k of open)if(nodes.has(k))nodes.get(k).open=true;
 for(const f of root.querySelectorAll('[name]')){
  if(['watchTable','switchEnemy'].includes(f.name)||action==='addEffect'&&['effectName','duration','count','effectText'].includes(f.name)||action==='clearConditions'&&f.name==='conditions')continue;
  if(fields[f.name]!=null)f.value=fields[f.name];
 }
 if(focus&&focus.some(Boolean)){
  const next=[...root.querySelectorAll('button,[data-slider],[data-value]')].find(b=>['do','id','slider','value'].every((k,i)=>b.dataset[k]===focus[i]));
  next?.focus({preventScroll:true});
 }
 watch(ctx);
 $('.battle-rail').scrollTop=scrollTop||0;
 root.onkeydown=event=>{
  if(event.key==='Enter'&&event.target.dataset.value){event.preventDefault();event.target.blur()}
 };
 root.oninput=event=>{
  const f=event.target,k=f.dataset.slider;
  if(k)f.closest('.battle-track').querySelector('[data-value]').value=Number(f.value).toFixed(0);
  if(['type','amount','penetration'].includes(f.name))preview(ctx,root);
 };
 root.onchange=event=>{
  const f=event.target,k=f.dataset.slider||f.dataset.value;
  if(k){
   const target=f.value;
   f.closest('.battle-track').querySelector('[data-value]').value=ctx.s[k];
   const range=f.closest('.battle-track').querySelector('[data-slider]');
   if(range)range.value=ctx.s[k];
   if(target===''||+target!==ctx.s[k])execute('setResource',k,{target});
  }
  if(f.name==='switchEnemy'||f.name==='watchTable'){
   const value=f.value;
   f.value=f.name==='switchEnemy'?ctx.instance.entry.id:ctx.prefs.table;
   execute(f.name,value);
  }
 };
 preview(ctx,root);
}
export function stopPanel(root){
 root.onkeydown=root.oninput=root.onchange=null;
 tableRollFeed.watchMaster(null);
 const card=$('#rollcard');card.hidden=true;root.after(card);
}
