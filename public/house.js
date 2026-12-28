/* O Escudo define as regras por campanha. Fichas antigas mantêm as regras
   locais até a campanha receber a primeira configuração. */
const houseRules=[
  ['noAptLevels','Sem níveis de aptidão','Remove as escolhas obrigatórias e os requisitos de nível de aptidão. Libera também domínio incompleto (8), completo (12), Técnica Máxima (18) e sem barreiras (20).'],
  ['martialAll','Técnica marcial para todos','Qualquer especialização cria estilo e técnicas marciais'],
  ['kokusen','Kokusen no 20 natural','Ataques com dados-base: d12 até o nível 15, d10 a partir do 16. Um resultado menor que o treinamento concede dados extras no crítico.'],
  ['legendary','Níveis 21 a 30','Libera a progressão lendária do Guia do Narrador.'],
  ['doublePE','Dobro de PE por nível','Dobra a energia concedida pela especialização desde o 1º nível.'],
  ['lockedSoul','Alma com base fixa de 100 pontos','Bônus de habilidades lendárias somam aos 100 pontos. A barra mostra a porcentagem restante. O jogador ajusta a alma atual e o mestre ajusta o máximo.'],
  ['stamina','Pontos de Estamina','Acrescenta Estamina às demais especializações. O Restringido sempre usa sua própria Estamina. Nos níveis lendários, a Estamina segue os mesmos marcos de PV e PE.'],
  ['relationships','Relações','Libera vínculos, pontos de relação e NPCs para as fichas desta campanha.']
];
const campaignOverride=Symbol('campanha');
const legacyHouseRules=new Set(['noAptLevels','martialAll','kokusen']);
function sheetCampaign(a){
  if(a&&Object.hasOwn(a,campaignOverride))return a[campaignOverride];
  if(typeof gmEdit!=='undefined'&&gmEdit)return gmEdit.campaign;
  return typeof characterCampaigns!=='undefined'?characterCampaigns.get(a?.id):null;
}
function house(a,key){
  if(key==='stamina'&&Rules.isRestricted(a))return true;
  const campaign=sheetCampaign(a);
  if(campaign?.house)return campaign.house[key]===true;
  if(key==='legendary')return !!a?.legendary;
  return legacyHouseRules.has(key)&&!!a?.house?.[key];
}
const legendaryActive=a=>house(a,'legendary')||!sheetCampaign(a)?.house&&Number(a?.level)>20;
const techniqueUnlocks={
  incomplete:{label:'Expansão de Domínio Incompleta',aptitude:'expansao-de-dominio-incompleta',level:8},
  complete:{label:'Expansão de Domínio Completa',aptitude:'expansao-de-dominio-completa',level:12},
  barrierless:{label:'Expansão de Domínio sem Barreiras',aptitude:'expansao-de-dominio-sem-barreiras',level:20},
  maximum:{label:'Técnica Máxima',aptitude:'tecnica-maxima',level:18}
};
function techniqueUnlock(a,key){
  const rule=techniqueUnlocks[key];
  if(Rules.isRestricted(a))return {allowed:false,message:'Este recurso exige acesso à energia amaldiçoada.'};
  if(key==='maximum'&&skillRank(a,'Feitiçaria')<2)return {allowed:false,message:'A Técnica Máxima exige maestria em Feitiçaria.'};
  if(key==='maximum'&&spellAccess(a)<4)return {allowed:false,message:'A Técnica Máxima exige acesso a feitiços de nível 4.'};
  if(key==='barrierless'&&skillRank(a,'Feitiçaria')<2)return {allowed:false,message:'A expansão sem barreiras exige maestria em Feitiçaria.'};
  const ability=Rules.abilities.find(x=>x.id===rule.aptitude);
  if(Rules.hasAbility(a,rule.aptitude)&&ability&&Rules.eligible(a,ability))return {allowed:true,message:'Liberado pela aptidão correspondente.'};
  if(house(a,'noAptLevels'))return Number(a.level)>=rule.level?{allowed:true,message:'Liberado pela regra opcional da campanha.'}:
    {allowed:false,message:rule.label+': disponível a partir do nível '+rule.level+' ou pela aptidão correspondente.'};
  return {allowed:false,message:'Adquira a aptidão correspondente para desbloquear '+rule.label+'.'};
}
function houseSettings(rules,include=()=>true){
  return houseRules.filter(([key])=>include(key)).map(([k,label,hint])=>'<label class="house-option"><input type="checkbox" name="house:'+k+'"'+
    (rules?.[k]?' checked':'')+'><span>'+label+'<small>'+hint+'</small></span></label>').join('');
}
