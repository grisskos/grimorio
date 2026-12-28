import {esc,btn,opts,field,check,grid,section,img,observe,photo,request,notify,modal,tipos,posturas,origens,graus,patamares,narrativa,norm,endpoint} from './ui.mjs';

import {indexTables} from './motor.mjs';
import {controls,readParams,wireParams} from './parametros.mjs';
import {calculate} from './motor.mjs';
import {extraFields,skillList,sheet} from './ficha.mjs';
import {collectionEditor,catalogDialog} from './galeria.mjs';
import {fresh,inPhase,actionsHtml,runCombat} from './combate.mjs';
import {instanceUrl,instanceList,roster,sendInitiative,chooseDeployment} from './encontros.mjs';
import {drawPanel,stopPanel,panelPrefs,combatFields,shareRoll} from './painel.mjs';
let prefs,panel;
let session=null,catalog,readExtra,instance=null,encounterTable='',instances=[];
async function refs(){
 if(book)return;
 const [t,c]=await Promise.all([request(endpoint+'?ref=tables-v1'),request(endpoint+'?ref=catalog-v1')]);
 book=indexTables(t);catalog=c.catalogo;
}
async function encounter(table){
 if(!table)throw Error('Crie uma campanha no Escudo para abrir um encontro.');
 const rows=await instanceList(table);
 if(session){stopPanel(root);prefs=panel=null}
 encounterTable=table;instances=rows;session=instance=editing=null;
 root.innerHTML='<div class="spread"><h1>Encontro</h1><div class="row">'+btn('back','Biblioteca')+btn('roster','Atualizar')+'</div></div>'+
 '<div class="row">'+field('roster','Campanha',table,tableNames(),'id="roster"')+btn('balance','Avaliar encontro')+'</div><div id="estimate"></div><article>'+roster(rows)+'</article>';
 $('#roster').onchange=e=>run(()=>encounter(e.target.value));
}
async function openInstance(table,key){
 await refs();
 const [r,rows]=await Promise.all([request(instanceUrl(table,key)),table===encounterTable&&instances.length?instances:instanceList(table)]);
 instances=rows;
 $('#rollcard').hidden=true;
 instance=r;encounterTable=table;
 const {entry}=r;
 editing={entity:{...entry.entity,table,name:entry.name}};
 session=entry.state;prefs=panelPrefs(entry.source||entry.id);
 battle();
}
let book;
const root=$('#livro'),id=()=>crypto.randomUUID();
let tables=[],items=[],cursor='',page=0,view='cards',editing=null,dirty=false,busy=false;
const filters={q:'',kind:'',tier:'',nd:'',origin:'',grade:'',table:'',stance:'',folder:'',show:'',order:'name'};
const url=k=>endpoint+'?id='+encodeURIComponent(k);
const tableNames=()=>Object.fromEntries(tables.map(t=>[t.id,t.name]));
const title=e=>[tipos[e.kind],e.grade,e.nd!==''&&e.nd!=null?'ND '+e.nd:'',e.tier].filter(Boolean).join(' · ');
function credits(){
 return section('Créditos e referência','<p>Feiticeiros &amp; Maldições 2.5 · Grimório das Maldições, versão 1, p. 3. Projeto de fãs, gratuito. Desenvolvimento de Setsugiri, Parker, Jou, Justoneblock, Camelo, Kamisori, Bianco, A1rtur Butler e Afty. Diagramação e edição de Setsugiri. Jujutsu Kaisen e artes do mangá de Gege Akutami.</p>');
}
export async function abrir(){
 root.innerHTML='<p>Consultando a biblioteca…</p>';
 const [res,mesas]=await Promise.all([request(endpoint),request('/api/master/mesas')]);
 tables=mesas.tables;items=res.entries;cursor=res.cursor;
 const query=new URLSearchParams(location.search),table=query.get('table');
 if(tables.some(t=>t.id===table)){
  try{return await (query.get('instance')?openInstance(table,query.get('instance')):encounter(table))}
  catch(err){notify(err.message)}
 }
 library();
}
function library(){
 session=null;
 editing=null;dirty=false;
 const select=(k,label,values)=>field(k,label,filters[k],{'':'Todos',...values});
 const by=(k,label)=>select(k,label,Object.fromEntries([...new Set(items.map(e=>e[k]).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'pt-BR',{numeric:true})).map(v=>[v,v])));
 root.innerHTML='<div class="spread"><div><small>ACERVO DO MESTRE</small><h1>Grimório das Maldições</h1></div><div class="row">'+
 (tables.length?btn('roster','Encontro'):'')+btn('index','Catálogo')+btn('reference','Tabelas')+btn('import','Importar JSON')+'<input id="file" type="file" accept=".json" hidden>'+btn('new','+ Nova ficha','','primary')+'</div></div>'+
 '<div class="row shelf">'+Object.entries({'':'Biblioteca',threat:'Ameaças',npc:'NPCs',template:'Modelos',favorite:'Favoritos',archive:'Arquivo'}).map(([k,v])=>btn('tab',v,k,filters.show===k?'active':'')).join('')+'</div>'+
 '<form id="filters"><div class="row">'+field('q','Pesquisar',filters.q,'search','placeholder="Nome, apelido ou tag"')+field('order','Ordenar',filters.order,{name:'Nome',nd:'ND crescente',grade:'Grau',tier:'Patamar'})+
 btn('layout',view==='cards'?'Lista':'Cards')+btn('clear','Limpar')+'</div>'+
 section('Filtros · '+['kind','tier','nd','origin','grade','table','stance','folder'].filter(k=>filters[k]).length+' ativos',grid(select('kind','Classificação',tipos)+select('stance','Atitude',posturas)+by('origin','Origem')+by('grade','Grau')+by('nd','ND')+by('tier','Patamar')+select('table','Campanha',{'-':'Sem campanha',...tableNames()})+by('folder','Coleção')))+'</form>'+
 '<div id="entries"></div>'+credits();
 $('#filters').onsubmit=e=>e.preventDefault();
 $('#filters').oninput=({target})=>{filters[target.name]=target.value;page=0;results()};
 $('#file').onchange=async e=>{try{
  const file=e.target.files[0];if(!file)return;
  if(file.size>4000000)throw Error('Arquivo maior que 4 MB.');
  const record=JSON.parse(await file.text());
  if(record?.version!==1||!record.name)throw Error('Formato incompatível.');
  if(!confirm('Importar uma nova ficha privada? As imagens permanecem vinculadas à conta de origem.'))return;
  const copy={...record,id:id(),table:'',archive:false};delete copy.source;
  await save(copy,null);library();notify('Ficha importada.');
 }catch(err){notify(err.message)}finally{e.target.value=''}};
 results();
}
function results(){
 const f=filters;
 const list=items.filter(e=>Boolean(e.archive)===(f.show==='archive')&&
  (f.show==='npc'?e.kind!=='threat':f.show==='threat'?e.kind==='threat':['favorite','template'].includes(f.show)?e[f.show]:true)&&
  ['kind','tier','nd','origin','grade','stance','folder'].every(k=>!f[k]||f[k]===e[k])&&
  (!f.table||(f.table==='-'?!e.table:e.table===f.table))&&norm([e.name,e.alias,e.tags].join(' ')).includes(norm(f.q)));
 const rank=e=>f.order==='tier'?patamares.indexOf(e.tier):f.order==='grade'?graus.indexOf(e.grade):f.order==='nd'?Number(e.nd):0;
 list.sort((a,b)=>rank(a)-rank(b)||a.name.localeCompare(b.name,'pt-BR'));
 page=Math.max(0,Math.min(page,Math.ceil(list.length/12)-1));
 $('#entries').innerHTML='<div class="spread"><p>'+list.length+' resultados'+(cursor?' nos resumos carregados':'')+'</p>'+(cursor?btn('more','Mais resumos'):'')+'</div>'+
 (list.length?'<div class="collection '+view+'">'+list.slice(page*12,page*12+12).map(e=>
 '<article><button class="cover" data-do="read" data-id="'+esc(e.id)+'">'+img(e.portrait)+'<span><small>'+esc(title(e))+'</small><strong>'+esc(e.name)+'</strong><span>'+esc([e.origin,posturas[e.stance],tableNames()[e.table],e.folder].filter(Boolean).join(' · '))+'</span>'+
 (e.kind!=='npc'?'<b>'+esc([e.pv!=null?'PV '+e.pv:'',e.ca!=null?'CA '+e.ca:''].filter(Boolean).join('  /  '))+'</b>':'')+
 '<span class="synopsis">'+esc(e.summary)+'</span></span></button><div class="row">'+btn('favorite',e.favorite?'★ Favorita':'☆ Favoritar',e.id)+btn('copy',e.template?'Usar modelo':'Duplicar',e.id)+btn('edit','Editar',e.id)+'</div></article>').join('')+'</div>':'<p class="empty">Nenhuma ficha nesta seleção.</p>')+
 '<div class="row">'+(page?btn('prev','Anterior'):'')+(list.length>12?'Página '+(page+1):'')+((page+1)*12<list.length?btn('next','Próxima'):'')+'</div>';
 observe();
}
async function save(entity,revision){
 const r=await request(url(entity.id),{entity,revision});
 const rest=Object.fromEntries(['id','name','folder','grade','tier','summary','nd','ca','pv','kind','stance','origin','tags','alias','portrait','table','archive','template','favorite'].map(k=>[k,entity[k]]));
 items=[{...rest,revision:r.revision},...items.filter(e=>e.id!==entity.id)];
 return r.revision;
}
function edit(record){
 readExtra=null;
 editing=record;
 const e=record.entity;
 const pick=(k,label,list)=>field(k,label,e[k],'text','maxlength="80" list="'+k+'-list"')+'<datalist id="'+k+'-list">'+opts(list)+'</datalist>';
 const asset=k=>'<div class="row">'+img(e[k],'mini')+field(k,k==='token'?'Token':'Retrato','','file','accept="image/webp,image/png,image/jpeg"')+(e[k]?check('remove'+k,'Remover',false):'')+'</div>';
 root.innerHTML='<form id="editor"><div class="spread"><h1>'+esc(e.name||'Nova ficha')+'</h1><div class="row">'+btn('back','Cancelar')+btn('export','Exportar rascunho')+'<button class="btn primary" type="submit">Salvar ficha</button></div></div>'+
 section('Identidade',grid(field('name','Nome',e.name,'text','maxlength="100" required')+field('kind','Classificação',e.kind,tipos)+field('stance','Atitude',e.stance,posturas)+
 field('table','Campanha',e.table,{'':'Biblioteca pessoal',...tableNames()})+pick('origin','Origem',origens)+field('subtype','Subcategoria',e.subtype)+pick('grade','Grau',graus)+pick('tier','Patamar',patamares)+field('nd','Nível de desafio',e.nd,'number','step="any"')+field('folder','Coleção',e.folder,'text','maxlength="80"')+field('tags','Tags',e.tags,'text','maxlength="120"')+check('template','Usar como modelo',e.template)+field('summary','Resumo',e.summary,'area','maxlength="4000"'))+grid(asset('portrait')+asset('token')),true)+
 section('Dossiê narrativo',grid(Object.entries(narrativa).map(([k,v],i)=>field(k,v,e[k],i<5?'text':'area')).join('')))+
 '<div id="parameters">'+controls(e)+'<div id="extras"></div></div><div class="row">'+btn('back','Cancelar')+'<button class="btn primary">Salvar ficha</button></div></form>';
 $('#extras').innerHTML=extraFields(e,book);
 readExtra=collectionEditor(e,book,catalog,draft,tables,()=>dirty=true);
 wireParams(draft,book);
 const subtype=$('#editor').elements.subtype;
 subtype.setAttribute('list','subtypes');
 subtype.insertAdjacentHTML('afterend','<datalist id="subtypes">'+opts(catalog.filter(x=>x.categoria==='Subcategoria').map(x=>x.nome))+'</datalist>');
 $('#editor').oninput=()=>dirty=true;
 $('#editor').onsubmit=event=>{event.preventDefault();run(async()=>{
   const next=draft();
   if(!next.name)throw Error('Informe um nome para a ficha.');
   if(next.changes.dados?.value)readTerms(next.changes.dados.value);
   for(const k of ['portrait','token']){
     const file=$('#editor').elements[k].files[0];
     if(file)next[k]=await photo(file);
   }
   if(JSON.stringify(next)!==JSON.stringify(e))record.revision=await save(next,record.revision);
   record.entity=next;dirty=false;read(record);notify('Ficha salva.');
 })};
 observe();
}
function draft(){
 const form=$('#editor'),e=structuredClone(editing.entity);
 for(const [k,v] of new FormData(form))if(typeof v==='string'&&!k.startsWith('remove')&&!k.includes('.'))e[k]=v.trim();
 for(const k of ['portrait','token'])if(form.elements['remove'+k]?.checked)delete e[k];
 e.template=form.elements.template.checked;
 e.skills=skillList(book).filter(x=>form.elements['skill.'+x.key]?.checked).map(x=>x.key);
 return Object.assign(readParams(e,form.elements,book),readExtra?.());
}
function read(record){
 editing=record;
 const e=record.entity;
 root.innerHTML='<div class="spread">'+btn('back','← Biblioteca')+'<div class="row">'+btn('edit','Editar',e.id)+btn('copy','Criar cópia',e.id)+btn('export','Exportar JSON')+btn('archive',e.archive?'Restaurar':'Arquivar',e.id)+btn('delete','Excluir',e.id)+'</div></div>'+
 '<article class="sheet"><div class="hero">'+img(e.portrait)+'<div><small>'+esc(title(e))+'</small><h1>'+esc(e.name)+'</h1><p>'+esc([e.origin,e.subtype,posturas[e.stance],tableNames()[e.table],e.folder,e.tags].filter(Boolean).join(' · '))+'</p><p class="prose">'+esc(e.summary)+'</p>'+(e.token?img(e.token,'mini'):'')+'</div></div><div id="stats"></div>'+
 Object.entries(narrativa).filter(([k])=>e[k]).map(([k,v])=>'<h3>'+v+'</h3><p class="prose">'+esc(e[k])+'</p>').join('')+'</article>';
 if(e.kind!=='npc')$('#stats').innerHTML='<div class="spread"><h2>Ficha de combate</h2>'+'<div class="row">'+btn('battle','Combate de teste',e.id)+btn('deploy','Adicionar ao encontro',e.id,'primary')+'</div>'+'</div>'+sheet(e,book,actionsHtml(e,calculate(e,book).final,catalog));
 observe();
}
function battle(keep=false,action=''){
 const e=inPhase(editing.entity,session?.phase??editing.entity.savedState?.phase),calc=calculate(e,book);
 session??=structuredClone(e.savedState||fresh(e,calc.final));
 if(!keep&&!instance)prefs=panelPrefs(e.id);
 const table=tables.find(t=>t.id===(e.table||prefs.table));
 panel={e,calc,s:session,table,rules:e.table?table:null,prefs,tables,instances,instance,catalog,book};
 paintPanel(keep,action);
}
function paintPanel(keep,action){
 drawPanel(root,panel,(...args)=>run(()=>click(...args)),keep,action);
 observe();
}
function run(fn){
 if(busy){notify('Aguarde a confirmação da operação anterior.');return}
 busy=true;root.setAttribute('aria-busy','true');
 Promise.resolve().then(fn).catch(err=>notify(err.message)).finally(()=>{busy=false;root.removeAttribute('aria-busy')});
}
async function click(action,key,options={}){
 if(action==='index'||action==='reference'){
  await refs();
  if(action==='index')return catalogDialog(catalog);
  modal('Tabelas de referência · v1',field('tableIndex','Tabela',0,Object.fromEntries(book.tables.map((t,i)=>[i,'p. '+t.pagina+' · '+t.titulo])),'id="tableIndex"')+'<div id="tableRows"></div>');
  $('#miolo').oninput=$('#miolo').onclick=null;
  const display=()=>{
   const t=book.tables[Number($('#tableIndex').value)];
   $('#tableRows').innerHTML='<div tabindex="0" class="ref-table"><table><thead><tr>'+t.colunas.map(k=>'<th scope="col">'+esc(k.replace(/([A-Z])/g,' $1'))+'</th>').join('')+'</tr></thead><tbody>'+
    t.linhas.map(row=>'<tr>'+t.colunas.map(k=>'<td>'+esc(row[k])+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
  };
  $('#tableIndex').onchange=display;display();return;
 }
 if(action==='balance'){
  if($('#estimate').childElementCount){$('#estimate').hidden=!$('#estimate').hidden;return}
  await refs();
  return (await import('./simulacao.mjs')).assessment(encounterTable,instances,book);
 }
 if(action==='roster')return encounter(encounterTable||tables[0]?.id);
 if(action==='deploy')return chooseDeployment(editing,book,tables,encounter);
 if(action==='instance')return openInstance(encounterTable,key);
 if(action==='initiative')return sendInitiative(encounterTable,key);
 if(action==='dismiss'){
  if(confirm('Retirar esta instância? Se já entrou na iniciativa, retire a entrada também no Escudo.')){
   await request(instanceUrl(encounterTable,key),{revision:instances.find(x=>x.id===key).revision},'DELETE');
   await encounter(encounterTable);
  }return;
 }
 if(action==='persist'&&instance){
  if(confirm('Guardar os recursos e a fase numa nova ficha da biblioteca?')){
   await save({...editing.entity,id:id(),savedState:session,template:false,archive:false},null);
   notify('Cópia guardada na biblioteca.');
  }return;
 }
 if(action==='battle')return battle();
 if(action==='leave'){if(instance)return encounter(encounterTable);stopPanel(root);session=prefs=panel=null;return read(editing)}
 if(session||action==='roll'){
  const base=editing.entity;
  if(action==='jump'){
   const target=root.querySelector('.battle-'+key);
   target.scrollIntoView({block:'start'});
   target.focus({preventScroll:true});return;
  }
  if(action==='switchEnemy')return openInstance(encounterTable,key);
  if(action==='shareRoll')return shareRoll(panel,key);
  if(['star','source','moveTab','watchTable'].includes(action)){
   if(action==='star')prefs.toggle(key);
   if(action==='moveTab')prefs.tab=key;
   if(action==='source')prefs.source=key;
   if(action==='watchTable'){prefs.table=key;panel.table=tables.find(t=>t.id===key)}
   paintPanel(true,action);return;
  }
  const fields={...combatFields(root),...options};
  if(action==='step'){
   const amount=root.querySelector('[name=amount]');
   amount.value=Math.max(0,Number(amount.value)+Number(key));
   amount.dispatchEvent(new Event('input',{bubbles:true}));return;
  }
  const s=structuredClone(session||base.savedState||fresh(base,calculate(base,book).final));
  if(action==='adjust'){
   const n=prompt('Quantidade de ações restantes',s.left[key]);
   if(n===null)return;
   fields.amount=n;
  }
  if(action==='clearConditions')fields.conditions='';
  const previous=s.history[0];
  runCombat(action,key,s,base,book,tables.find(t=>t.id===base.table),catalog,fields);
  if(instance&&JSON.stringify(s)!==JSON.stringify(session)){
   const v=calculate(inPhase(base,s.phase),book).final;
   const updated=await request(instanceUrl(encounterTable,instance.entry.id),{revision:instance.revision,state:s,max:v.pv,ca:v.ca,estimate:v});
   instance.revision=updated.revision;
  }
  const keep=!!session;
  session=s;battle(keep,action);
  const latest=s.history[0];
  if(latest&&latest!==previous&&(latest.face||latest.poolRoll)){
   showRoll({name:latest.actor},latest);
   $('.battle-feed .roll-history-list').scrollTop=0;
  }
  return;
 }
 if(['new','edit','copy','read'].includes(action))await refs();
 if(action==='back'){if(!dirty||confirm('Descartar as alterações não salvas?'))library();return}
 if(action==='new'){edit({entity:{id:id(),version:1,name:'',kind:'threat',stance:'neutral'},revision:null});return}
 if(action==='more'){const r=await request(endpoint+'?cursor='+encodeURIComponent(cursor));items.push(...r.entries);cursor=r.cursor;library();return}
 if(action==='layout'){view=view==='cards'?'list':'cards';library();return}
 if(action==='tab'||action==='clear'){if(action==='clear')for(const k in filters)filters[k]=k==='order'?'name':'';else filters.show=key;page=0;library();return}
 if(action==='import')return $('#file').click();
 if(action==='prev'||action==='next'){page+=action==='next'?1:-1;results();return}
 if(action==='export'){
  const a=document.createElement('a'),entity=$('#editor')?draft():editing.entity;
  a.href=URL.createObjectURL(new Blob([JSON.stringify(entity,null,2)],{type:'application/json'}));
  a.download='grimorio-'+entity.id+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);return;
 }
 if(!key)return;
 const record=editing?.entity.id===key?editing:await request(url(key));
 const e=record.entity;
 if(action==='read')return read(record);
 if(action==='edit')return edit(record);
 if(action==='copy'){dirty=true;return edit({entity:{...structuredClone(e),id:id(),name:(e.name+' · cópia').slice(0,100),archive:false,template:false,favorite:false},revision:null})}
 if(action==='favorite'||action==='archive'){await save({...e,[action]:!e[action]},record.revision);library()}
 if(action==='delete'&&confirm('Excluir definitivamente “'+e.name+'”?')){
  await request(url(key),{revision:record.revision},'DELETE');items=items.filter(e=>e.id!==key);library();
 }
}
root.addEventListener('click',event=>{
 const b=event.target.closest('[data-do]');
 if(b)run(()=>click(b.dataset.do,b.dataset.id));
});
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=true}});
