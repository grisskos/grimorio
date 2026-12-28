import {esc,field,check,section,grid,btn} from './ui.mjs';
import {calculate,profiles,sizes,stats} from './motor.mjs';
export function controls(e){
 const args=grid(field('mode','Criação',e.mode,{guide:'Assistida',free:'Livre'})+field('profile','Perfil',e.profile||'Intermediario',profiles)+field('size','Tamanho',e.size||'Médio',sizes)+
 field('players','Jogadores previstos',e.players,'number','min="1"')+field('extraLife','Duração estendida · p. 17',e.extraLife,{base:'PV da tabela',double:'Dobrar PV',group:'Acrescentar CON × 2 BT × jogadores'})+
 field('attackAttr','Atributo de acerto / CD',e.attackAttr||'FOR',Rules.attrs)+field('techAttr','Atributo de técnica',e.techAttr||'INT',Rules.attrs)+check('perception','Percepção dominada',e.perception)+check('reserve','Reserva opcional de origem',e.reserve)+check('noDouble','Desligar PE dobrado da restrição',e.noDouble)+check('noTraining','Desligar perícias extras da origem',e.noTraining));
 const attr=Object.keys(Rules.attrs).map(k=>field('attr.'+k,k,e.attrs?.[k]??10,'number')).join('');
 const values=Object.entries(stats).map(([k,label])=>'<div class="statline"><span>'+label+'</span><output id="ref-'+k+'"></output>'+
 (k==='dados'?'<span>—</span>':'<input aria-label="Ajuste de '+label+'" type="number" step="any" name="add.'+k+'" value="'+esc(e.changes?.[k]?.add)+'">')+
 '<input aria-label="Fixar '+label+'" name="fix.'+k+'" type="'+(k==='dados'?'text':'number')+'" step="any" value="'+esc(e.changes?.[k]?.value)+'"><output id="final-'+k+'"></output><button type="button" title="Restaurar '+label+'" aria-label="Restaurar '+label+'" data-reset="'+k+'">↺</button></div>').join('');
 return section('Criação e atributos',args+'<div class="attributes">'+attr+'</div><div id="balance"></div>',e.kind!=='npc')+
 section('Valores recomendados e ajustes','<p>Fixar substitui o total. Use ↺ para limpar os dois campos da linha.</p><div class="statline legend"><span>Parâmetro</span><span>Livro</span><span>Ajuste</span><span>Fixar</span><span>Final</span></div>'+values);
}
export function readParams(e,f,book){
 e.attrs={};e.changes={};
 for(const k of Object.keys(Rules.attrs))e.attrs[k]=Number(f['attr.'+k].value||10);
 for(const k of ['perception','reserve','noDouble','noTraining'])e[k]=f[k].checked;
 for(const k of Object.keys(stats)){
  const v=f['fix.'+k].value.trim(),add=Number(f['add.'+k]?.value||0);
  if(v!==''||add)e.changes[k]={...(add?{add}:{}),...(v!==''?{value:k==='dados'?v:Number(v)}:{})};
 }
 const {final}=calculate(e,book);
 e.ca=final.ca;e.pv=final.pv;
 return e;
}
export function wireParams(draft,book){
 let previous;
 function refresh(){
  const e=draft(),{ref,final,warnings,row,players,difficulty}=calculate(e,book);
  $('#parameters').hidden=e.kind==='npc';
  const changed=[];
  for(const [k,label] of Object.entries(stats)){
   $('#ref-'+k).textContent=ref[k]??'—';
   const d=final[k]!=null&&ref[k]!=null&&k!=='dados'?final[k]-ref[k]:0;
   $('#final-'+k).textContent=(final[k]??'—')+(d?' ('+(d>0?'+':'')+Number(d.toFixed(2))+')':'');
   $('#final-'+k).classList.toggle('altered',!!e.changes[k]);
   if(previous&&previous[k]!==ref[k])changed.push(label);
  }
  if(row){
   const units=Object.values(e.attrs).reduce((s,x)=>s+x-10,0);
   warnings.unshift('pp. '+row.pages[0]+'–'+row.pages.at(-1)+' · '+difficulty+' · '+players+' jogador(es)'+(Number(e.players)&&+e.players!==players?(+e.players<players?' · dificuldade +1 passo':' · dificuldade −1 passo'):'')+' · Atributos '+units+'/'+(final.atributos??'—')+' · Limite '+(final.limite??'—'));
   if(Object.values(e.attrs).some(x=>x<8||final.limite!=null&&x>final.limite)||final.atributos!=null&&units>final.atributos)warnings.push('Distribuição fora da referência do livro.');
  }
  const skills=e.skills.length+(e.perception?1:0);
  if(final.quantidade!=null)warnings.push('Perícias dominadas · '+skills+' / '+final.quantidade);
  $('#balance').innerHTML='<b>PV '+esc(final.pv??'—')+' · PE '+esc(final.pe??'—')+' · Defesa '+esc(final.ca??'—')+' · '+esc(final.dados??'Dano livre')+'</b>'+warnings.map(w=>'<div>'+esc(w)+'</div>').join('')+(changed.length?'<p>Referências atualizadas — '+esc(changed.join(', '))+'. Ajustes mantidos.</p>':'');
  previous=ref;
 }
 $('#editor').addEventListener('input',ev=>{
  if(!ev.target.closest('#extras')||ev.target.name.startsWith('skill.'))refresh();
 });
 $('#parameters').onclick=event=>{
  const k=event.target.dataset.reset;
  if(!k)return;
  for(const prefix of ['add.','fix.']){
   const el=$('#editor').elements[prefix+k];if(el)el.value='';
  }
  $('#editor').elements['fix.'+k].dispatchEvent(new Event('input',{bubbles:true}));
 };
 refresh();
}
