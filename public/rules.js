/* Feiticeiros & Maldições v2.5.2 — Setsugiri e Parker. */
(() => {
  const attrs = {FOR:'Força', DES:'Destreza', CON:'Constituição', INT:'Inteligência', SAB:'Sabedoria', PRE:'Presença'};
  const aptitudes = {AU:'Aura', CL:'Controle e Leitura', BAR:'Barreira', DOM:'Domínio', ER:'Energia Reversa'};
  const classes = ['Lutador','Especialista em Combate','Especialista em Técnica','Controlador','Suporte','Restringido'];
  const [fighter, combat, technique, controller, support, restricted] = classes;
  const classStats = {
    [fighter]: [12,6,4], [combat]: [12,6,4], [technique]: [10,5,6,'INT'],
    [controller]: [10,5,5,'SAB'], [support]: [10,5,5,'SAB'], [restricted]: [16,7,0]
  };
  const staminaPerLevel = {[fighter]:5,[combat]:5,[technique]:3,[controller]:4,[support]:3,[restricted]:6};
  const lifeDie = {[fighter]:10,[combat]:10,[technique]:8,[controller]:8,[support]:8,[restricted]:12};
  const skills = [
    ['Acrobacia','DES'],['Atletismo','FOR'],['Direção','SAB'],['Enganação','PRE'],['Feitiçaria','INT',true],
    ['Furtividade','DES'],['História','INT'],['Intimidação','PRE'],['Intuição','SAB'],['Investigação','INT'],
    ['Medicina','SAB',true],['Ocultismo','SAB'],['Ofício','INT',true],['Ofício 2','INT',true],['Percepção','SAB'],['Performance','PRE'],
    ['Persuasão','PRE'],['Prestidigitação','DES',true],['Sobrevivência','SAB'],['Tecnologia','INT'],['Teologia','INT']
  ].map(([name,attr,requiresTraining=false])=>({name,attr,requiresTraining}));
  const slug = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-');
  const abilities = [];
  function list(className,category,entries) {
    for(const [level,name,description,page,requirements={}] of entries) {
      const id = slug(className ? className+' '+name : name);
      // Pré-requisito de treinamento em teste de resistência (ex.: "Treinado em Vontade").
      const saveReq = (requirements.info||[]).map(t=>t.match(/^Treinado em (Astúcia|Fortitude|Integridade|Reflexos|Vontade)$/)?.[1]).filter(Boolean);
      abilities.push({id,name,description,page,level,category,className,...requirements,...(saveReq.length?{saveReq}:{})});
    }
  }
  list(fighter,'Base',[
    [1,'Corpo Treinado','Use Força ou Destreza em ataques desarmados e marciais. Após um deles, pode atacar desarmado com ação bônus. O dano desarmado é 1d8 e aumenta nos níveis 5, 9, 13 e 17.',49],
    [1,'Empolgação','Comece o combate em Empolgação 1. Acertar um ataque ou manobra no turno aumenta o nível no início do próximo turno, até 5. Conheça duas manobras iniciais.',50],
    [2,'Reflexo Evasivo','Reduza o dano recebido pela metade do nível de Lutador, exceto dano à alma.',50],
    [4,'Implemento Marcial','Aumente em 2 a CD de habilidades da especialização, feitiços e aptidões. Acrescente mais 1 nos níveis 8 e 16.',51],
    [5,'Gosto pela Luta','Receba +2 no acerto com ataques desarmados ou marciais e +1 em Fortitude e dano. Os bônus crescem com os níveis.',51],
    [11,'Empolgação Máxima','Os dados de Empolgação dos patamares 2 a 5 passam a 2d4, 2d6, 2d8 e 3d6.',51],
    [20,'Lutador Superior','Comece o combate com um nível extra de Empolgação. Cause um dado adicional nos ataques desarmados. Uma vez por rodada, pague 2 PE para atacar desarmado com ação livre.',51]
  ]);
  list(combat,'Base',[
    [1,'Repertório do Especialista','Escolha um estilo de combate. Aprenda estilos adicionais nos níveis 6 e 12.',63],
    [1,'Artes do Combate','Seus pontos de preparo são iguais ao nível nesta especialização mais o modificador de Sabedoria. Gaste preparo para executar suas artes.',64],
    [4,'Golpe Especial','Personalize um ataque combinando propriedades, como atingir mais um alvo ou ganhar um dado de dano. O custo final mínimo é 1 PE.',65],
    [4,'Implemento Marcial','Some 2 às CDs da especialização, dos feitiços e das aptidões. Some mais 1 nos níveis 8 e 16.',65],
    [6,'Renovação pelo Sangue','Recupere 1 PE ao obter um crítico contra um inimigo ou reduzir seus PV a zero.',65],
    [20,'Autossuficiente','Cada Golpe Especial fornece 3 PE temporários para esse ataque, ou 6 uma vez por cena. Todos os ataques ganham um dado de dano da arma.',65]
  ]);
  list(technique,'Base',[
    [1,'Domínio dos Fundamentos','Escolha duas mudanças de fundamento para modificar seus feitiços ao conjurá-los. No nível 12, aprenda mais uma.',78],
    [1,'Conjuração Aprimorada','Aprenda um feitiço a cada nível. A conjuração recebe dano adicional conforme o nível do feitiço e o modificador do atributo.',79],
    [4,'Adiantar a Evolução','Obtenha acesso a feitiços de níveis 2, 3, 4 e 5 nos níveis de especialização 4, 7, 11 e 15, respectivamente.',79],
    [10,'Foco Amaldiçoado','Escolha Destruição para aumentar dano, Economia para poupar energia ou Refino para aperfeiçoar seu repertório e precisão.',80],
    [20,'O Honrado','Seus feitiços de nível 1 a 3 custam metade dos PE. Ganhe +5 nas CDs e ataques de seus feitiços e aptidões.',80]
  ]);
  list(controller,'Base',[
    [1,'Treinamento em Controle','Comece com duas invocações e amplie em um o limite de invocações ativas. Ganhe invocações nos níveis 3, 6, 9, 10, 12, 15 e 18.',90],
    [4,'Controle Aprimorado','Suas invocações ganham +2 nos testes no quarto grau e mais 1 por grau acima. Certas aptidões de Controle e Leitura podem partir delas.',91],
    [6,'Apogeu','Escolha seu modo de controle entre Concentrado, Disperso e Sintonizado.',91],
    [10,'Reserva para Invocação','Uma vez por descanso curto, use Invocar para trazer duas invocações por metade do custo ou uma de graça. Criar Horda também pode ter seu custo reduzido à metade.',91],
    [20,'Ápice do Controle','Suas invocações recebem duas ações ou características adicionais sem aumento de custo. Você pode invocá-las como ação livre.',91]
  ]);
  list(support,'Base',[
    [1,'Suporte em Combate','Use Apoiar com ação bônus. Também pode curar por toque com ação bônus: 2d6 + modificador de Presença ou Sabedoria. A cura cresce nos níveis 4, 8, 12 e 16.',102],
    [3,'Presença Inspiradora','Por 2 PE, seus aliados em até 9 m recebem +1 nos testes de perícia por uma cena. Amplie o bônus gastando PE adicionais, até metade do modificador de Presença.',102],
    [5,'Versatilidade','Pague 1 PE para contar como treinado em uma rolagem de perícia sem treinamento. Usos por descanso curto ou longo iguais ao modificador de Sabedoria.',103],
    [6,'Energia Reversa','Receba a aptidão Energia Reversa. Converta 2 PE em 1 PER e use energia reversa para se curar.',103],
    [8,'Liberação de Energia Reversa','Receba a aptidão que permite aplicar energia reversa fora do próprio corpo.',103],
    [10,'Medicina Infalível','Some seu bônus de treinamento a toda cura. Por descanso curto ou longo, maximize um número de dados de cura igual à metade do nível de Suporte mais treinamento.',103],
    [20,'Suporte Absoluto','Uma vez por rodada, use Apoiar com ação livre. Dobre os usos de Suporte em Combate e acrescente seu modificador de especialização a toda cura.',103]
  ]);
  list(restricted,'Base',[
    [1,'Restrito pelos Céus','Use estamina no lugar de energia. Comece com uma ferramenta de quarto grau e um meio de ver maldições. Some Força ou Constituição à Defesa, até o limite do seu nível.',114],
    [2,'Ataque Furtivo','Uma vez por turno, cause dano adicional contra um alvo surpreendido, desprevenido ou flanqueado. O bônus inicia em 1d8 e aumenta nos níveis 3, 6, 9, 12 e 15.',115],
    [2,'Versatilidade','Receba +1 nas perícias. No nível 10, o bônus aumenta para +2.',115],
    [3,'Esquiva Sobre-humana','Some 1 à Defesa e a Reflexos, mais 1 nos níveis 9 e 16. A partir do nível 10, reduza a margem de crítico em Reflexos pela metade do bônus de treinamento.',115],
    [4,'Implemento Celeste','Some 2 à CD das técnicas marciais e habilidades de Restringido. Aumente o bônus em mais 1 nos níveis 8 e 16.',115],
    [4,'Dádiva do Céu','Escolha uma dádiva no nível 4 e outra a cada quatro níveis de Restringido.',114],
    [10,'Restrição Definitiva','Veja o traçado da alma e as maldições, ganhe 3 m de deslocamento, use armas um nível de dano acima e aprimore sua maestria física. Consulte a regra especial para domínios.',115],
    [20,'Libertação do Destino','Ganhe resistência aos danos físicos e a outro tipo à escolha, exceto alma. Receba +5 no acerto e some metade do nível de personagem ao dano.',115]
  ]);
  for (const c of classes) list(c,'Base',[[9,'Teste de Resistência Mestre',c === restricted ? 'Torne-se mestre nos dois testes de resistência da especialização.' : 'Ganhe treinamento em um segundo teste de resistência e maestria no concedido por sua especialização.',[51,65,79,91,103,115][classes.indexOf(c)],{primaryOnly:true}]]);
  // Habilidades de especialização, talentos e aptidões vêm de catalog.js (lista completa do livro).
  const catalog = globalThis.Catalog || {especializacao:{}, talentos:[], aptidoes:[]};
  for (const c of classes) list(c,'Especialização',catalog.especializacao[c]||[]);
  list(null,'Talento',catalog.talentos||[]);
  list(null,'Aptidão',catalog.aptidoes||[]);
  // Regra opcional dos níveis 21 a 30 (Guia do Narrador, p. 24–32).
  const L = globalThis.Legendary || {melhorias:[], lendarias:[], apices:{}};
  const legend = (cat,group,entries,cls=null) => list(cls,cat,entries.map(([lv,n,d,p,o={}])=>[lv,n,d,p,{...o,src:'Guia do Narrador',group,legendary:true}]));
  legend('Melhoria','Melhorias superiores',L.melhorias);
  legend('Lendária','Habilidades lendárias',L.lendarias);
  for (const c of classes) legend('Ápice','Habilidades ápice',L.apices[c]||[],c);
  // Multiclasse (p. 47): a.className é a especialização principal e a.multi guarda os níveis em outras.
  // O Restringido não faz multiclasse nem pode ser a especialização extra.
  const multiReq = {[fighter]:[['FOR',16],['DES',16]],[combat]:[['FOR',16],['DES',16]],[technique]:[['INT',16],['SAB',16]],[controller]:[['PRE',16],['SAB',16]],[support]:[['PRE',16],['SAB',16]]};
  const multiPage = {[fighter]:49,[combat]:63,[technique]:78,[controller]:90,[support]:102};
  const totalLevel = c => Math.min(30,Math.max(1,Number(c.level)||1));
  const isRestricted = c => c?.origin===restricted||c?.className===restricted;
  function classLevels(c) {
    const L=totalLevel(c),primary=isRestricted(c)?restricted:classes.includes(c.className)?c.className:fighter,out={[primary]:L};
    if(primary===restricted||c.origin==='Corpo Amaldiçoado Mutante')return out;
    let room=L-1;
    for(const m of Array.isArray(c.multi)?c.multi:[]){
      if(!m||!classes.includes(m.cls)||m.cls===primary||m.cls===restricted)continue;
      const n=Math.min(room,Math.max(0,Math.trunc(Number(m.level)||0)));if(!n)continue;
      out[m.cls]=(out[m.cls]||0)+n;out[primary]-=n;room-=n;
    }
    return out;
  }
  const classLevel = (c,cls) => classLevels(c)[cls]||0;
  function lifeDice(c){
    const dice={};
    for(const [cls,levels] of Object.entries(classLevels(c))){const sides=lifeDie[cls];dice[sides]=(dice[sides]||0)+levels}
    return dice;
  }
  // Para efeitos das habilidades: nível na especialização + metade dos níveis nas outras (p. 47).
  const effLevel = (c,cls) => {const n=classLevel(c,cls);return n?n+Math.floor((totalLevel(c)-n)/2):0};
  const isMulti = c => Object.keys(classLevels(c)).length>1;
  const normalizeMulti = c => Object.entries(classLevels(c)).slice(1).map(([cls,level])=>({cls,level}));
  // Aptidões que a especialização concede automaticamente.
  const granted = {[support]:[[6,'energia-reversa'],[8,'liberacao-de-energia-reversa']]};
  const hasAbility = (c,id) => (c.abilities||[]).some(v=>(v.id||v)===id) || Object.entries(classLevels(c)).some(([cls,n])=>(granted[cls]||[]).some(([lv,g])=>g===id && n>=lv));
  const mod = score => Math.floor((Number(score ?? 10)-10)/2);
  const training = level => {const l=Math.min(30,Math.max(1,Number(level)||1));return l>=26?8:l>=21?7:2+Math.floor((Math.min(20,l)-1)/4)};
  // Nos níveis lendários, PV e energia só crescem a cada dois níveis (22, 24, 26, 28 e 30).
  const growthLevel = lv => lv<=20 ? lv : 20+Math.floor((lv-20)/2);
  function skillBonusParts(c, skill) {
    if(typeof skill==='string') skill = skills.find(s=>s.name===skill);
    if(!skill) return [];
    const bt=training(c.level);
    const rank=skillRank(c,skill.name);
    const physicalMaster=isRestricted(c) && c.level>=10 && ['FOR','DES','CON'].includes(skill.attr);
    const mastery=rank>=2 ? (physicalMaster ? bt : Math.floor(bt/2)) : 0;
    const versatile=isRestricted(c) && c.level>=2 ? (c.level>=10 ? 2 : 1) : 0;
    return [
      [mod(c.attrs?.[skill.attr]),attrs[skill.attr],'Atributo'],[Math.floor(c.level/2),'Metade do nível','Progressão'],
      [rank>0?bt:0,'Treinamento','Graduação'],[mastery,'Maestria','Graduação'],[versatile,'Versatilidade','Especialização'],
      [c.shadowEyes&&c.origin==='Feto Amaldiçoado Híbrido'&&skill.name==='Percepção'?2:0,'Olhos Sombrios','Origem'],
      [Number(c.skillAdjust?.[skill.name]||0),'Modificador externo','Ajuste da perícia']
    ];
  }
  const skillBonus=(c,skill)=>skillBonusParts(c,skill).reduce((total,[value])=>total+value,0);
  function resources(c) {
    const levels=classLevels(c),primary=Object.keys(levels)[0],[base,perLevel,energy]=classStats[primary]||classStats[fighter];
    const lv=totalLevel(c),gl=growthLevel(lv),others=lv-levels[primary],pGrowth=Math.max(1,gl-others);
    const staminaRule=typeof house==='function'&&house(c,'stamina');
    // Multiclasse: o 1º nível de outra especialização dá PV de nível seguinte e a energia dela (p. 47).
    let pvClass=base+(pGrowth-1)*perLevel,peClass=pGrowth*energy;
    let stamina=pGrowth*staminaPerLevel[primary];
    for(const [cls,n] of Object.entries(levels))if(cls!==primary){
      const st=classStats[cls];pvClass+=n*st[1];peClass+=n*st[2];stamina+=n*staminaPerLevel[cls];
    }
    const attrClass=Object.keys(levels).find(cls=>classStats[cls]?.[3]),defaultAttr=attrClass?classStats[attrClass][3]:null;
    const restrictedClass=primary===restricted;
    if(restrictedClass)peClass=stamina*2;
    if(!restrictedClass&&typeof house==='function'&&house(c,'doublePE'))peClass*=2;
    const rsDefense=restrictedClass ? Math.max(0,Math.min(lv,mod(c.attrs?.[c.defenseAttr||'CON']))) + [3,9,16].filter(t=>lv>=t).length : 0;
    return {
      pv:Math.max(1,pvClass+(originClan(c)==='Kamo'?gl-1+(lv>=10?mod(c.attrs?.CON):0):0)+gl*mod(c.attrs?.CON)+Number(c.pvAdjust||0)),
      pe:Math.max(0,peClass+(!restrictedClass&&originClan(c)==='Gojo'?Math.floor(lv/2):0)+(defaultAttr?mod(c.attrs?.[c.techniqueAttr||defaultAttr]):0)+Number(c.peAdjust||0)),
      stamina:staminaRule&&!restrictedClass?stamina:null,
      defense:10+mod(c.attrs?.DES)+Math.floor(lv/2)+rsDefense+Number(c.defenseAdjust||0),
      resourceLabel:restrictedClass?'Estamina':'Energia amaldiçoada'
    };
  }
  const craftRank = (c,s) => s==='Ofício' ? Math.max(skillRank(c,'Ofício'),skillRank(c,'Ofício 2')) : skillRank(c,s);
  function requirements(c,a) {
    const unmet=[], score=k=>Number(c.attrs?.[k]??10);
    // Habilidades de uma especialização usam o nível nela (p. 47); as demais, o nível de personagem.
    const own=a.className?classLevel(c,a.className):totalLevel(c);
    if (a.className && !own) unmet.push(a.className);
    else if (own<(a.level||1)) unmet.push(a.className&&isMulti(c)?'Nível '+a.level+' de '+a.className:'Nível '+a.level);
    if (a.primaryOnly&&a.className!==(classes.includes(c.className)?c.className:fighter)) unmet.push('Especialização principal');
    if (a.legendary && !(typeof legendaryActive==='function'?legendaryActive(c):c.legendary)) unmet.push('Regra opcional dos níveis 21 a 30');
    if (a.category==='Aptidão' && c.className===restricted) unmet.push('Acesso à energia amaldiçoada');
    if (a.origin && c.origin!==a.origin) unmet.push('Origem '+a.origin);
    for (const [k,v] of [...(a.attrs||[]),...(a.attrReq?[a.attrReq]:[])]) if (score(k)<v) unmet.push(attrs[k]+' '+v);
    if (a.attrAny && !a.attrAny.some(([k,v])=>score(k)>=v)) unmet.push(a.attrAny.map(([k])=>attrs[k]).join(' ou ')+' '+a.attrAny[0][1]);
    for (const s of [...(a.skills||[]),...(a.skill?[a.skill]:[])]) if (!craftRank(c,s)) unmet.push('Treinado em '+s);
    for (const s of a.masters||[]) if (craftRank(c,s)<2) unmet.push('Mestre em '+s);
    if (a.id==='tecnica-maxima'&&typeof spellAccess==='function'&&spellAccess(c)<4) unmet.push('Capacidade de conjurar feitiços de nível 4');
    if (a.skillAny && !a.skillAny.some(s=>craftRank(c,s))) unmet.push('Treinado em '+a.skillAny.join(' ou '));
    // Regra da casa "sem níveis de aptidão": os requisitos de nível de aptidão deixam de valer.
    if (!(typeof house==='function'?house(c,'noAptLevels'):c.house?.noAptLevels))
      for (const [key,value] of Object.entries({...(a.aptReq||{}),...(a.apt||{})})) if ((c.aptitudes?.[key]||0)<value) unmet.push(aptitudes[key]+' '+value);
    for (const t of a.saveReq||[]) if ((globalThis.saveRankOf?.(c,t)||0)<1) unmet.push('Treinado em '+t);
    for (const need of [].concat(a.needs||[])) if (!hasAbility(c,need)) unmet.push(abilities.find(x=>x.id===need)?.name||need);
    return unmet;
  }
  globalThis.Rules={attrs,classes,skills,abilities,aptitudes,mod,training,growthLevel,skillBonus,skillBonusParts,resources,requirements,hasAbility,craftRank,classLevels,classLevel,lifeDice,effLevel,isMulti,isRestricted,normalizeMulti,multiReq,multiPage,eligible:(c,a)=>requirements(c,a).length===0};
})();
