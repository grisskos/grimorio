/* O Escudo define as regras por campanha. Fichas antigas mantêm as regras
   locais até a campanha receber a primeira configuração. */
const houseRules=[
  ['noAptLevels','Sem níveis de aptidão','Remove as escolhas obrigatórias de aptidões e os requisitos de nível de aptidão'],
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
const legendaryActive=a=>house(a,'legendary')||Number(a?.level)>20;
function houseSettings(rules,include=()=>true){
  return houseRules.filter(([key])=>include(key)).map(([k,label,hint])=>'<label class="house-option"><input type="checkbox" name="house:'+k+'"'+
    (rules?.[k]?' checked':'')+'><span>'+label+'<small>'+hint+'</small></span></label>').join('');
}
