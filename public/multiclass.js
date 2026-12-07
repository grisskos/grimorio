/* Multiclasse (Livro de Regras, p. 47): níveis em mais de uma especialização.
   - Pegar outra especialização pede o requisito dela (atributo 16); o Restringido não faz multiclasse nem entra como extra,
     e o Corpo Amaldiçoado Mutante também não faz (p. 41).
   - O 1º nível da nova especialização dá PV de nível seguinte, a energia dela e só a habilidade base (sem treinamentos novos).
   - Habilidades e pré-requisitos usam o nível na especialização; os efeitos das habilidades usam esse nível + metade dos outros. */
function classEntries(a){return Object.entries(Rules.classLevels(a))}
function classLabel(a,sep=' · '){const e=classEntries(a);return e.length>1?e.map(([cls,n])=>cls+' '+n).join(sep):e[0][0]}
function firstClassAttr(a){for(const [cls] of classEntries(a))if(classTechAttr[cls])return classTechAttr[cls];return null}
function primaryClassChoices(origin,a){
  if(origin==='Restringido')return ['Restringido'];
  return origin===mutantOrigin?coreOptions(a):Rules.classes;
}
const allowsMulticlass=(origin,primary)=>origin!==mutantOrigin&&origin!=='Restringido'&&primary!=='Restringido';
// Requisitos de entrada numa especialização extra.
function multiIssues(a,primary,rows){
  const errors=[],warnings=[],L=Number(a.level)||1,total=rows.reduce((s,r)=>s+(Number(r.level)||0),0),seen=new Set([primary]);
  if(!primaryClassChoices(a.origin,a).includes(primary))
    errors.push(a.origin==='Restringido'?'A origem Restringido exige a especialização Restringido.':'Escolha uma especialização disponível para esta ficha.');
  if(rows.length){
    if(primary==='Restringido')errors.push('Restringidos não fazem multiclasse (p. 47).');
    if(a.origin==='Corpo Amaldiçoado Mutante')errors.push('Corpo Amaldiçoado Mutante não faz multiclasse (p. 41).');
  }
  for(const r of rows){
    if(r.cls==='Restringido')errors.push('Ninguém pega níveis de Restringido por multiclasse (p. 47).');
    if(seen.has(r.cls))errors.push(r.cls+' aparece duas vezes.');seen.add(r.cls);
    if(!(Number(r.level)>=1))errors.push('Cada especialização extra precisa de pelo menos 1 nível.');
    const req=Rules.multiReq[r.cls];
    if(req&&!req.some(([k,v])=>(Number(a.attrs?.[k])||10)>=v))warnings.push(r.cls+' pede '+req.map(([k])=>Rules.attrs[k]).join(' ou ')+' '+req[0][1]+' (p. '+Rules.multiPage[r.cls]+').');
  }
  if(total>L-1)errors.push('As especializações extras somam '+total+' níveis; com o nível '+L+', cabem até '+(L-1)+'.');
  return {errors:[...new Set(errors)],warnings,total};
}
function multiRow(r,i,primary){
  const opts=Rules.classes.filter(c=>c!=='Restringido');
  return '<div class="multirow" data-i="'+i+'"><select name="mcls" aria-label="Especialização extra">'+opts.map(c=>'<option '+(c===r.cls?'selected':'')+(c===primary?' disabled':'')+'>'+esc(c)+'</option>').join('')+'</select>'+
    '<input name="mlevel" type="number" min="1" max="29" value="'+esc(r.level||1)+'" aria-label="Níveis nessa especialização">'+button('multidel',icon('x'),'iconbtn',String(i),'Retirar esta especialização')+'</div>';
}
function multiSplit(a,primary,rows){
  const L=Number(a.level)||1,{errors,warnings,total}=multiIssues(a,primary,rows);
  const parts=[primary+' '+Math.max(1,L-total),...rows.map(r=>r.cls+' '+(Number(r.level)||0))];
  return '<p class="multisplit">Nível '+L+' = '+esc(rows.length?parts.join(' + '):primary+' '+L)+'</p>'+
    errors.map(t=>'<p class="multierr">'+esc(t)+'</p>').join('')+warnings.map(t=>'<p class="multiwarn">'+esc(t)+'</p>').join('');
}
function multiFields(a,primary=a.className){
  const rows=Rules.normalizeMulti(a);
  return '<div class="multibox"'+(allowsMulticlass(a.origin,primary)?'':' hidden')+'><p class="multihint">Multiclasse: os níveis que não estão aqui ficam na especialização principal. O 1º nível de uma especialização nova dá só a habilidade base dela, sem treinamentos (p. 47).</p>'+
    '<div class="multirows">'+rows.map((r,i)=>multiRow(r,i,primary)).join('')+'</div><div class="entryactions multi-actions">'+
    button('multiadd',icon('plus')+'Outra especialização','btn small')+
    '<span class="multi-clear"'+(rows.length?'':' hidden')+'>'+button('multiclear','Manter só a principal','btn small quiet')+'</span></div>'+
    '<div class="multistatus" role="status">'+multiSplit(a,primary,rows)+'</div></div>';
}
function readMultiRows(f){return [...f.querySelectorAll('.multirow')].map(r=>({cls:r.querySelector('[name=mcls]').value,level:Math.max(0,Math.trunc(Number(r.querySelector('[name=mlevel]').value)||0))}))}
function chosenMultiRows(f,origin,primary){return allowsMulticlass(origin,primary)?readMultiRows(f).filter(r=>r.cls!==primary&&r.level>0):[]}
function refreshMulti(f){
  const a=f.dataset.new==='true'?{}:c()||{};
  const origin=f.elements.origin?.value||a.origin,options=primaryClassChoices(origin,a),choice=f.elements.className;
  if(f.id==='editor'&&origin==='Restringido'&&choice.value!=='Restringido')choice.dataset.beforeRestriction=choice.value;
  const preferred=f.id==='editor'&&origin!=='Restringido'&&choice.dataset.beforeRestriction||choice.value;
  if(f.id==='editor'&&origin!=='Restringido')delete choice.dataset.beforeRestriction;
  const primary=options.includes(preferred)?preferred:options[0];
  choice.innerHTML=selectOpts(options,primary);
  const allowed=allowsMulticlass(origin,primary),box=f.querySelector('.multifield')||f.querySelector('.multibox');
  if(box)box.hidden=!allowed;
  const inside=f.querySelector('.multibox');if(inside)inside.hidden=!allowed;
  const rows=chosenMultiRows(f,origin,primary),probe={...a,origin,level:Number(f.elements.level?.value)||a.level};
  const clear=f.querySelector('.multi-clear');if(clear)clear.hidden=!rows.length;
  if(f.id==='editor'){
    probe.attrs=editorAttributes(f,Object.fromEntries(new FormData(f))).attrs??a.attrs;
    const restricted=Rules.isRestricted({origin,className:primary});
    f.querySelectorAll('[data-technique-for]').forEach(el=>{el.hidden=(el.dataset.techniqueFor==='martial')!==restricted});
    const resourceLabel=f.elements['ext:pemax']?.labels?.[0]?.firstChild;
    if(resourceLabel)resourceLabel.textContent=restricted?'Estamina máxima':'Energia máxima';
  }
  f.querySelectorAll('.multirow [name=mcls] option').forEach(o=>o.disabled=o.value===primary);
  f.querySelector('.multistatus').innerHTML=multiSplit(probe,primary,rows);
}
// Aplica a especialização principal e as extras lidas de um formulário; devolve o erro, se houver.
function applyMulti(a,f){
  const primary=f.elements.className.value,rows=chosenMultiRows(f,a.origin,primary);
  const {errors}=multiIssues(a,primary,rows);if(errors.length)return errors[0];
  a.className=primary;a.multi=rows.filter(r=>r.level>0);return '';
}
function classInline(a){
  const choices=primaryClassChoices(a.origin,a),primary=choices.includes(a.className)?a.className:choices[0];
  return '<form class="form classinline" id="classinline">'+select('Especialização principal','className',choices,primary)+multiFields(a,primary)+
    '<div class="entryactions"><button class="add small">Salvar especialização</button>'+button('close','Cancelar','btn small')+'</div></form>';
}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]');if(!b)return;const act=b.dataset.act;
  if(act==='classedit'&&c()){openModal('Especializações',classInline(c()));$('#classinline select')?.focus?.()}
  if(act==='multiadd'){const f=b.form,box=f.querySelector('.multirows'),used=[f.elements.className?.value||c().className,...readMultiRows(f).map(r=>r.cls)],next=Rules.classes.find(x=>x!=='Restringido'&&!used.includes(x))||'Lutador';
    box.insertAdjacentHTML('beforeend',multiRow({cls:next,level:1},box.children.length,f.elements.className?.value));refreshMulti(f);box.lastElementChild.querySelector('select').focus()}
  if(act==='multidel'){const f=b.form;b.closest('.multirow').remove();refreshMulti(f)}
  if(act==='multiclear'){
    const f=b.form;
    f.querySelector('.multirows').replaceChildren();
    refreshMulti(f);f.querySelector('[data-act="multiadd"]')?.focus();
  }
});
document.addEventListener('change',e=>{const f=e.target.form;if(f&&(f.id==='classinline'||f.id==='editor')&&(['mcls','mlevel','className','level','origin'].includes(e.target.name)))refreshMulti(f)});
document.addEventListener('input',e=>{const f=e.target.form;if(f&&(f.id==='classinline'||f.id==='editor')&&['mlevel','level'].includes(e.target.name))refreshMulti(f)});
document.addEventListener('submit',e=>{
  const f=e.target;if(f.id!=='classinline')return;e.preventDefault();
  const a=c(),err=applyMulti(a,f);if(err){notify(err);return}
  inlineKey=null;reconcile(a);save();dialog.close();render();notifyChoices(a);
});
