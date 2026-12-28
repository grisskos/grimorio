import {esc,request,endpoint,grid,btn,field,modal,check,notify} from './ui.mjs';
import {inPhase,fresh,transition} from './combate.mjs';
import {dice} from './ficha.mjs';
import {calculate} from './motor.mjs';
export const instanceUrl=(table,id)=>endpoint+'/encontro?table='+encodeURIComponent(table)+(id?'&id='+encodeURIComponent(id):'');
const initiativeUrl=table=>'/api/master/combat?table='+encodeURIComponent(table);
export async function instanceList(table){
 const instances=[];let cursor='';
 do{
  const page=await request(instanceUrl(table)+(cursor?'&cursor='+encodeURIComponent(cursor):''));
  instances.push(...page.instances);cursor=page.cursor;
 }while(cursor);
 return instances;
}
export async function sendInitiative(table,id){
 const {combat,revision}=await request(initiativeUrl(table));
 if(combat?.phase!=='initiative')throw Error('Peça a iniciativa no Escudo antes de incluir a criatura.');
 await request(initiativeUrl(table),{action:'instance',instance:id,combat:combat.id,revision},'POST');
 notify('Iniciativa registrada no Escudo.');
}
export function chooseDeployment(record,book,tables,done){
 const e=record.entity,eligible=Object.fromEntries(tables.map(t=>[t.id,t.name]));
 if(!tables.length)throw Error('Crie uma mesa no Escudo para preparar um encontro.');
 const phases=Object.fromEntries((e.phases||[]).filter(p=>!p.disabled).map(p=>[p.id,p.name]));
 modal('Adicionar ao encontro','<form id="deploy">'+grid(
 field('table','Campanha',e.table,eligible)+field('count','Quantidade',1,'number','min="1" max="60" required')+
 field('phase','Fase inicial','',{'':'Base',...phases})+field('mode','Iniciativa','individual',{individual:'Individual',shared:'Compartilhada'})+
 field('initiative','Total fixo · vazio rola d20','','number')+check('visible','Visível na iniciativa dos jogadores',false)+
 check('map','Liberar PV e Defesa no mapa visível',false))+
 '<p>O vínculo com a imagem da cena é feito em Vida no mapa. Só instâncias visíveis e liberadas aparecem lá. Um grupo compartilha uma entrada de iniciativa com o nome da primeira instância.</p>'+
 '<div id="spawn"></div><p role="alert"></p><button class="btn primary">Criar instâncias</button></form>');
 const form=$('#deploy'),f=form.elements;
 const draw=()=>{
  $('#spawn').innerHTML=Array.from({length:Math.min(60,Math.max(1,+f.count.value))},(_,i)=>grid(
   field('name'+i,'Nome '+(i+1),e.name.slice(0,67)+(+f.count.value===1?'':' '+(i+1)),'text','maxlength="72" required')+
   field('token'+i,'Referência do token','','text','maxlength="120"')+
   ['pv','pe','soul','temp'].map(k=>field(k+i,k.toUpperCase()+' inicial','','number','placeholder="Padrão" step="any"')).join(''))).join('');
 };
 draw();f.count.onchange=draw;
 $('#miolo').oninput=$('#miolo').onclick=null;
 form.onsubmit=async event=>{
  event.preventDefault();const button=form.querySelector('button');button.disabled=true;
  const shared=f.mode.value==='shared',group=shared?crypto.randomUUID():null,table=f.table.value;
  let count=0;
  try{
   if(f.map.checked&&!f.visible.checked)throw Error('A exibição no mapa exige visibilidade na iniciativa.');
   const v=calculate(inPhase(e,f.phase.value||e.savedState?.phase),book).final,roll=()=>f.initiative.value===''?dice(20)+(v.iniciativa||0):Number(f.initiative.value);
   if(f.initiative.value===''&&!Number.isInteger(v.iniciativa))throw Error('Informe uma iniciativa inteira. A tabela não define um total inteiro para este caso.');
   const score=shared?roll():null;
   for(let i=0;i<+f.count.value;i++){
    const state=structuredClone(e.savedState||fresh(e,calculate(e,book).final));
    if(f.phase.value)transition(e,state,f.phase.value,book);
    for(const k of ['pv','pe','soul','temp'])if(f[k+i].value!=='')state[k]=Number(f[k+i].value);
    await request(instanceUrl(table,crypto.randomUUID()),{revision:null,source:e.id,sourceRevision:record.revision,
     name:f['name'+i].value.trim(),tokenName:f['token'+i].value.trim(),initiative:score??roll(),group,dex:Rules.mod(inPhase(e,state.phase).attrs?.DES),
     state,visible:f.visible.checked,map:f.map.checked,max:v.pv,ca:v.ca,estimate:v});
    count++;
   }
   $('#folha').close();await done(table);
  }catch(err){
   if(count){$('#folha').close();notify(count+' instâncias criadas. '+err.message);await done(table)}
   else form.querySelector('[role=alert]').textContent=err.message;
  }finally{button.disabled=false}
 };
}
export function roster(items){
 return items.map(i=>'<div class="spread item"><div><b>'+esc(i.name)+'</b><div>'+esc([i.visible?'Visível':'Oculto',i.map?'Owlbear':'','PV '+(i.pv??'—')+' / '+(i.max??'—'),'CA '+(i.ca??'—'),'Iniciativa '+i.initiative+(i.group?' · grupo':'')].filter(Boolean).join(' · '))+'</div></div>'+
 '<div class="row">'+btn('instance','Combate',i.id,'primary')+btn('initiative','Enviar à iniciativa',i.id)+btn('dismiss','Retirar',i.id)+'</div></div>').join('')||'<p>Abra uma criatura e escolha “Adicionar ao encontro”.</p>';
}
