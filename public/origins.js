const originTraits={
 'Inato':[['Talento Natural','Escolha um talento no nível 1 e outro uma única vez a partir do nível 4.',27],['Marca Registrada','Escolha um feitiço adicional como sua marca. Ele custa 1 PE a menos, respeitando o mínimo.',27]],
 'Herdado':[['Treinamentos de Clã','Escolha dois treinamentos ou concentre a especialidade em uma perícia da lista do clã.',28]],
 'Derivado':[['Energia Antinatural','Escolha uma aptidão de Aura para a qual cumpra os requisitos. Uma vez por dia em combate, recupere o dobro do treinamento em PE com uma ação bônus.',32],['Desenvolvimento Inesperado','A cada quatro níveis, receba um ponto de atributo e aumente em um o limite do atributo escolhido.',32]],
 'Restringido':[['Físico Abençoado','Ganhe 3 m de deslocamento, imunidade a doenças mundanas e vantagem contra venenos. No descanso curto, acrescente metade do treinamento aos dados de cura.',33],['Ápice Corporal Humano','Seu limite nos atributos físicos é 30. A cada seis níveis, aumente um deles em 2. Dobre os limites em testes de Atletismo para erguer peso ou saltar.',33],['Resiliência Imediata','Por descanso longo, use esta característica tantas vezes quanto seu treinamento. Evite um desmembramento ou reduza dano em 5 × metade do nível (mínimo 1).',33]],
 'Feto Amaldiçoado Híbrido':[['Herança Maldita','Receba metade da cura de energia reversa. Ao usar sua própria habilidade de cura reversa, gaste 2 PE por PER para receber a cura integral.',34],['Físico Amaldiçoado','Escolha uma característica de anatomia inicial e mais uma a cada cinco níveis.',34],['Vigor Maldito','Com ação bônus, recupere 5 + modificador de Constituição em PV. Nos níveis 4, 8 e 12, acrescente um uso e 5 à cura base. Recupere usos no descanso longo.',34]],
 'Sem Técnica':[['Estudos Dedicados','Receba treinamento em duas perícias à sua escolha.',37],['Empenho Implacável','Escolha talento ou aptidão nos níveis 1 e 10. Ganhe bônus em perícias e ataques ou resistências nos níveis 3, 13 e 17. Receba habilidades de especialização nos níveis 6, 15 e 19 e um talento no 19.',37],['Novo Estilo da Sombra · Domínio Simples','Receba Domínio Simples e uma técnica de estilo. Aprenda outra técnica nos níveis 8, 12, 16 e 20.',38,4]],
 'Corpo Amaldiçoado Mutante':[['Forma de Vida Sintética','Você é imune a dano venenoso e à condição Envenenado. Refeições e itens de Medicina não concedem benefícios.',39],['Mutação Abrupta','Você possui três núcleos, com um primário. Em combate, trocar o núcleo ativo exige uma ação bônus.',39]]
};
const clans={Gojo:['Potencial Lendário','Ganhe 1 PE adicional a cada nível par e um feitiço extra nos níveis 1, 5, 10, 15 e 20.',30],Inumaki:['Olhos de Cobra e Presas','Ordene que um aliado execute uma ação bônus como reação. Usos por descanso longo iguais ao treinamento.',30],Kamo:['Valor do Sangue','Ganhe um PV adicional a cada subida de nível. A partir do nível 10, some o modificador de Constituição aos PV máximos.',31],Zenin:['Foco no Poder','Escolha um feitiço focado nos níveis 1, 5, 10, 15 e 20. Aumente seu dano, cura, alcance ou CD conforme o foco.',31]};
function originClan(a){return a.origin==='Herdado'?(a.clan||(a.demo?'Zenin':'')):''}
// Origem personalizada: nome, descrição, características próprias e até duas perícias treinadas.
const CUSTOM_ORIGIN='Personalizada';
function customOrigin(a){const o=a.customOrigin||{};return {name:o.name||'',description:o.description||'',traits:Array.isArray(o.traits)?o.traits:[]}}
function originLabel(a){return a.origin===CUSTOM_ORIGIN?(customOrigin(a).name||'Origem personalizada'):a.origin}
function applyCustomOrigin(a,d){if(d.origin===CUSTOM_ORIGIN)a.customOrigin={...customOrigin(a),name:String(d.customName||'').trim().slice(0,60)}}
function traits(a){
 if(a.origin===CUSTOM_ORIGIN)return customOrigin(a).traits.filter(t=>(Number(t.level)||1)<=a.level).map(t=>({id:'origem-'+t.id,tid:t.id,name:t.name,description:t.description,level:Number(t.level)||1,category:'Origem',originCustom:true}));
 // As posições dos traços do livro são referências persistidas. Acrescente novos traços ao final da origem.
 const list=(originTraits[a.origin]||[]).map((trait,i)=>({trait,favoriteId:'origem-regra:'+a.origin+':'+(i+1)}));
 const clan=originClan(a);
 if(clans[clan])list.push({trait:clans[clan],favoriteId:'origem-cla:'+clan});
 return list.filter(({trait:[, , ,lv=1]})=>lv<=a.level).map(({trait:[name,description,page,level=1],favoriteId})=>
   ({name,description,page,level,category:'Origem',favoriteId}));
}
function originPool(origin,clan){
 if(origin===CUSTOM_ORIGIN)return Rules.skills.map(s=>s.name);
 if(origin==='Sem Técnica'||(origin==='Herdado'&&clan==='Zenin'))return Rules.skills.map(s=>s.name);
 if(origin!=='Herdado')return [];
 return clan==='Kamo'?['Atletismo','Medicina','Persuasão']:['Gojo','Inumaki'].includes(clan)?['Feitiçaria','Percepção','Intuição']:[];
}
function originRank(a,name){
 if(a.origin==='Feto Amaldiçoado Híbrido'&&a.shadowEyes&&name==='Percepção')return 1;
 const clan=originClan(a),picks=a.originSkills||(a.demo&&clan==='Zenin'?['Feitiçaria','Percepção']:[]);
 if(!originPool(a.origin,clan).includes(name)||!picks.includes(name))return 0;
 return a.origin==='Herdado'&&a.originMode==='Mestre'?2:1;
}
function skillRank(a,name){return Math.max(Number(a.trained?.[name]||0),originRank(a,name))}
function originConfig(a){
 if(a.origin===CUSTOM_ORIGIN){
  const nm=a.customName??customOrigin(a).name,picks=a.originSkills||[];
  return '<label>Nome da origem<input name="customName" maxlength="60" value="'+esc(nm)+'" placeholder="Ex.: Herdeiro do Pacto"></label>'+
   [0,1].map(i=>'<label>Perícia de origem '+(i+1)+'<select name="pick'+i+'"><option value="">Nenhuma</option>'+selectOpts(Rules.skills.map(s=>s.name),picks[i]||'')+'</select></label>').join('')+
   '<p class="sectionhint">Descrição e características da origem ficam na aba Habilidades, junto das habilidades base.</p>';
 }
 const clan=originClan(a)||'Gojo',pool=originPool(a.origin,clan),mode=a.originMode||'Treinado',picks=a.originSkills||(a.demo?['Feitiçaria','Percepção']:[]);
 let html=a.origin==='Herdado'?select('Clã','clan',Object.keys(clans),clan)+select('Treinamento do clã','originMode',['Treinado','Mestre'],mode):'';
 if(pool.length){const one=a.origin==='Herdado'&&mode==='Mestre';for(let i=0;i<(one?1:2);i++)html+=select(one?'Perícia especialista':'Perícia de origem '+(i+1),'pick'+i,pool,pool.includes(picks[i])?picks[i]:pool.find(v=>i===0||v!==(pool.includes(picks[0])?picks[0]:pool[0])))}
 if(a.origin==='Feto Amaldiçoado Híbrido')html+='<label class="carrycheck"><input type="checkbox" name="shadowEyes" '+(a.shadowEyes?'checked':'')+'> Anatomia escolhida: Olhos Sombrios</label>';
 return html;
}
function originForm(a){return select('Origem','origin',[...new Set([...Object.keys(originTraits),CUSTOM_ORIGIN,a.origin].filter(Boolean))],a.origin)}
document.addEventListener('change',e=>{
 const f=e.target.form;if(!['editor','origininline'].includes(f?.id)||!['origin','clan','originMode','pick0','pick1'].includes(e.target.name))return;
 if(['origin','clan','originMode'].includes(e.target.name)){const d=Object.fromEntries(new FormData(f));f.querySelector('#originopts').innerHTML=originConfig({...d,originSkills:[d.pick0,d.pick1]})}
 if(f.elements.pick1){const p0=f.elements.pick0?.value;f.elements.pick1.setCustomValidity(p0&&p0===f.elements.pick1.value?'Escolha duas perícias diferentes.':'')}
});
function rankButton(a,s,n){
 const active=skillRank(a,s.name)===n,word=n===1?'Treinado':'Mestre';
 return '<button type="button" class="rank rank'+n+'" data-act="rank" data-v="'+esc(s.name)+'" data-rank="'+n+'" aria-label="'+word+' em '+esc(skillLabel(a,s.name))+'" aria-pressed="'+active+'" title="'+word+(originRank(a,s.name)===n?' pela origem':'')+'">'+(n===1?'T':'M')+'</button>';
}

