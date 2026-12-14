// A fábrica inteira também é executada no iframe isolado da Arena.
export function createArenaBalance(){
  const definitions=[
    ['technique','Uso de técnica amaldiçoada','Técnicas amaldiçoadas',5],
    ['diverse','Técnicas diversas','Técnicas amaldiçoadas',5],
    ['domain','Expansão de domínio','Técnicas amaldiçoadas',10],
    ['reverse','Energia reversa','Técnicas amaldiçoadas',5],
    ['barrier','Técnicas de barreira','Técnicas amaldiçoadas',3],
    ['simple','Domínio simples','Técnicas amaldiçoadas',3],
    ['amplification','Amplificação de domínio','Técnicas amaldiçoadas',5],
    ['tool','Ferramenta amaldiçoada comum','Equipamentos',2],
    ['special-tool','Ferramenta amaldiçoada especial','Equipamentos',5],
    ['experience','Experiência em combate','Experiência e estratégia',5],
    ['intelligence','Inteligência estratégica','Experiência e estratégia',5],
    ['knowledge','Conhecimento do adversário','Experiência e estratégia',5],
    ['preparation','Preparação prévia','Experiência e estratégia',5],
    ['compatibility','Compatibilidade favorável de técnica','Experiência e estratégia',10],
    ['terrain','Terreno favorável','Experiência e estratégia',5],
    ['surprise','Fator surpresa','Experiência e estratégia',5],
    ['determination','Determinação extrema','Experiência e estratégia',5],
    ['injury','Ferimento grave','Condições negativas',-10],
    ['exhaustion','Exaustão','Condições negativas',-10],
    ['energy','Energia amaldiçoada reduzida','Condições negativas',-5],
    ['neutralized','Técnica neutralizada','Condições negativas',-10],
    ['bad-terrain','Terreno desfavorável','Condições negativas',-5],
    ['incompatible','Desvantagem de compatibilidade','Condições negativas',-10],
    ['outnumbered','Experiência contra múltiplos adversários','Contra equipes',5],
    ['area','Ataques em área','Contra equipes',5],
    ['field','Controle de campo','Contra equipes',5],
    ['mobility','Superioridade de mobilidade','Contra equipes',5],
    ['groups','Capacidade de neutralizar grupos','Contra equipes',10],
    ['group-domain','Expansão de domínio favorável contra grupos','Contra equipes',10]
  ];
  const collective=[
    ['complement','Técnicas complementares'],['support','Suporte especializado'],['teamwork','Trabalho em equipe'],
    ['combined','Ataques coordenados'],['interference','Interferência entre aliados'],['conflict','Conflitos internos'],
    ['tech-conflict','Incompatibilidade de técnicas']
  ];
  const factors=[
    ['determination','Determinação excepcional'],['potential','Potencial inexplorado'],['adaptation','Adaptação durante o combate'],
    ['arrogance','Adversário arrogante'],['mistake','Erro decisivo do adversário'],['compatibility','Compatibilidade inesperada de técnicas'],
    ['sacrifice','Sacrifício extremo'],['opening','Oportunidade única']
  ];
  const coordination=[
    ['disorganized','Equipe desorganizada',.6],['limited','Coordenação limitada',.8],['normal','Coordenação normal',1],
    ['trained','Equipe treinada',1.2],['exceptional','Sinergia excepcional',1.4]
  ];
  const narrativeModes=[
    ['off','Desativada',0],['realistic','Realista',.1],['narrative','Narrativa',1],['cinematic','Cinematográfica',3],
    ['miracle','Milagre',5],['custom','Personalizada',0]
  ];
  const defaultWeights=[100,30,20,15,10], sides=['A','B'];
  const byId=new Map(definitions.map(definition=>[definition[0],definition]));
  const text=(value,max)=>typeof value==='string'?value.trim().slice(0,max):'';
  const fold=value=>value.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
  const number=(value,fallback,min,max)=>{
    const n=typeof value==='number'||typeof value==='string'&&value.trim()?Number(value):NaN;
    return Number.isFinite(n)?Math.min(max,Math.max(min,n)):fallback;
  };
  const points=(value,fallback=0)=>number(value,fallback,-100000,100000);
  const distinct=(input,options)=>Array.isArray(input)?[...new Set(input)].filter(key=>options.some(row=>row[0]===key)):[];
  const valuesOf=(options,source,fallback,min,max)=>Object.fromEntries(
    options.map(([id,label,value])=>[id,number(source?.[id],value??fallback,min,max)]));

  function settings(value){
    const weights=[100];
    for(let i=1;i<defaultWeights.length;i++)weights.push(number(value?.weights?.[i],Math.min(defaultWeights[i],weights[i-1]),0,weights[i-1]));
    return {weights,
      traits:Object.fromEntries(definitions.map(([id,,,initial])=>[id,points(value?.traits?.[id],initial)])),
      collective:valuesOf(collective,value?.collective,0,-100000,100000),
      coordination:valuesOf(coordination,value?.coordination,1,0,100),
      floors:valuesOf(narrativeModes.slice(1,5),value?.floors,0,0,50)};
  }
  function selectedTraits(value){
    if(!Array.isArray(value))return [];
    const seen=new Set();
    return value.flatMap(row=>{
      const definition=byId.get(row?.preset);
      const name=text(row?.name,100);
      if(!definition&&!name)return [];
      const key=definition?'preset/'+definition[0]:'custom/'+fold(name);
      if(seen.has(key))return [];
      seen.add(key);
      const mod=row?.value==null?null:points(row.value);
      return definition?[{preset:definition[0],value:mod}]:[{name,description:text(row.description,400),
        category:text(row.category,60)||'Personalizadas',value:mod??0}];
    }).slice(0,100);
  }
  const traitKey=row=>row.preset?'preset/'+row.preset:'custom/'+fold(row.name);
  function teamSettings(value){
    return {coordination:coordination.some(([id])=>id===value?.coordination)?value.coordination:'normal',
      modifiers:distinct(value?.modifiers,collective)};
  }
  function narrativeSettings(value){
    return {mode:narrativeModes.some(([id])=>id===value?.mode)?value.mode:'off',custom:number(value?.custom,0,0,50),
      factors:Object.fromEntries(sides.map(side=>[side,distinct(value?.factors?.[side],factors)]))};
  }
  const equivalent=value=>value<=100?value:100+(value-100)*10;

  function individual(entry,balance,soloAgainstTeam=false){
    const temporary=selectedTraits(entry.temporary),tempKeys=new Set(temporary.map(traitKey));
    const traits=[...selectedTraits(entry.traits).filter(row=>!tempKeys.has(traitKey(row))),...temporary];
    const modifiers=[];
    if(entry.bonus)modifiers.push({label:'Vantagem estratégica',value:entry.bonus,active:true});
    for(const row of traits){
      const def=byId.get(row.preset);
      const applies=def?.[2]!=='Contra equipes'||soloAgainstTeam;
      modifiers.push({label:def?.[1]||row.name,value:row.value??balance.traits[row.preset],
        active:applies,temporary:tempKeys.has(traitKey(row)),description:row.description||''});
    }
    const active=modifiers.filter(row=>row.active);
    const bonuses=active.reduce((sum,{value})=>sum+Math.max(0,value),0);
    const penalties=active.reduce((sum,{value})=>sum+Math.min(0,value),0);
    const base=equivalent(entry.power),presets=new Set(traits.map(row=>row.preset));
    const warnings=[
      ['tool','special-tool','Ferramenta comum e especial foram selecionadas. Confira se são equipamentos distintos.'],
      ['terrain','bad-terrain','Terreno favorável e desfavorável foram selecionados.'],
      ['compatibility','incompatible','As duas condições de compatibilidade foram selecionadas.'],
      ['domain','group-domain','As duas expansões podem representar a mesma vantagem. Confira antes de somar.'],
      ['neutralized','technique','Técnica neutralizada e uso de técnica foram selecionados.']
    ].filter(([a,b])=>presets.has(a)&&presets.has(b)).map(row=>row[2]);
    return {base,bonuses,penalties,effective:base+bonuses+penalties,modifiers,warnings};
  }
  function team(entries,opponents,teamConfig,balance){
    const cfg=teamSettings(teamConfig),multiple=entries.length>1;
    const multiplier=multiple?balance.coordination[cfg.coordination]:1;
    const members=entries.map((entry,index)=>({index,...individual(entry,balance,entries.length===1&&opponents>1)}))
      .sort((a,b)=>b.effective-a.effective||a.index-b.index)
      .map((member,i)=>({...member,weight:balance.weights[i],
        contribution:i===0?member.effective:Math.max(0,member.effective)*(balance.weights[i]/100)*multiplier}));
    const modifiers=multiple?cfg.modifiers.map(id=>({id,label:collective.find(row=>row[0]===id)[1],value:balance.collective[id]})):[];
    const collectivePoints=modifiers.reduce((total,row)=>total+row.value,0);
    return {members,coordination:cfg.coordination,multiplier,modifiers,collectivePoints,
      total:members.reduce((total,row)=>total+row.contribution,collectivePoints)};
  }
  function probability(ea,eb,luck,allow,narrative,balance){
    const d=ea-eb,scale=[15,25,42][luck],floor=[.0002,.002,.015][luck];
    const base=.5+d/(2*(Math.abs(d)+scale));
    const natural=base*(1-2*floor)+floor;
    const odds={natural,p:natural,applied:false,floor:0,underdog:natural<.5?'A':natural>.5?'B':null};
    if(allow==='A'||allow==='B')return {...odds,p:allow==='A'?0:1};
    const rule=narrativeSettings(narrative);
    const minimum=(rule.mode==='off'?0:rule.mode==='custom'?rule.custom:balance.floors[rule.mode])/100;
    if(Math.min(natural,1-natural)>=minimum)return {...odds,floor:minimum};
    return {...odds,p:odds.underdog==='A'?minimum:1-minimum,floor:minimum,applied:true};
  }
  function calculate(rosters,config={}){
    const balance=settings(config.balance),opponents={A:'B',B:'A'};
    const teams=Object.fromEntries(sides.map(side=>[side,team(rosters[side],rosters[opponents[side]].length,config.teams?.[side],balance)]));
    const ea=teams.A.total,eb=teams.B.total,luck=number(config.luck,1,0,2);
    return {teams,ea,eb,...probability(ea,eb,Math.round(luck),config.allow,config.narrative,balance)};
  }
  function batch(probability,trials,random=Math.random){
    let wins=0;
    for(let i=0;i<trials;i++)if(random()<probability)wins++;
    return [wins,trials-wins];
  }
  return {definitions,collective,factors,coordination,narrativeModes,settings,selectedTraits,traitKey,teamSettings,
    narrativeSettings,equivalent,individual,calculate,batch};
}
