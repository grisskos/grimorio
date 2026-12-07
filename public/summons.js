/* Invocações (Livro de Regras, p. 256–273): shikigamis, corpos amaldiçoados e maldições domadas.
   Gerador: escolha grau, papel e atributos; a ficha calcula PV, Defesa, bônus, CD, perícias e custo,
   e sugere ações e características base pelas tabelas do grau. Tudo continua editável. */
const SG={
  names:['Quarto grau','Terceiro grau','Segundo grau','Primeiro grau','Grau especial'],
  cost:[2,4,6,8,12],points:[10,15,20,30,40],max:[16,20,24,26,30],defBase:[10,12,16,20,24],
  skillsExtra:[1,1,2,2,3],slots:[2,2,3,3,4],costActions:[1,1,2,2,3],
  range:['6 m','9 m','15 m','21 m','30 m'],area:['','3 m','4,5 m','6 m','7,5 m'],
  dmgAtk:['1d12','1d12 + 1d6','2d12','2d12 + 1d6','3d12'],dmgTR:['1d8','1d12','1d12 + 1d6','2d12','2d12 + 1d6'],
  dmgMulti:['','1d10','1d12','1d12 + 1d6','2d12'],dmgArea:['','1d8','1d10','1d12','1d12 + 1d8'],
  heal:['1d4','1d8','1d12','1d12 + 1d8','2d12 + 1d6'],healMulti:['','1d4','1d6','1d8','1d12 + 1d4'],
  defBonus:[1,2,3,4,5],hitBonus:[1,2,3,4,5],extraDmg:['1d6','1d10','2d6','2d8','2d12'],rdAux:[2,4,6,8,10],
  pvChar:[5,10,15,20,30],testChar:[2,4,6,8,10],rdChar:[2,4,6,8,12],
  size:['Médio a Grande','Médio a Grande','Pequeno a Enorme','Pequeno a Enorme','Minúsculo a Colossal']
};
const summonKinds=['Shikigami','Corpo Amaldiçoado','Maldição Domada'];
const summonRoles={
  'Atacante':{attrs:['FOR','CON','DES'],atk:'cac',tr:'Fortitude',skills:['Atletismo','Intimidação','Percepção','Acrobacia'],picks:['golpe','robusto','couraca']},
  'Atirador':{attrs:['DES','SAB','CON'],atk:'dist',tr:'Reflexos',skills:['Percepção','Furtividade','Acrobacia','Sobrevivência'],picks:['disparo','mirar','sentidos']},
  'Guardião':{attrs:['CON','FOR','SAB'],atk:'cac',tr:'Fortitude',skills:['Atletismo','Intuição','Percepção','Intimidação'],picks:['golpe','proteger','couraca']},
  'Suporte':{attrs:['SAB','CON','DES'],atk:'dist',tr:'Vontade',skills:['Medicina','Intuição','Percepção','Ocultismo'],picks:['cura','reforco','proteger']},
  'Batedor':{attrs:['DES','SAB','CON'],atk:'cac',tr:'Reflexos',skills:['Furtividade','Percepção','Sobrevivência','Acrobacia'],picks:['golpe','sentidos','mirar']}
};
const itemTypes=[['complexa','Ação complexa'],['simples','Ação simples'],['caract','Característica']];
const summonDamageTypes=Equip.allDamageTypes.filter(type=>type!=='Energia Reversa');
const summonSaves=saveList.filter(({name})=>name!=='Integridade');
let summonEditing=null,summonDraft=null;
const steps=(L,list)=>list.filter(n=>L>=n).length;
const hasAb=(a,id)=>(a.abilities||[]).includes(id);
function summonList(a){return Array.isArray(a.summons)?a.summons:[]}
// Na multiclasse, o grau e os ganhos do Controlador seguem o nível efetivo dele (p. 47).
const ctrlLevel=a=>Rules.classLevel(a,'Controlador'),ctrlEff=a=>Rules.effLevel(a,'Controlador');
function summonMaxGrade(a){if(!ctrlLevel(a))return 4;const L=ctrlEff(a);return L>=17?4:L>=13?3:L>=9?2:L>=5?1:0}
function summonLimits(a){
  const L=ctrlEff(a),ctrl=ctrlLevel(a)>0,apogee=ctrlLevel(a)>=6?choiceList(a,'controlador-apogeu'):[];
  const dispersed=apogee.includes('Controle Disperso')?1+(L>=12?1:0):0;
  return {known:ctrl?2+steps(L,[3,6,9,10,12,15,18]):null,field:1+Number(ctrl)+dispersed,
    commands:1+steps(L,[6,12,18]),concentrated:apogee.includes('Controle Concentrado'),apex:ctrlLevel(a)>=20};
}
const summonGrade=s=>clamp(Math.trunc(Number(s.grade)||0),0,4);
const smod=(s,k)=>Math.floor(((Number(s.attrs?.[k])||8)-10)/2);
const summonTraits=(s,effect)=>(s.items||[]).filter(i=>i.type==='caract'&&i.roll===effect);
const largestTrait=items=>items.reduce((max,i)=>Math.max(max,Number(i.value)||0),0);
function summonStats(a,s){
  const g=summonGrade(s),L=Number(a.level)||1,bt=Rules.training(L),ctrl=ctrlLevel(a)>0,Lc=ctrlEff(a),con=Number(s.attrs?.CON)||8,items=s.items||[];
  const base=[10+Math.floor(con/2)+L,25+Math.floor(con/2)+L,40+con+L,60+con+Math.floor(1.5*L),80+con+2*L][g];
  const charPV=largestTrait(summonTraits(s,'pv'));
  const pv=base+(ctrl&&hasAb(a,'controlador-invocacoes-resistentes')?5*bt:0)+charPV;
  const aprimorado=ctrlLevel(a)>=4?2+g:0;
  const def=SG.defBase[g]+smod(s,'DES')+bt+largestTrait(summonTraits(s,'def'));
  const speed=9+(ctrl&&hasAb(a,'controlador-invocacoes-moveis')?1.5*(1+steps(Lc,[6,12,18])):0)+largestTrait(summonTraits(s,'move'));
  const skillsMax=Math.max(0,1+Math.floor(Math.max(smod(s,'INT'),smod(s,'SAB'))/2))+SG.skillsExtra[g]+(ctrl&&hasAb(a,'controlador-invocacoes-treinadas')?Math.floor(bt/2):0);
  const lim=summonLimits(a),slots=SG.slots[g]+(lim.apex?2:0),extraMax=g+1+(ctrl&&hasAb(a,'controlador-visionario')?Math.floor(bt/2):0);
  const costs=items.map(i=>i.type==='complexa'?2:1).sort((x,y)=>y-x),extraCost=costs.slice(slots).reduce((t,v)=>t+v,0);
  const rd=new Map();
  for(const item of summonTraits(s,'rd')){
    const type=item.damageType||'';
    rd.set(type,Math.max(rd.get(type)||0,Number(item.value)||0));
  }
  const used=Object.keys(Rules.attrs).reduce((t,k)=>t+((Number(s.attrs?.[k])||8)-8),0);
  const cost=SG.cost[g]+extraCost-(lim.apex&&lim.concentrated?2:0);
  return {g,pv,def,speed,rd,aprimorado,bt,skillsMax,slots,extraMax,extraCost,cost,points:SG.points[g],used,max:SG.max[g],dc:10+Math.max(1,Math.floor(L/2))};
}
// Bônus de teste da invocação: atributo + treinamento do usuário (se treinada) + metade do nível do controlador (p. 262).
function summonBonus(a,s,attr,trained,skill){
  const st=summonStats(a,s),trait=skill?largestTrait(summonTraits(s,'teste').filter(i=>fold(i.target)===fold(skill))):0;
  return smod(s,attr)+(trained?st.bt:0)+Math.floor((ctrlLevel(a)?ctrlEff(a):Number(a.level)||1)/2)+st.aprimorado+trait;
}
function dmgBonus(s,attr){return smod(s,attr)*(summonGrade(s)===4?2:1)}
// Distribuição automática dos pontos pelo papel: 50%, 30% e 20% nos três atributos principais, sem passar do máximo.
function autoAttrs(grade,role,reduce=false){
  const g=clamp(Number(grade)||0,0,4),r=summonRoles[role]||summonRoles['Atacante'],attrs=Object.fromEntries(Object.keys(Rules.attrs).map(k=>[k,8]));
  let pts=SG.points[g];
  if(reduce)for(const k of Object.keys(attrs))if(!r.attrs.includes(k)&&k!=='SAB'&&k!=='INT'){attrs[k]=6;pts+=2}
  const room=k=>SG.max[g]-attrs[k],shares=[.5,.3,.2];
  r.attrs.forEach((k,i)=>{const n=Math.min(room(k),Math.round(SG.points[g]*shares[i]));attrs[k]+=n;pts-=n});
  for(const k of [...r.attrs,...Object.keys(attrs)]){if(pts<=0)break;const n=Math.min(room(k),pts);attrs[k]+=n;pts-=n}
  return attrs;
}
function bestPhys(s){return smod(s,'FOR')>=smod(s,'DES')?'FOR':'DES'}
function suggestionList(s){
  const g=summonGrade(s),phys=bestPhys(s),reach=SG.range[g];
  const list=[
    ['golpe','Golpe corpo a corpo',{type:'complexa',name:'Golpe',roll:'ataque',range:'cac',reach:'Corpo a corpo',target:'Um alvo',attr:phys,expr:Equip.shiftDamage(SG.dmgAtk[g],3),desc:'Usa o dano de alvo único, aumentado em três níveis pelo alcance corpo a corpo.'}],
    ['disparo','Disparo a distância',{type:'complexa',name:'Disparo',roll:'ataque',range:'dist',reach,target:'Um alvo',attr:'DES',expr:SG.dmgAtk[g]}],
    ['onda','Onda contra Fortitude',{type:'complexa',name:'Onda',roll:'tr',tr:'Fortitude',reach,target:'Um alvo',attr:phys,expr:SG.dmgTR[g],desc:'Sucesso no teste de resistência reduz o dano à metade.'}]
  ];
  if(g>=1)list.push(
    ['rajada','Rajada em área',{type:'complexa',name:'Rajada',roll:'tr',tr:'Reflexos',reach,area:SG.area[g],target:'Criaturas na área',attr:phys,expr:SG.dmgArea[g],desc:'Escolha a forma da área ao criar a ação. Em linha, dobre a área. Sucesso em Reflexos reduz o dano à metade.'}],
    ['varredura','Ataque contra vários alvos',{type:'complexa',name:'Varredura',roll:'ataque',range:'dist',reach,target:'Alvos escolhidos',attr:phys,expr:SG.dmgMulti[g],desc:'Faça uma jogada de ataque para cada alvo.'}],
    ['curamulti','Cura de vários alvos',{type:'complexa',name:'Cura em grupo',roll:'cura',reach,target:'Aliados escolhidos',attr:'SAB',expr:SG.healMulti[g],healing:'temp'}]);
  list.push(
    ['cura','Cura de um alvo',{type:'complexa',name:'Cura',roll:'cura',reach,target:'Um aliado',attr:'SAB',expr:SG.heal[g],healing:'temp'}],
    ['cura-reversa','Cura com Energia Reversa',{type:'complexa',name:'Cura reversa',roll:'cura',reach,target:'Um aliado',attr:'SAB',expr:SG.heal[g],healing:'recover'}],
    ['robusto','PV máximos',{type:'caract',name:'Robusto',roll:'pv',value:SG.pvChar[g]}],
    ['couraca','RD por tipo de dano',{type:'caract',name:'Couraça',roll:'rd',value:SG.rdChar[g],desc:'Escolha o tipo de dano protegido.'}],
    ['sentidos','Sentidos aguçados',{type:'caract',name:'Sentidos aguçados',roll:'teste',value:SG.testChar[g],target:'Percepção'}],
    ['porte','Tamanho fora do padrão',{type:'caract',name:'Porte',roll:'size',desc:'Escolha o tamanho dentro do intervalo '+SG.size[g]+'.'}]);
  const support=(key,name,type,duration,desc)=>[key+(type==='complexa'?'-complexa':''),name,{type,name,roll:'none',reach:'Corpo a corpo',target:'Um aliado',duration,desc}];
  for(const type of ['simples','complexa']){
    const complex=type==='complexa',scale=value=>complex?Math.floor(value*1.5):value;
    const extra=complex?Equip.shiftDamage(SG.extraDmg[g],3):SG.extraDmg[g];
    list.push(
      support('proteger','Proteger',type,'1 rodada','Concede +'+scale(SG.defBonus[g])+' de Defesa. Auxílios repetidos na rodada perdem 1 ponto por uso, até 0.'),
      support('mirar','Mirar',type,'Próximo ataque','Concede +'+scale(SG.hitBonus[g])+' no acerto. Auxílios repetidos na rodada perdem 1 ponto por uso, até 0.'),
      support('reforco','Reforço',type,'Próximo ataque','Concede '+extra+' de dano adicional. Auxílios repetidos na rodada perdem dois níveis de dano por uso, até 1d4.'),
      support('amparo','Amparo',type,'1 rodada','Concede '+scale(SG.rdAux[g])+' de RD contra um tipo de dano. Subtraia 2 por tipo adicional e 1 por auxílio repetido na rodada, até 0.'));
  }
  return list;
}
function evolveSummon(s,grade){
  const next={...s,grade},previous=new Map(suggestionList(s).map(([key,,item])=>[key,item])),
    updated=new Map(suggestionList(next).map(([key,,item])=>[key,item]));
  next.items=(s.items||[]).map(item=>{
    const old=previous.get(item.template),current=updated.get(item.template);
    if(!old||!current)return item;
    const changed={...item};
    for(const key of ['value','expr','reach','area','desc'])if(String(item[key]??'')===String(old[key]??''))changed[key]=current[key];
    return changed;
  });
  return next;
}
function summonDraftFrom(a,s){
  if(s)return {...structuredClone(s),attrs:{...s.attrs},items:structuredClone(s.items||[])};
  const g=ctrlLevel(a)?summonMaxGrade(a):0,role='Atacante',d={name:'',kind:'Shikigami',grade:g,role,attrs:autoAttrs(g,role),attackType:'cac',save:'Fortitude',skills:[],items:[],notes:''};
  applyRole(a,d);return d;
}
function applyRole(a,d){
  const r=summonRoles[d.role]||summonRoles['Atacante'];d.attackType=r.atk;d.save=r.tr;
  const st=summonStats(a,d);d.skills=r.skills.slice(0,st.skillsMax);
  const suggestions=Object.fromEntries(suggestionList(d).map(([key,,row])=>[key,row]));
  d.items=r.picks.slice(0,st.slots).map(template=>({...suggestions[template],template,id:uid()}));
}
function itemRow(it,i,g){
  const characteristic=it.type==='caract',complex=it.type==='complexa',roll=it.roll||'none';
  const actions=[['ataque','Jogada de ataque'],['tr','Teste de resistência'],['cura','Cura']];
  const traits=[['pv','PV máximos'],['def','Defesa'],['move','Deslocamento de caminhada'],['rd','Redução de dano'],['teste','Bônus em teste'],['size','Tamanho']];
  const options=[['none',characteristic?'Descritivo':'Sem rolagem'],...(characteristic?traits:complex?actions:actions.filter(([key])=>key===roll))];
  const sel=(label,key,list,value)=>'<label>'+label+'<select name="it_'+key+'">'+attackOptions(list,value)+'</select></label>';
  const input=(label,key,opts='maxlength="60"',type='text')=>field(label,'it_'+key,it[key]??'',type,opts);
  const damageType=sel('Tipo de dano','damageType',[['','A definir'],...summonDamageTypes.map(type=>[type,type])],it.damageType||'');
  const attrs=Object.entries(Rules.attrs);
  let mechanics='';
  if(characteristic){
    if(roll==='size')mechanics=input('Tamanho','target');
    else if(roll!=='none')mechanics=input(roll==='move'?'Bônus em metros':'Bônus','value','min="0" max="999" step="'+(roll==='move'?'0.5':'1')+'"','number')+
      (roll==='teste'?input('Teste e gatilho, se houver','target','maxlength="120" placeholder="Ex.: Percepção"'):'')+(roll==='rd'?damageType:'');
  }else{
    mechanics=input('Alcance','reach','maxlength="60" placeholder="Ex.: 9 m"')+input('Alvo','target','maxlength="120" placeholder="Ex.: Um aliado"')+
      input('Área','area','maxlength="60" placeholder="Ex.: Cone de 3 m"')+input('Duração','duration','maxlength="60" placeholder="Ex.: 1 rodada"');
    if(roll==='ataque')mechanics+=sel('Tipo de ataque','range',[['cac','Corpo a corpo'],['dist','A distância']],it.range||'cac');
    if(roll==='tr')mechanics+=sel('Teste do alvo','tr',summonSaves.map(s=>[s.name,s.name]),it.tr||'Fortitude');
    if(actions.some(([key])=>key===roll))mechanics+=sel('Atributo-chave','attr',roll==='cura'?attrs.filter(([key])=>['SAB','PRE'].includes(key)||key===it.attr):attrs,it.attr||(roll==='cura'?'SAB':'FOR'))+
      input('Dados','expr','maxlength="40" placeholder="Ex.: 2d12"')+(roll==='cura'?sel('Tipo de cura','healing',[['','Conforme a descrição'],['temp','PV temporários'],['recover','Recuperar PV com Energia Reversa']],it.healing||''):damageType);
    if(complex)mechanics+=input(it.healing==='recover'?'PE por uso (mínimo 2 para cura)':'PE por uso','peCost','min="0" max="'+(2*(g+1))+'" step="1" placeholder="0"','number');
  }
  return '<div class="sitem" data-i="'+i+'"><div class="sitemrow">'+input('Nome','name','maxlength="60" placeholder="Nome"')+sel('Categoria','type',itemTypes,it.type)+sel('Efeito','roll',options,roll)+
    button('sitemdel',icon('x'),'iconbtn',String(i),'Remover '+(it.name||'item'))+'</div>'+
    (mechanics?'<div class="sitem-fields">'+mechanics+'</div>':'')+'<label>Descrição<textarea name="it_desc" rows="2" maxlength="1200">'+esc(it.desc||'')+'</textarea></label></div>';
}
function summonPreview(a,d){
  const st=summonStats(a,d),over=st.used>st.points,maxed=Object.keys(Rules.attrs).filter(k=>(Number(d.attrs[k])||8)>st.max),low=Object.keys(Rules.attrs).filter(k=>(Number(d.attrs[k])||8)<6);
  const extra=Math.max(0,(d.items||[]).length-st.slots),warn=[];
  if(over)warn.push('Pontos acima do disponível ('+st.used+' de '+st.points+'); reduzir um atributo abaixo de 8 dá pontos extras.');
  if(maxed.length)warn.push('Máximo do grau: '+st.max+' ('+maxed.join(', ')+').');
  if(low.length)warn.push('Mínimo de 6 por atributo.');
  if(extra>st.extraMax)warn.push('Ações e características acima do permitido: até '+(st.slots+st.extraMax)+' neste grau.');
  if((d.skills||[]).length>st.skillsMax)warn.push('Perícias acima do limite ('+st.skillsMax+').');
  if((d.items||[]).filter(item=>summonActionCost(item)>0).length>SG.costActions[st.g])warn.push('Limite de ações com custo: '+SG.costActions[st.g]+'.');
  return '<div class="sprev"><div class="sprevgrid">'+[['PV',st.pv],['Defesa',st.def],['Deslocamento',String(st.speed).replace('.',',')+' m'],['Custo',st.cost+' PE'],['Bônus treinado',sign(summonBonus(a,d,bestPhys(d),true))],['CD (atributo)',st.dc+' + mod.']].map(([k,v])=>'<div><small>'+k+'</small><b>'+esc(String(v))+'</b></div>').join('')+'</div>'+
    '<p class="sectionhint">Pontos: '+st.used+' de '+st.points+' · máximo '+st.max+' por atributo · ações e características: '+(d.items||[]).length+' de '+st.slots+(st.extraCost?' (extras somam '+st.extraCost+' PE ao custo)':'')+' · perícias: '+(d.skills||[]).length+' de '+st.skillsMax+'.</p>'+
    (warn.length?'<p class="mwarn">'+warn.map(esc).join(' ')+'</p>':'')+'</div>';
}
function summonForm(a){
  const d=summonDraft,st=summonStats(a,d),gmax=summonMaxGrade(a),attrs=Object.keys(Rules.attrs);
  const suggestions=suggestionList(d),groups=[['simples','Ações simples','Comando com ação bônus. Auxílios, sem dano direto ou cura.'],
    ['complexa','Ações complexas','Comando com ação comum. Ataques, curas e ações com custo.'],['caract','Características','Efeitos passivos. Bônus de mesmo efeito só contam uma vez.']];
  const gradeField=summonEditing.id==='new'?'<label>Grau<select name="grade">'+SG.names.map((n,i)=>'<option value="'+i+'" '+(i===st.g?'selected':'')+(i>gmax?' disabled':'')+'>'+n+(i>gmax?' (nível '+[1,5,9,13,17][i]+')':'')+'</option>').join('')+'</select></label>':
    '<label>Grau<input value="'+SG.names[st.g]+'" readonly></label>';
  return '<form class="panel pad form summonform" id="summonform" autocomplete="off"><div class="skilltools"><h3>'+(summonEditing.id==='new'?'Gerar invocação':'Editar invocação')+'</h3>'+button('summoncancel','Cancelar','btn small')+'</div>'+
    '<div class="fgrid sgrid4">'+field('Nome','name',d.name,'text','required maxlength="60" placeholder="Ex.: Cão Divino"')+'<label>Tipo<select name="kind">'+selectOpts(summonKinds,d.kind)+'</select></label>'+
    gradeField+'<label>Papel<select name="role">'+selectOpts(Object.keys(summonRoles),d.role)+'</select></label></div>'+
    field('Intermediário', 'medium',d.medium??'','text','maxlength="100" placeholder="Talismã, dispositivo ou gesto da técnica"')+
    '<fieldset><legend>Atributos <small>começam em 8 · '+st.points+' pontos · máximo '+st.max+'</small></legend><div class="attrsedit">'+attrs.map(k=>field(k,'attr_'+k,d.attrs[k]??8,'number','min="6" max="'+st.max+'" required')).join('')+'</div>'+
    '<div class="entryactions">'+button('sautoattrs',icon('sparkles')+'Distribuir pelo papel','btn small')+button('sautoreduce','Distribuir reduzindo os que não usa','btn small quiet')+'</div></fieldset>'+
    '<fieldset><legend>Treinamentos</legend><div class="fgrid"><label>Jogada de ataque treinada<select name="attackType"><option value="cac" '+(d.attackType==='cac'?'selected':'')+'>Corpo a corpo</option><option value="dist" '+(d.attackType==='dist'?'selected':'')+'>A distância</option></select></label>'+
    '<label>Teste de resistência treinado<select name="save">'+saveList.filter(s=>s.name!=='Integridade').map(s=>'<option '+(d.save===s.name?'selected':'')+'>'+s.name+'</option>').join('')+'</select></label></div>'+
    '<p class="sectionhint">Perícias treinadas ('+(d.skills||[]).length+' de '+st.skillsMax+'; Ofício não vale):</p><div class="sskills">'+Rules.skills.filter(s=>!s.name.startsWith('Ofício')).map(s=>'<label class="carrycheck"><input type="checkbox" name="skill" value="'+esc(s.name)+'" '+((d.skills||[]).includes(s.name)?'checked':'')+'> '+esc(s.name)+'</label>').join('')+'</div></fieldset>'+
    groups.map(([type,title,help])=>{
      const rows=d.items.map((item,i)=>(item.type||'complexa')===type?itemRow(item,i,st.g):'').join('');
      const templates=suggestions.filter(([,,item])=>item.type===type);
      return '<fieldset><legend>'+title+'</legend><p class="sectionhint">'+help+'</p>'+rows+'<div class="ssug"><label>Modelo<select data-template="'+type+'">'+
        attackOptions([['blank','Em branco'],...templates.map(([key,label])=>[key,label])],'blank')+'</select></label>'+button('sitemadd',icon('plus')+'Adicionar','btn small',type)+'</div></fieldset>';
    }).join('')+
    '<label>Anotações<textarea name="notes" rows="2" maxlength="2000" placeholder="Aparência, ordens e detalhes da invocação">'+esc(d.notes||'')+'</textarea></label>'+
    '<div id="sprev">'+summonPreview(a,d)+'</div><p class="attackerror" role="alert"></p><button class="add">'+(summonEditing.id==='new'?'Criar invocação':'Salvar invocação')+'</button></form>';
}
function readSummonForm(f){
  const d=summonDraft,el=f.elements;
  d.name=el.name.value;d.kind=el.kind.value;if(el.grade)d.grade=Number(el.grade.value);
  d.role=el.role.value;d.attackType=el.attackType.value;d.save=el.save.value;d.notes=el.notes.value;d.medium=el.medium.value;
  for(const k of Object.keys(Rules.attrs))d.attrs[k]=Number(el['attr_'+k].value)||8;
  d.skills=[...f.querySelectorAll('[name=skill]:checked')].map(x=>x.value);
  for(const box of f.querySelectorAll('.sitem')){const i=Number(box.dataset.i),it=d.items[i];if(!it)continue;
    for(const k of ['type','name','roll','range','tr','attr','expr','value','target','desc','reach','area','duration','damageType','healing','peCost']){
      const x=box.querySelector('[name=it_'+k+']');if(x)it[k]=['value','peCost'].includes(k)?Number(x.value)||0:x.value;
    }
  }
  return d;
}
// Redesenha o gerador a partir do rascunho (quem chama já leu o formulário antes de mexer no rascunho).
function refreshSummonForm(full){
  const f=$('#summonform');if(!f)return;
  if(full){
    const focused=f.contains(document.activeElement)?document.activeElement:null,box=focused?.closest('.sitem');
    const scope=box?' .sitem[data-i="'+box.dataset.i+'"]':'';
    f.outerHTML=summonForm(c());
    if(focused?.name)$('#summonform'+scope+' [name="'+CSS.escape(focused.name)+'"]')?.focus({preventScroll:true});
    return;
  }
  $('#sprev').innerHTML=summonPreview(c(),summonDraft);
}
function summonActionCost(item){
  if(item.type!=='complexa')return 0;
  return Math.max(Number(item.peCost)||0,item.roll==='cura'&&item.healing==='recover'?2:0);
}
function summonRound(){
  const view=playerEncounter,combat=view?.combat;
  return playerEncounterMatches(view)&&combat?.phase==='active'&&!encounterSeconds(view)?combat.id+':'+combat.round:'';
}
function summonEnergy(a,cost){
  if(!cost)return;
  if(resourceClass(a)==='Restringido')throw Error('Esta ficha não possui energia amaldiçoada.');
  const balance=resCurrent(a,'pe')+tempOf(a,'pe');
  if(balance<cost)throw Error('São necessários '+cost+' PE. Saldo disponível: '+balance+' PE.');
}
function deploySummon(a,s){
  if(s.presence==='field')return false;
  if(s.presence==='lost')throw Error('Esta invocação foi perdida.');
  if(summonList(a).filter(item=>item.presence==='field').length>=summonLimits(a).field)throw Error('Limite de invocações em campo atingido.');
  const st=summonStats(a,s),cost=s.presence==='dismissed'?0:st.cost;
  summonEnergy(a,cost);
  if(cost)trackResources(a,'Invocar · '+s.name,()=>applyRes(a,'pe','sub',cost));
  if(s.presence==='down'||s.presence!=='dismissed'&&Number(s.damage)>=st.pv){
    s.damage=st.pv-Math.max(1,Math.floor(st.pv/2));
    s.depleted=true;
  }
  s.presence='field';s.calledRound=summonRound()||null;
  return true;
}
function dismissSummon(s){
  if(s.presence!=='field')return false;
  const round=summonRound();
  if(round&&s.calledRound===round)throw Error('A invocação só pode ser dissipada voluntariamente a partir da próxima rodada.');
  s.presence='dismissed';return true;
}
function summonLife(a,s,changes){
  if(s.presence==='lost')return;
  const max=summonStats(a,s).pv;
  const damage=Math.max(0,Number(s.damage)||0),next=changes.op==='set'?max-changes.amount:damage+(changes.op==='sub'?changes.amount:-changes.amount);
  s.damage=clamp(next,0,max);
  if(next>=max&&s.presence!=='down'){
    s.presence=next>max*2?'lost':'down';
    s.depleted=s.presence==='down';
  }
}
function restSummons(a){
  for(const core of [a,...Object.values(a.cores||{})]){
    for(const s of summonList(core)){
      if(!s.depleted||s.presence==='lost')continue;
      s.damage=0;s.depleted=false;
      if(s.presence==='down')s.presence='reserve';
    }
  }
}
function summonActionLine(a,s,it,st){
  const characteristic=it.type==='caract',attack=it.roll==='ataque',save=it.roll==='tr',heal=it.roll==='cura';
  const attr=it.attr||(heal?'SAB':'FOR'),cost=summonActionCost(it),data=s.id+'|';
  const summary=[],actions=[];
  if(characteristic){
    const value=Number(it.value)||0;
    const effect={pv:sign(value)+' PV máximos',def:sign(value)+' Defesa',move:sign(value)+' m de caminhada',
      rd:'RD '+value+(it.damageType?' · '+it.damageType:' · tipo a definir'),teste:sign(value)+' em '+(it.target||'teste'),size:it.target||'Tamanho a definir'}[it.roll];
    if(effect)summary.push(effect);
  }else{
    const roll=(act,label,tone='btn small')=>button('sroll',esc(label),tone,data+act+':'+it.id);
    if(attack){
      summary.push('Acerto '+sign(summonBonus(a,s,attr,it.range===s.attackType)));
      actions.push(roll('atk',cost?'Acerto · '+cost+' PE':'Acerto'));
    }
    if(save)summary.push((it.tr||'TR')+' · CD '+(st.dc+smod(s,attr)));
    if(attack||save||heal){
      const bonus=dmgBonus(s,attr);
      const label=heal?(it.healing==='temp'?'PV temporários':'Cura'):'Dano';
      if(it.expr)summary.push(label+' '+it.expr+(bonus?' '+sign(bonus):''));
      const pays=heal||save;
      if(it.expr)actions.push(roll(heal?'cura':'dmg',label+(pays&&cost?' · '+cost+' PE':''),'add small'));
    }
    if(cost&&!attack&&!heal&&(!save||!it.expr))actions.push(roll('use','Usar · '+cost+' PE','add small'));
  }
  const meta=characteristic?[]:[it.target,it.reach,it.area&&'Área '+it.area,it.duration,it.damageType].filter(Boolean);
  return '<li class="sitemview"><h5>'+esc(it.name||'Sem nome')+'</h5>'+(summary.length?'<p class="sitem-value">'+esc(summary.join(' · '))+'</p>':'')+
    (meta.length?'<p class="sitem-meta">'+esc(meta.join(' · '))+'</p>':'')+(it.desc?'<p class="sitem-description">'+esc(it.desc)+'</p>':'')+
    (actions.length&&s.presence!=='lost'?'<div class="srollrow">'+actions.join('')+'</div>':'')+'</li>';
}
function summonCard(a,s){
  const st=summonStats(a,s),cur=clamp(st.pv-(Number(s.damage)||0),0,st.pv),pct=cur/st.pv*100;
  const status={field:'Em campo',dismissed:'Dissipada voluntariamente',down:s.kind==='Corpo Amaldiçoado'?'Desativada':'Dissipada por dano',lost:s.kind==='Corpo Amaldiçoado'?'Destruída':'Exorcizada'}[s.presence];
  const control=s.presence==='lost'?'':s.presence==='field'?button('summondismiss','Dissipar','btn small',s.id):
    button('summoncall',icon('ghost')+(s.presence==='dismissed'?'Reinvocar · sem custo':'Invocar · '+st.cost+' PE'),'add',s.id);
  const rb=(key,label,n,trained=false)=>{
    const values='<small>'+esc(label)+'</small><b>'+sign(n)+'</b>';
    return s.presence==='lost'?'<span class="schip">'+values+'</span>':button('sroll',values,'schip'+(trained?' is-trained':''),s.id+'|'+key,'Rolar '+label+' '+sign(n)+(trained?' (treinado)':''));
  };
  const skills=(s.skills||[]).map(n=>rb('pericia:'+n,n,summonBonus(a,s,Rules.skills.find(x=>x.name===n)?.attr||'SAB',true,n))).join('');
  const saves=[...summonSaves].sort((x,y)=>Number(y.name===s.save)-Number(x.name===s.save)).map(({name,attr})=>rb('tr:'+name,name,summonBonus(a,s,attr,name===s.save),name===s.save)).join('');
  const rd=[...st.rd].filter(([,n])=>n>0).map(([type,n])=>n+' '+(type||'tipo a definir')).join(' · ');
  const groups=[['simples','Ações simples','Ação bônus'],['complexa','Ações complexas','Ação comum'],['caract','Características','Passivas']];
  const blocks=groups.map(([type,name,hint])=>{
    const items=(s.items||[]).filter(item=>(item.type||'complexa')===type);
    return items.length?'<section class="summon-group"><div class="summon-group-head"><h4>'+name+'</h4><small>'+hint+'</small></div><ul class="sitems">'+items.map(item=>summonActionLine(a,s,item,st)).join('')+'</ul></section>':'';
  }).join('');
  const life=s.presence==='lost'?'':button('spvedit',cur+' <small>/ '+st.pv+'</small>','number summon-life',s.id,'Ajustar PV de '+s.name)+
    '<div class="rc">'+button('spv','−5','',s.id+'|-5','Tirar 5 PV')+button('spv','−1','',s.id+'|-1','Tirar 1 PV')+button('spv','+1','',s.id+'|1','Recuperar 1 PV')+button('spv','+5','',s.id+'|5','Recuperar 5 PV')+'</div>';
  return '<article class="panel summon'+(s.presence==='field'?' is-field':'')+'" data-summon="'+esc(s.id)+'"><div class="shead"><div><span class="micro">'+esc([s.kind,SG.names[st.g],s.role].filter(Boolean).join(' · '))+'</span><h3>'+esc(s.name)+'</h3></div>'+control+'</div>'+
    (status?'<p class="summon-status" role="status">'+status+(s.presence==='down'?' · Pode voltar no seu próximo turno com metade dos PV.':'')+'</p>':'')+
    '<div class="resource health"><div class="rtop"><b class="rname">Pontos de vida</b>'+life+'</div><div class="track"><i class="fill" style="width:'+pct+'%"></i></div></div>'+
    '<div class="sstats"><span>Defesa <b>'+st.def+'</b></span><span>Deslocamento <b>'+fmt(st.speed)+' m</b></span>'+(rd?'<span>RD <b>'+esc(rd)+'</b></span>':'')+'<span>Ataque treinado <b>'+(s.attackType==='dist'?'A distância':'Corpo a corpo')+'</b></span></div>'+
    blocks+'<details class="summon-tests"><summary>Atributos e testes</summary><div class="sattrs">'+Object.keys(Rules.attrs).map(k=>'<div><small>'+k+'</small><b>'+esc(s.attrs?.[k]??8)+'</b><span>'+sign(smod(s,k))+'</span></div>').join('')+'</div>'+
    '<h4>Testes de resistência</h4><div class="schips">'+saves+'</div>'+(skills?'<h4>Perícias treinadas</h4><div class="schips skills">'+skills+'</div>':'')+'</details>'+
    (s.medium?'<p class="snotes"><b>Intermediário</b> · '+esc(s.medium)+'</p>':'')+(s.notes?'<p class="snotes">'+esc(s.notes)+'</p>':'')+
    '<div class="entryactions">'+(ctrlLevel(a)&&st.g<summonMaxGrade(a)&&s.presence!=='lost'?button('summonevolve','Evoluir grau','btn small',s.id):'')+
    button('summonedit','Editar','btn small',s.id)+button('summonremove','Remover','btn small quiet',s.id)+'</div></article>';
}
function renderSummonsPage(a){
  const list=summonList(a),lim=summonLimits(a),gmax=summonMaxGrade(a),ctrl=ctrlLevel(a)>0;
  const inField=list.filter(s=>s.presence==='field').length;
  if(summonEditing&&(summonEditing.sheet!==a.id||summonEditing.core!==activeCoreId(a))){summonEditing=null;summonDraft=null}
  const intro='<div class="intro"><div><div class="eyebrow">'+esc(a.name)+'</div><h1>Invocações</h1></div><div class="intro-right"><a class="btn pagelink" href="#ficha">Ficha de personagem</a>'+pageLinks(a,'invocacoes')+'</div></div>';
  const info=panel(title('ghost','Controle')+(resourceClass(a)!=='Restringido'?stat('bolt','PE disponíveis',resCurrent(a,'pe')+(tempOf(a,'pe')?' + '+tempOf(a,'pe')+' temp.':'')):'')+
    stat('layers','Em campo',inField+' / '+lim.field)+
    (ctrl?stat('target','Comandos por ação',String(lim.commands)):'')+
    (lim.known!=null?'<div class="progress compact">'+progRow('Invocações',list.length,lim.known,'Duas no 1º nível e mais uma nos níveis 3, 6, 9, 10, 12, 15 e 18 (Treinamento em Controle, p. 90).')+'</div>':'<p class="sectionhint">Fora do Controlador, invocações vêm de interlúdios (talismãs e corpos amaldiçoados, p. 337) ou de maldições domadas.</p>')+
    stat('award','Graus liberados',ctrl?SG.names.slice(0,gmax+1).map(n=>n.replace(' grau','')).join(', '):'Definido na criação')+
    (ctrlLevel(a)>=4?stat('target','Controle Aprimorado','+2 a +6 por grau'):'')+
    '<details class="summon-guide"><summary>Regras de controle</summary><p>O nível do personagem ajusta os PV, a Defesa e os testes. Controladores podem escolher subir o grau depois de liberá-lo (p. 259–262).</p>'+
    '<p>Comande ações simples com ação bônus e complexas com ação comum. Cada invocação pode usar uma ação com custo por rodada. A ficha usa a rodada do Escudo quando disponível.</p>'+
    '<p>Dissipar voluntariamente é uma ação livre a partir da rodada seguinte. Você pode trazer a invocação de volta com os mesmos PV sem pagar novamente (p. 257).</p></details>','summoninfo');
  const form=summonEditing?summonForm(a):'';
  const cards=list.length?'<div class="summongrid">'+list.map(s=>summonCard(a,s)).join('')+'</div>':(summonEditing?'':'<section class="panel pad emptystate">'+icon('ghost')+'<p>Gere uma invocação: escolha o grau, o papel e os atributos, e a ficha calcula PV, Defesa, bônus, custo e sugere ações e características pelo livro.</p>'+button('summonnew',icon('plus')+'Gerar invocação','add')+'</section>');
  $('#main').innerHTML=intro+'<div class="booklayout"><div class="col">'+info+'</div><div class="col">'+(summonEditing||!list.length?'':'<div class="skilltools pagetools"><h3>'+list.length+(list.length===1?' invocação':' invocações')+'</h3>'+button('summonnew',icon('plus')+'Gerar invocação','add')+'</div>')+form+cards+'</div></div>';
}
function summonD20(name,bonus){
  const adv=advMode==='vantagem',dis=advMode==='desvantagem';let face,expr;
  if(adv||dis){const f1=rnd(20),f2=rnd(20);face=adv?Math.max(f1,f2):Math.min(f1,f2);expr='2d20 com '+advMode+' ['+f1+', '+f2+']'}else{face=rnd(20);expr='1d20 ['+face+']'}
  return {name,total:face+bonus,expr:expr+(bonus?' '+sign(bonus):''),face,sides:20};
}
function editSummon(a,s){
  summonEditing={sheet:a.id,core:activeCoreId(a),id:s?.id||'new'};summonDraft=summonDraftFrom(a,s);
  render();$('#summonform [name=name]')?.focus();
}
function summonDialog(a,s,kind){
  const st=summonStats(a,s);
  const identity=' data-sheet="'+esc(a.id)+'" data-core="'+esc(activeCoreId(a))+'" data-summon="'+esc(s.id)+'"';
  if(kind==='evolve'){
    const choices=SG.names.map((name,g)=>[String(g),name+' · '+SG.points[g]+' pontos de atributo · '+SG.cost[g]+' PE base']).slice(st.g+1,summonMaxGrade(a)+1);
    if(!ctrlLevel(a)||!choices.length||s.presence==='lost')return;
    openModal('Evoluir '+s.name,'<form id="summonevolveform" class="form"'+identity+'><p>'+esc(SG.names[st.g])+' atualmente. A promoção é permanente. Revise atributos, perícias e ações após evoluir.</p><label>Novo grau<select name="grade">'+
      attackOptions(choices,choices[0][0])+'</select></label><div class="entryactions">'+button('close','Cancelar','btn')+'<button type="submit" class="add">Evoluir grau</button></div></form>');
  }else if(s.presence!=='lost'){
    openModal('Pontos de vida · '+s.name,'<form id="summonlifeform" class="form"'+identity+'><p>'+clamp(st.pv-(Number(s.damage)||0),0,st.pv)+' / '+st.pv+' PV</p>'+
      field('Quantidade','amount','','number','required min="0" max="100000" step="1"')+'<div class="entryactions">'+
      '<button type="submit" name="op" value="sub" class="add">Aplicar dano</button><button type="submit" name="op" value="add" class="btn">Curar</button><button type="submit" name="op" value="set" class="btn">Definir PV</button></div></form>');
  }
}
function executeSummonRoll(a,s,it,kind){
  const attr=it.attr||(it.roll==='cura'?'SAB':'FOR'),name=s.name+' · '+it.name;
  const cost=kind==='dmg'&&it.roll==='ataque'?0:summonActionCost(it),round=summonRound();
  const makeRoll=()=>{
    if(kind==='atk')return summonD20(name,summonBonus(a,s,attr,it.range===s.attackType));
    const first=resolvePool(readTerms(it.expr||'0'),0,false),bonus=dmgBonus(s,attr);
    const label=kind==='cura'?(it.healing==='temp'?'PV temporários':'Cura'):'Dano';
    const roll={name:label+' · '+name,total:first.total+bonus,expr:first.parts.join(' ')+(bonus?' '+sign(bonus):'')};
    if(kind==='cura')roll.total=Math.max(0,roll.total);
    return roll;
  };
  if(cost&&round&&s.paidRound===round)throw Error('Esta invocação já usou uma ação com custo nesta rodada.');
  if(cost&&s.presence!=='field')throw Error('Invoque antes de usar uma ação com custo.');
  summonEnergy(a,cost);
  if(kind==='use'){
    if(!cost)return;
    trackResources(a,name,()=>applyRes(a,'pe','sub',cost));
    s.paidRound=round||null;save();render();notify(it.name+' · '+cost+' PE gastos.');return;
  }
  const result=rollWithEnergy(a,cost,makeRoll);
  if(cost)s.paidRound=round||null;
  recordRoll(result);
}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]');if(!b)return;const act=b.dataset.act,v=b.dataset.v,a=c();
  if(act==='summonnew'){if(a)editSummon(a);return}
  if(act==='summonedit'){const s=summonList(a).find(x=>x.id===v);if(s)editSummon(a,s);return}
  if(act==='summoncancel'){summonEditing=null;summonDraft=null;render();return}
  if(act==='summonremove'){const s=summonList(a).find(x=>x.id===v);if(s)openModal('Remover invocação','<p>Remover '+esc(s.name)+' da lista? Se foi exorcizada ou destruída, ela não volta (p. 257).</p><div class="entryactions">'+button('close','Voltar')+button('summonconfirm','Remover','add',s.id)+'</div>');return}
  if(act==='summonconfirm'){a.summons=summonList(a).filter(x=>x.id!==v);save();dialog.close();render();return}
  if(act==='sautoattrs'||act==='sautoreduce'){const f=$('#summonform');readSummonForm(f);summonDraft.attrs=autoAttrs(summonDraft.grade,summonDraft.role,act==='sautoreduce');refreshSummonForm(true);return}
  if(act==='sitemadd'){
    const f=$('#summonform');readSummonForm(f);
    const template=f.querySelector('[data-template="'+v+'"]')?.value;
    const suggestion=suggestionList(summonDraft).find(([key])=>key===template);
    const row=suggestion?{...suggestion[2],template}:{type:v,name:'',roll:'none',desc:''};
    summonDraft.items.push({...row,id:uid()});refreshSummonForm(true);
    $('#summonform .sitem[data-i="'+(summonDraft.items.length-1)+'"] [name=it_name]')?.focus();return;
  }
  if(act==='sitemdel'){const f=$('#summonform');readSummonForm(f);summonDraft.items.splice(Number(v),1);refreshSummonForm(true);return}
  if(['summoncall','summondismiss','summonevolve','spvedit','spv'].includes(act)){
    const [id,n]=v.split('|'),s=summonList(a).find(x=>x.id===id);if(!s)return;
    try{
      if(act==='summonevolve'||act==='spvedit'){summonDialog(a,s,act==='summonevolve'?'evolve':'life');return}
      if(act==='spv')summonLife(a,s,{op:Number(n)<0?'sub':'add',amount:Math.abs(Number(n))});
      if(act==='summoncall'&&!deploySummon(a,s)||act==='summondismiss'&&!dismissSummon(s))return;
      save();render();
      if(act==='summoncall')notify(s.name+' está em campo.');
    }catch(err){notify(err.message)}
    return;
  }
  if(act==='sroll'){
    const i=v.indexOf('|'),s=summonList(a).find(x=>x.id===v.slice(0,i)),k=v.slice(i+1);if(!s||s.presence==='lost')return;
    if(k.startsWith('tr:')||k.startsWith('pericia:')){
      const n=k.split(':')[1],tr=k.startsWith('tr:'),attr=(tr?summonSaves:Rules.skills).find(x=>x.name===n)?.attr;
      recordRoll(summonD20(s.name+' · '+n,summonBonus(a,s,attr||'SAB',tr?n===s.save:(s.skills||[]).includes(n),tr?'':n)));return;
    }
    const [kind,id]=k.split(':'),it=(s.items||[]).find(x=>x.id===id);if(!it)return;
    try{executeSummonRoll(a,s,it,kind)}catch(err){notify(err.message)}
  }
});
document.addEventListener('change',e=>{
  const f=e.target.form;if(f?.id!=='summonform')return;
  const before=summonDraft.grade,d=readSummonForm(f),key=e.target.name;
  if(summonEditing.id==='new'&&['grade','role'].includes(key)){
    if(key==='grade')summonDraft=evolveSummon({...d,grade:before},d.grade);
    summonDraft.attrs=autoAttrs(summonDraft.grade,summonDraft.role);
    if(key==='role')applyRole(c(),summonDraft);
  }
  if(key==='it_type'){
    const item=d.items[Number(e.target.closest('.sitem').dataset.i)];
    item.roll='none';item.peCost=0;delete item.template;
  }
  refreshSummonForm(['grade','role','it_type','it_roll','it_healing'].includes(key));
});
document.addEventListener('input',e=>{
  const f=e.target.form;
  if(f?.id==='summonform'&&e.target.matches('input:not([type=checkbox]),textarea')){readSummonForm(f);refreshSummonForm(false)}
});
document.addEventListener('submit',e=>{
  const f=e.target,a=c();
  if(['summonlifeform','summonevolveform'].includes(f.id)){
    e.preventDefault();
    if(!a||a.id!==f.dataset.sheet||activeCoreId(a)!==f.dataset.core)return;
    const s=summonList(a).find(item=>item.id===f.dataset.summon);
    if(!s||s.presence==='lost')return;
    if(f.id==='summonevolveform'){
      const grade=Number(f.elements.grade.value);
      if(!ctrlLevel(a)||!Number.isInteger(grade)||grade<=summonGrade(s)||grade>summonMaxGrade(a))return;
      Object.assign(s,evolveSummon(s,grade));dialog.close();save();editSummon(a,s);return;
    }
    const amount=Number(f.elements.amount.value),op=e.submitter?.value||'sub';
    if(!Number.isSafeInteger(amount)||amount<0||amount>100000||!['sub','add','set'].includes(op))return;
    summonLife(a,s,{op,amount});dialog.close();save();render();return;
  }
  if(f.id!=='summonform'||!summonEditing||!a)return;e.preventDefault();
  if(a.id!==summonEditing.sheet||activeCoreId(a)!==summonEditing.core)return;
  const list=[...summonList(a)],i=list.findIndex(x=>x.id===summonEditing.id);
  if(summonEditing.id!=='new'&&i<0){notify('A invocação foi removida.');return}
  const d=readSummonForm(f);d.name=d.name.trim();if(!d.name){f.elements.name.focus();return}
  if(i>=0&&summonGrade(list[i])!==summonGrade(d)){notify('O grau mudou em outra edição. Abra a invocação novamente.');return}
  const st=summonStats(a,d),error=f.querySelector('[role=alert]');
  try{
    for(const it of d.items){
      if(it.type!=='caract'&&['ataque','tr','cura'].includes(it.roll)&&it.expr)readTerms(it.expr);
      if(summonActionCost(it)>2*(st.g+1))throw Error('O grau permite até '+(2*(st.g+1))+' PE por ação.');
    }
    if(d.items.filter(it=>summonActionCost(it)>0).length>SG.costActions[st.g])throw Error('Este grau permite '+SG.costActions[st.g]+' ações com custo.');
  }catch(err){error.textContent=err.message;return}
  const {name,kind,grade,role,attrs,attackType,save:saveType,skills,items,notes,medium}=d;
  const edits={name,kind,grade,role,attrs,attackType,save:saveType,skills,items,notes,medium};
  if(summonEditing.id==='new')list.push({...edits,id:uid(),damage:0});
  else list[i]={...list[i],...edits};
  a.summons=list;summonEditing=null;summonDraft=null;save();render();notify('Invocação salva');
});
window.addEventListener('hashchange',()=>{if(characterPage()!=='Invocações'){summonEditing=null;summonDraft=null}});