// Cartão da origem personalizada na aba Habilidades: descrição e características editáveis.
function customOriginCard(a){
 const o=customOrigin(a);
 return '<div class="customorigin"><div class="cohead"><span class="iconbox">'+icon('user')+'</span><div><span class="micro">Origem personalizada</span><strong>'+esc(o.name||'Sem nome')+'</strong></div></div>'+
  (o.description?'<p class="codesc">'+esc(o.description)+'</p>':'<p class="codesc empty">Descreva a origem: de onde o personagem vem, bônus em atributos e o que o torna único.</p>')+
  '<div class="coacts">'+button('coedit',icon('edit')+'Editar origem','btn small')+button('cotraitnew',icon('plus')+'Característica','add small')+'</div></div>';
}
function coForm(){
 const o=customOrigin(c());
 openModal('Origem personalizada','<form class="form" id="coform">'+field('Nome da origem','name',o.name,'text','required maxlength="60"')+'<label>Descrição<textarea name="description" maxlength="4000" placeholder="História, bônus em atributos, regras especiais…">'+esc(o.description)+'</textarea></label><button class="add">Salvar origem</button></form>');
}
function coTraitForm(id){
 const t=customOrigin(c()).traits.find(x=>x.id===id)||{level:1};
 openModal(t.id?'Editar característica':'Nova característica de origem','<form class="form" id="cotraitform" data-id="'+esc(t.id||'')+'">'+field('Nome','name',t.name||'','text','required maxlength="80"')+field('A partir do nível','level',t.level||1,'number','required min="1" max="30"')+'<label>Descrição<textarea name="description" required maxlength="4000">'+esc(t.description||'')+'</textarea></label><button class="add">Salvar característica</button></form>');
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-act]');if(!b)return;const act=b.dataset.act,v=b.dataset.v,a=c();
 if(act==='coedit')coForm();
 if(act==='cotraitnew'||act==='cotraitedit')coTraitForm(v);
 if(act==='cotraitremove'){const t=customOrigin(a).traits.find(x=>x.id===v);if(t)openModal('Remover característica','<p>Retirar '+esc(t.name)+' da origem?</p><div class="entryactions">'+button('close','Voltar')+button('cotraitconfirm','Remover','add',t.id)+'</div>')}
 if(act==='cotraitconfirm'){const o=customOrigin(a);a.customOrigin={...o,traits:o.traits.filter(x=>x.id!==v)};reconcile(a);save();dialog.close();render();notify('Característica removida')}
});
document.addEventListener('submit',e=>{
 const f=e.target;if(f.id!=='coform'&&f.id!=='cotraitform')return;e.preventDefault();
 const a=c(),o=customOrigin(a),d=Object.fromEntries(new FormData(f));if(!String(d.name||'').trim())return;
 if(f.id==='coform')a.customOrigin={...o,name:d.name.trim().slice(0,60),description:(d.description||'').trim()};
 else{const t={id:f.dataset.id||uid(),name:d.name.trim().slice(0,80),level:clamp(Number(d.level)||1,1,30),description:(d.description||'').trim()};
  const list=[...o.traits],i=list.findIndex(x=>x.id===t.id);if(i>=0)list[i]=t;else list.push(t);a.customOrigin={...o,traits:list};keepOpen='origem-'+t.id}
 reconcile(a);save();dialog.close();render();notify(f.id==='coform'?'Origem salva':'Característica salva');
});
