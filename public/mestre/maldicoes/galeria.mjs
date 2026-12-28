import {esc,btn,grid,field,check,section,modal,opts,norm,notify,photo} from './ui.mjs';
import {calculate,stats} from './motor.mjs';
export const pools={comum:'Comum',rapida:'Rápida',bonus:'Bônus',movimento:'Movimento',reacao:'Reação',extra:'Personalizada',livre:'Livre'};
const titles={features:'Dotes e características',actions:'Ações',phases:'Fases',defenses:'Defesas especiais'};
const options={economy:'Contar ações',guard:'Guarda no início da rodada',attackTemp:'PV temporários por ataque',partial:'Resistência Parcial',death:'Desafiando a Morte',regen:'Regeneração',reverse:'Energia Reversa',soulRules:'Penalidades da alma',overflow:'Cura excedente em PV temporários'};
export const available=(x,phase)=>!x.disabled&&(!x.phase||x.phase===phase);
const phaseOptions=e=>({'':'Todas as fases',...Object.fromEntries(e.phases.map(p=>[p.id,p.name]))});
export function damageTypes(table){
 const custom=table?.mechanics;
 return [...Equip.allDamageTypes,...(custom?.enabled?.damageTypes?custom.types.filter(t=>!t.archived).map(t=>t.name):[])];
}
export function withOrigin(e,catalog){
 const group=['Feiticeiro Jujutsu','Usuário de Maldição'].includes(e.origin)?'Feiticeiro Jujutsu / Usuário de Maldição':e.origin;
 const features=e.features||[];
 return [...catalog.filter(x=>x.categoria==='Origem'&&x.grupo===group&&!features.some(f=>f.originId===x.id))
 .map(x=>({name:x.nome,text:x.descricao,id:x.id,page:x.pagina,originId:x.id,category:'Origem',optional:/opcional|Aumento de Energia|Estoque Adicional/i.test(x.nome)})),
 ...features.filter(x=>!x.originId||catalog.some(c=>c.id===x.originId&&c.grupo===group))];
}
export function rowFields(type,x,e,book,table){
 const v=calculate(e,book).final;
 const f=(k,t,s='text',a='',def='')=>field(k,t,x[k]??def,s,a);
 const n=(k,t,def='',min='')=>f(k,t,'number','step="any" '+min,def);
 const toggle=(k,t)=>check(k,t,x[k]);
 const common=f('name','Nome','text','required maxlength="100"')+toggle('disabled','Desativar');
 const phase=f('phase','Disponibilidade',phaseOptions(e));
 const action=f('pool','Ação consumida',pools,'',type==='actions'?'comum':'livre')+n('cost','Custo em PE',0,'min="0"')+n('limit','Usos por encontro','','min="0"')+n('cooldown','Recarga em rodadas',0,'min="0"');
 const text=f('text','Descrição e efeitos','area');
 const damage=f('damageType','Tipo de dano','text','list="damageOptions"')+'<datalist id="damageOptions">'+opts(damageTypes(table))+'</datalist>';
 if(type==='actions')return grid(common+phase+f('kind','Função',['Ofensiva','Defensiva','Suporte','Cura','Movimento','Reação','Especial'])+action+
 f('range','Alcance (m)','text','',v.alcance)+f('area','Área máxima (m)','text','',v.area)+f('targets','Alvos')+
 n('hit','Acerto · vazio usa a ficha')+n('dc','CD · vazio usa a ficha')+f('save','TR exigido')+f('dice','Dados · vazio usa a ficha')+
 n('fixed','Valor fixo adicional',0)+damage+n('critical','Margem crítica',20,'min="1" max="20"')+n('mult','Multiplicador',2,'min="1" max="100"')+
 f('trigger','Explosão',['Nenhuma','Encadeada','Máxima'])+f('reroll','Rerrolar uma vez',{0:'Desativado',1:'Resultados 1',2:'Resultados 1 e 2'})+toggle('melee','Corpo a corpo')+f('conditions','Condições aplicadas')+f('requires','Pré-requisitos')+text)+
 '<p>Referência · '+esc(v.dados??'sem dados')+' · acerto '+esc(v.acerto??'—')+' · CD '+esc(v.cd??'—')+'. Ataque usa a linha cheia. TR individual usa um ND a menos, exceto Calamidade ND 5 (−4 fixo). Área usa metade. Escolha a expressão de dano conforme pp. 53–54.</p>';
 if(type==='defenses')return grid(common+phase+f('kind','Proteção',{rd:'RD',resist:'Resistência (%)',immune:'Imunidade',weak:'Vulnerabilidade (%)'})+n('value','Valor',0,'min="0"')+damage+toggle('general','Todos os tipos')+text);
 if(type==='features')return grid(common+phase+f('category','Categoria')+f('activation','Uso em combate',{auto:'Automático pelos custos e usos',active:'Ativa sem custo'})+action+f('requires','Pré-requisitos')+text);
 const choices={keep:'Manter',fill:'Restaurar',set:'Substituir'};
 return grid(common+f('trigger','Transição',{manual:'Manual',pct:'PV em % ou menos',pv:'PV ou menos',round:'A partir da rodada',action:'Após usar uma ação'})+
 n('threshold','Limiar')+f('after','Ação que ativa',{'':'Escolha',...Object.fromEntries(e.actions.map(a=>[a.id,a.name]))})+toggle('auto','Transição automática')+
 f('rename','Novo nome')+field('portrait','Outro retrato','','file','accept="image/webp,image/png,image/jpeg"')+field('token','Outro token','','file','accept="image/webp,image/png,image/jpeg"')+
 ['pv','pe','soul','temp'].map(k=>f(k+'Policy',k.toUpperCase(),choices)+n(k+'Start','Valor de substituição')).join('')+f('techniques','Técnicas da fase','area')+f('protections','Resistências e imunidades','area')+text)+
 section('Sobrescrever estatísticas da fase',grid([...Object.keys(Rules.attrs),...Object.keys(stats)].map(k=>k==='dados'?f(k,stats[k]):n(k,stats[k]||k)).join('')))+
 '<p>Associe ações, dotes e defesas a esta fase nos respectivos editores. Os campos vazios herdam os valores do modelo.</p>';
}
export function catalogDialog(data,add){
 const favKey='grimorio-maldicoes-fav-'+account;
 let fav;
 try{fav=new Set(JSON.parse(localStorage.getItem(favKey)||'[]'))}catch{fav=new Set()}
 modal('Catálogo de inimigos',grid(field('search','Pesquisar','','search','id="catalogSearch"')+field('cat','Categoria','',['Todas',...new Set(data.map(x=>x.categoria))],'id="cat"')+check('fav','Favoritos',false))+'<div id="matches"></div>');
 let max=18;
 const render=()=>{
  const terms=norm($('#catalogSearch').value);
  const list=data.filter(x=>($('#cat').value==='Todas'||$('#cat').value===x.categoria)&&(!$('#miolo [name=fav]').checked||fav.has(x.id))&&norm([x.nome,x.grupo,x.descricao].join(' ')).includes(terms));
  $('#matches').innerHTML='<p>'+list.length+' resultados</p>'+list.slice(0,max).map(x=>'<div class="spread"><div><small>'+esc(x.categoria)+' · p. '+x.pagina+'</small><h3>'+esc(x.nome)+'</h3></div><div class="row">'+btn('star',fav.has(x.id)?'★ Favorita':'☆ Favoritar',x.id)+(add?btn('add','Adicionar',x.id):'')+'</div></div>'+section('Descrição e requisitos','<p class="prose">'+esc(x.descricao)+'</p>')).join('')+(max<list.length?btn('more','Ver mais'):'');
 };
 $('#miolo').oninput=()=>{max=18;render()};
 $('#miolo').onclick=ev=>{
  const b=ev.target.closest('[data-do]');if(!b)return;
  const {id,do:key}=b.dataset;
  if(key==='add'){const x=data.find(x=>x.id===id);add({id:crypto.randomUUID(),ref:id,name:x.nome,category:x.categoria,page:x.pagina,text:x.descricao});b.textContent='Adicionado';b.disabled=true;return}
  if(key==='star'){if(fav.has(id))fav.delete(id);else fav.add(id);try{localStorage.setItem(favKey,JSON.stringify([...fav]))}catch{}}
  if(key==='more')max+=18;
  render();
 };
 render();
}
export function collectionEditor(original,book,catalog,draft,tables,changed){
 const data=Object.fromEntries(Object.keys(titles).map(k=>[k,structuredClone(original[k]||[])]));
 const settings=original.settings||{};
 $('#extras').insertAdjacentHTML('beforeend','<div id="collections"></div>'+section('Regras opcionais de combate',grid(Object.entries(options).map(([k,t])=>check('set.'+k,t,settings[k])).join('')+
 field('set.black','Raio Negro',settings.black,{off:'Desativado',official:'Aptidão do livro · p. 69',house:'Regra da campanha'})+field('set.cl','Nível de Controle e Leitura',settings.cl,'number','min="0"')+field('set.extra','Ações personalizadas',settings.extra,'number','min="0"')+
 field('set.percent','Excedente convertido (%)',settings.percent??100,'number','min="1" max="100"')+field('set.cap','Limite por cura',settings.cap,'number','min="0"')+field('set.round','Arredondamento do excedente',settings.round,{down:'Para baixo',up:'Para cima'}))));
 const read=()=>({...data,settings:Object.fromEntries([...Object.keys(options),'black','cl','extra','percent','cap','round'].map(k=>{
  const field=$('#editor').elements['set.'+k];return [k,field.type==='checkbox'?field.checked:field.value]
 }))});
 const entity=()=>({...draft(),...read()});
 function render(){
  const e=entity();
  $('#collections').innerHTML=Object.entries(titles).map(([key,label])=>{
   const list=key==='features'?withOrigin(e,catalog):data[key];
   return '<div class="spread"><h3>'+label+'</h3><div class="row">'+(key==='features'?btn('catalog','Catálogo'):'')+btn('create','+ Adicionar',key)+'</div></div>'+
    list.map(x=>'<div class="spread item"><div><b>'+esc(x.name)+'</b> '+esc(x.category||x.kind||'')+(x.optional?' · opcional':'')+(x.disabled?' · desativada':'')+'</div><div class="row">'+btn('change','Editar',key+'|'+x.id)+btn('remove',x.originId?'Alternar':'Remover',key+'|'+x.id)+'</div></div>').join('');
  }).join('');
 }
 const commit=()=>{render();changed();$('#editor').elements.kind.dispatchEvent(new Event('input',{bubbles:true}))};
 $('#editor').elements.origin.addEventListener('change',commit);
 $('#editor').elements.table.addEventListener('change',commit);
 $('#collections').onclick=ev=>{
  const b=ev.target.closest('[data-do]');if(!b)return;
  ev.stopPropagation();
  const [key,id]=b.dataset.id.split('|'),op=b.dataset.do;
  if(op==='catalog')return catalogDialog(catalog,entry=>{data.features.push(entry);commit()});
  const e=entity(),items=data[key],x=(key==='features'?withOrigin(e,catalog):items).find(x=>x.id===id)||{id:crypto.randomUUID()};
  const put=row=>{const i=items.findIndex(y=>y.id===x.id);if(i<0)items.push(row);else items[i]=row;commit()};
  if(op==='remove'){
   if(x.originId)return put({...x,disabled:!x.disabled});
   if(key==='phases'&&[...data.actions,...data.features,...data.defenses].some(y=>y.phase===id))return notify('Reatribua os itens vinculados a esta fase antes de removê-la.');
   if(key==='actions'&&data.phases.some(y=>y.after===id))return notify('Altere o gatilho de fase antes de remover esta ação.');
   if(confirm('Remover '+x.name+'?')){items.splice(items.indexOf(x),1);commit()}return;
  }
  modal(titles[key],'<form id="detail">'+rowFields(key,x,e,book,tables.find(t=>t.id===e.table))+'<p role="alert"></p><button class="btn primary">Confirmar na ficha</button></form>');
  $('#miolo').onclick=$('#miolo').oninput=null;
  $('#detail').onsubmit=async event=>{
   event.preventDefault();const form=event.target,entry={...x};
   try{
    for(const f of form.elements){
     if(!f.name)continue;
     if(f.type==='file'){if(f.files[0])entry[f.name]=await photo(f.files[0]);continue}
     entry[f.name]=f.type==='checkbox'?f.checked:f.type==='number'&&f.value!==''?Number(f.value):f.value.trim();
    }
    if(!entry.name)throw Error('Informe o nome.');
    if(entry.dice)readTerms(entry.dice);
    if(entry.kind==='Cura'&&!entry.dice&&!entry.fixed)throw Error('Defina o valor ou os dados da cura.');
    if(entry.mult!==undefined&&entry.mult!==''&&!Number.isInteger(entry.mult))throw Error('Use um multiplicador inteiro.');
    if(entry.dados)readTerms(entry.dados);
    if(key==='defenses'&&!entry.general&&!entry.damageType)throw Error('Escolha um tipo ou marque Todos os tipos.');
    if(key==='phases'&&entry.trigger==='action'&&!entry.after)throw Error('Escolha uma ação.');
    if(key==='phases'&&['pv','pct','round'].includes(entry.trigger)&&entry.threshold==='')throw Error('Defina o limiar.');
    put(entry);$('#folha').close();
   }catch(err){form.querySelector('[role=alert]').textContent=err.message}
  };
 };
 render();
 return read;
}
