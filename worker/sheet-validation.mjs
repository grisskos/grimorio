import {validGearImage} from './gear-images.mjs';
import {validNotebook} from './notebook-schema.mjs';
import {validArtifact, validGearModes, validGearMods} from './artifacts.mjs';
import {validBurst,validDamageMark,validDamageRef,validDefenses,validMechanicalEffects,validMechanicalBuff,validIgnoredDefenses} from './mechanics.mjs';
const idPattern = /^[a-z0-9-]{1,64}$/i;
const portraitPattern = /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$/;
const numeric = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;

export const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
export const isPortrait = value => typeof value === 'string' && portraitPattern.test(value);
export const isThumbnail = value => isPortrait(value) && value.length <= 30000;
export const isKokusenCue = value => isRecord(value) && typeof value.id === 'string' &&
  /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value.id) && Number.isSafeInteger(value.at) && value.at > 0;
const string = value => typeof value === 'string';
const themeColor=value=>string(value)&&/^#[0-9a-f]{6}$/i.test(value);
export const isBookCover=value=>isPortrait(value)&&value.length<=96000;
const bookArt={bookCover:isBookCover,bookSymbol:value=>['wind','fire','water','lightning','blood','shadow','ice','gravity','eye','star','sword','hand','barrier','gem','spark','combat'].includes(value)};
const textUpTo = limit => value => string(value) && value.length <= limit;
const number = value => Number.isFinite(value) || (string(value) && numeric.test(value.trim()) && Number.isFinite(Number(value)));
const strings = value => Array.isArray(value) && value.every(string);
const mapping = check => value => isRecord(value) && Object.values(value).every(check);
const list = check => value => Array.isArray(value) && value.every(check);
const fields = spec => value => isRecord(value) &&
  Object.entries(spec).every(([key, check]) => value[key] == null || check(value[key]));

export const validRollOrigins=value=>Array.isArray(value)&&value.length<=300&&value.every(label=>['','Dados-base','Dados adicionais'].includes(label));
const roll = fields({name:string, expr:string, total:number, face:number, sides:number, critFrom:number,
  at:number,rollId:value=>string(value)&&idPattern.test(value),origins:validRollOrigins,
  kokusenCue:isKokusenCue,combatInitiative:value=>string(value)&&idPattern.test(value),damage:validDamageMark,burst:validBurst,ignoreDefenses:validIgnoredDefenses});
const entry = {id:string, name:string, description:string};
const rollCost = value => Number.isSafeInteger(value) && value >= 0 && value <= 100000;
const healingOverflow=value=>isRecord(value)&&Number.isInteger(value.percent)&&value.percent>=1&&value.percent<=100&&
  (value.cap==null||Number.isInteger(value.cap)&&value.cap>=0&&value.cap<=99999)&&
  (['down','up'].includes(value.round)||value.round==null&&value.percent===100);
const attack = fields({attr:string, damageAttr:string, hit:string, damage:string, effect:string, effectDice:string, reroll:number,
  baseDice:string, damageMods:string, extraDice:string, manual:value=>typeof value==='boolean', manualHit:string, manualCrit:string, peCost:rollCost,damageType:validDamageRef});
const tempHeal=value=>isRecord(value)&&textUpTo(160)(value.formula)&&!!value.formula.trim()&&
  ['','FOR','DES','CON','INT','SAB','PRE'].includes(value.attr);
const spellData = fields({...entry, level:number, attack, tempHeal, favorite:value=>typeof value==='boolean'});
const validSpellLevel=value=>number(value)&&Number.isInteger(Number(value))&&Number(value)>=0&&Number(value)<=5;
const activeSpell = value => spellData(value)&&value.kind!=='passive'&&value.variants==null;
const spell = value => spellData(value)&&
  (value.kind!=='passive'||(value.attack==null&&value.tempHeal==null&&value.variants==null&&validSpellLevel(value.level)))&&
  (value.variants==null||list(variant=>activeSpell(variant)&&string(variant.id)&&idPattern.test(variant.id)&&
    validSpellLevel(variant.level)&&Number(variant.level)>(validSpellLevel(value.level)?Number(value.level):1))(value.variants));
const domainEffect=fields({name:string,description:string});
const domain=fields({...entry, ...bookArt,themeColor, stage:value=>['incomplete','complete','barrierless'].includes(value),guaranteed:domainEffect,
  effects:value=>Array.isArray(value)&&value.length<=4&&value.every(domainEffect)});
const martialTechnique = fields({...entry, level:number, effects:strings, conditions:mapping(string), attack,
  favorite:value=>typeof value==='boolean',bookCategory:value=>['ofensiva','defensiva','mobilidade','reacao','controle','postura'].includes(value)});
const martialStyle = fields({...entry,...bookArt,basics:string, techniques:list(martialTechnique)});
const registryEventCategories=new Set(['origin','training','mission','combat','achievement','loss','awakening','revelation','personal','other']);
const registryEvent=value=>fields({period:textUpTo(140),description:textUpTo(6000),category:category=>registryEventCategories.has(category),
  session:session=>Number.isInteger(session)&&session>=0&&session<=999999})(value)&&
  string(value.id)&&idPattern.test(value.id)&&textUpTo(120)(value.title)&&Boolean(value.title.trim());
const registryEvents=value=>Array.isArray(value)&&value.length<=120&&value.every(registryEvent)&&new Set(value.map(entry=>entry.id)).size===value.length;
const registryLink=value=>fields({nature:textUpTo(90),description:textUpTo(4000),notes:textUpTo(4000),
  level:level=>Number.isInteger(level)&&level>=1&&level<=3,points:points=>Number.isInteger(points)&&points>=0&&points<=3})(value)&&
  string(value.id)&&idPattern.test(value.id)&&(value.target!=null?
    value.name==null&&value.thumb==null&&string(value.target)&&(value.kind==='player'?/^[a-f0-9]{64}$/.test(value.target):value.kind==='npc'&&idPattern.test(value.target)):
    value.kind==='npc'&&textUpTo(100)(value.name)&&Boolean(value.name.trim())&&(value.thumb==null||isThumbnail(value.thumb)));
function registryLinks(value){
  if(!Array.isArray(value)||value.length>80||!value.every(registryLink)||new Set(value.map(entry=>entry.id)).size!==value.length)return false;
  const targets=value.filter(entry=>entry.target!=null).map(entry=>entry.kind+'/'+entry.target);
  return new Set(targets).size===targets.length;
}
const encounterRound = value => string(value) && /^[a-z0-9-]{1,64}:\d{1,8}$/i.test(value);
const summonItem = fields({...entry,value:number,expr:string,template:textUpTo(60),peCost:rollCost,
  target:textUpTo(120),reach:textUpTo(60),area:textUpTo(60),duration:textUpTo(60),damageType:textUpTo(60),
  healing:value=>['','temp','recover'].includes(value)});
const summon = fields({...entry,grade:number,attrs:mapping(number),skills:strings,items:list(summonItem),
  medium:textUpTo(100),presence:value=>['reserve','field','dismissed','down','lost'].includes(value),
  depleted:value=>typeof value==='boolean',calledRound:encounterRound,paidRound:encounterRound});
const deathReason=value=>value==='damage'||value==='failures';
const deathCount=value=>Number.isInteger(value)&&value>=0&&value<=3;
const deathSaves=value=>fields({lastTurn:encounterRound,dead:deathReason})(value)&&
  deathCount(value.successes)&&deathCount(value.failures)&&((value.failures===3)===(value.dead==='failures'));
const effectShape=fields({t:string,k:string,v:value=>string(value)||number(value)});
const effect=e=>effectShape(e)&&(e.formula==null||e.v==null&&BuffFormula.valid(e.formula));
const roundCount=value=>Number.isInteger(value)&&value>=1&&value<=99;
const aptitudeRank=value=>Number.isInteger(value)&&value>=1&&value<=30;
const aptitudeExtra=value=>value===0||aptitudeRank(value);
const aptitudeBuff=value=>isRecord(value)&&string(value.id)&&idPattern.test(value.id)&&
  ['primary','second','third'].includes(value.core)&&aptitudeRank(value.rank)&&aptitudeExtra(value.extra);
const buffDefinition=fields({...entry, source:string, note:string, itemId:value=>string(value)&&idPattern.test(value), effects:list(effect),
  rounds:roundCount,roundsLeft:roundCount,aptitude:aptitudeBuff,damageType:validDamageRef,mechanical:validMechanicalBuff,defenses:validDefenses});
const aptitudeTargets=new Set(['skill','skills','save','saves','attr','defense','pvmax','pemax','rd','movement','initiative','attention','hit','damage','cd']);
function aptitudeModifiers(value){
  if(!Array.isArray(value)||value.length>12)return false;
  const seen=new Set();
  return value.every(e=>{
    if(!isRecord(e)||!aptitudeTargets.has(e.t)||!['default','add','replace'].includes(e.op))return false;
    const keyed=['skill','attr','save'].includes(e.t);
    if(keyed?(!string(e.k)||!e.k.trim()||e.k.length>100):e.k!=null)return false;
    if(e.t==='attr'&&!['FOR','DES','CON','INT','SAB','PRE'].includes(e.k))return false;
    const key=JSON.stringify([e.t,e.k||'']);
    if(seen.has(key))return false;
    seen.add(key);
    if(e.formula!=null)return e.v==null&&BuffFormula.valid(e.formula);
    if(e.t==='movement')return Number.isFinite(e.v)&&Math.abs(e.v)<10000;
    return Number.isInteger(e.v)&&Math.abs(e.v)<=(e.t==='damage'?100000:9999)||
      e.t==='damage'&&string(e.v)&&e.v.length<=40&&/^[\d\sd+\-]+$/i.test(e.v)&&/\d/.test(e.v);
  });
}
const aptitudeCost=value=>Number.isInteger(value)&&value>=0&&value<=999;
const aptitudeLevel=fields({description:textUpTo(1600),benefits:textUpTo(1600),action:textUpTo(100),conditions:textUpTo(1200),
  limitations:textUpTo(1200),activation:aptitudeCost,maintenance:aptitudeCost,outsideLimit:value=>typeof value==='boolean',modifiers:aptitudeModifiers});
function validAptitudeProgress(value){
  if(!isRecord(value)||!aptitudeRank(value.rank)||!aptitudeRank(value.max)||value.rank>value.max||!['add','replace'].includes(value.mode)||
    !Array.isArray(value.levels)||value.levels.length!==value.max||!value.levels.every(aptitudeLevel))return false;
  const extra=value.intensify;
  return extra==null||isRecord(extra)&&(extra.mode==='levels'||extra.mode==='extra'&&aptitudeRank(extra.limit)&&aptitudeModifiers(extra.modifiers));
}
const recoveryFormula=value=>string(value)&&value.length>0&&value.length<=80&&/^[\d\sd+\-]+$/i.test(value);
const consumable=fields({recovery:fields({pv:recoveryFormula,pe:recoveryFormula,stamina:recoveryFormula}),
  duration:value=>string(value)&&value.length<=160,rounds:roundCount,effects:value=>Array.isArray(value)&&value.length<=16&&value.every(effect)});
function validAbilityUses(value){
  return Array.isArray(value)&&value.length<=100&&new Set(value.map(entry=>entry?.key)).size===value.length&&value.every(entry=>
    isRecord(entry)&&textUpTo(160)(entry.key)&&entry.key.trim()&&roundCount(entry.max)&&Number.isInteger(entry.spent)&&
    entry.spent>=0&&entry.spent<=entry.max&&['short','long','manual'].includes(entry.rest)&&
    (entry.shortGain==null||entry.rest==='short'&&roundCount(entry.shortGain)&&entry.shortGain<=entry.max));
}
const journalTypes=['pv','pe','stamina','soul'];
const journalNumber=n=>Number.isFinite(n)&&n>=0;
const journalState=(value,type)=>isRecord(value)&&journalNumber(value.max)&&journalNumber(value.temp)&&
  Number.isFinite(value.current)&&(type==='pv'||value.current>=0)&&value.current<=value.max;
const fixedArray=(value,length,check)=>Array.isArray(value)&&value.length===length&&value.every(v=>v===null||check(v));
function validResourceJournal(value){
  return Array.isArray(value)&&value.length<=24&&value.every(entry=>isRecord(entry)&&string(entry.id)&&idPattern.test(entry.id)&&
    Number.isSafeInteger(entry.at)&&entry.at>0&&entry.at<=8640000000000000&&textUpTo(120)(entry.label)&&
    (entry.damage==null||textUpTo(10000)(entry.damage))&&Array.isArray(entry.changes)&&(entry.changes.length>=1||!!entry.damage)&&entry.changes.length<=4&&entry.changes.every(change=>
      isRecord(change)&&journalTypes.includes(change.type)&&['PV','PE','Estamina','Alma'].includes(change.unit)&&
      journalState(change.before,change.type)&&journalState(change.after,change.type))&&
    (entry.undo==null||isRecord(entry.undo)&&fixedArray(entry.undo.before,8,Number.isFinite)&&
      fixedArray(entry.undo.after,8,Number.isFinite)&&fixedArray(entry.undo.limits,4,journalNumber)&&
      (entry.undo.death==null||fields({before:deathSaves,after:deathSaves})(entry.undo.death))));
}
const pointState = new Set(['neutral', 'positive', 'negative']);
const relationSessionPattern = /^[a-z0-9-]{1,64}:[a-z0-9-]{1,64}$/i;
const validRelationships = value => {
  if (!Array.isArray(value)) return false;
  const ids = new Set(), targets = new Set();
  for (const relation of value) {
    if (!isRecord(relation) || !string(relation.id) || !idPattern.test(relation.id) || ids.has(relation.id) ||
        !string(relation.name) || !relation.name.trim() || relation.name.length > 72 ||
        (relation.title != null && (!string(relation.title) || relation.title.length > 60)) ||
        (relation.nickname != null && (!string(relation.nickname) || relation.nickname.length > 40)) ||
        (relation.note != null && (!string(relation.note) || relation.note.length > 240))) return false;
    if (relation.bank != null) {
      if (relation.kind !== 'npc' || !Number.isInteger(relation.bank) || relation.bank < 0 || relation.bank > 3) return false;
    } else if (relation.points == null) {
      if (!['positive', 'negative'].includes(relation.attitude) ||
          !Number.isInteger(relation.level) || relation.level < 1 || relation.level > 3) return false;
    } else if (!Array.isArray(relation.points) || relation.points.length !== 3 ||
               !relation.points.every(point => pointState.has(point))) return false;
    ids.add(relation.id);
    if (relation.kind === 'player') {
      if (!string(relation.target) || !/^[a-f0-9]{64}$/.test(relation.target) ||
          (relation.hidden != null && typeof relation.hidden !== 'boolean') ||
          relation.personal != null || relation.thumb != null || relation.rank != null || relation.spentSession != null) return false;
    } else if (relation.kind !== 'npc' ||
               (relation.target != null && (!string(relation.target) || !idPattern.test(relation.target))) ||
               (relation.personal != null && (relation.personal !== true || relation.target != null)) ||
               (relation.thumb != null && !isThumbnail(relation.thumb)) || relation.hidden != null ||
               (relation.rank != null && (!Number.isInteger(relation.rank) || Math.abs(relation.rank) > 3)) ||
               (relation.spentSession != null && (!string(relation.spentSession) || !relationSessionPattern.test(relation.spentSession)))) return false;
    if (relation.target != null) {
      const target = relation.kind + '/' + relation.target;
      if (targets.has(target)) return false;
      targets.add(target);
    }
  }
  return true;
};
const registryPublicFields={fullName:textUpTo(150),alias:textUpTo(120),age:textUpTo(64),birthDate:textUpTo(100),height:textUpTo(40),
    weight:textUpTo(40),affiliation:textUpTo(160),occupation:textUpTo(160),grade:textUpTo(100),birthPlace:textUpTo(160),
    scars:textUpTo(2000),appearance:textUpTo(6000),fears:textUpTo(6000),personality:textUpTo(6000),motivations:textUpTo(6000),
    goals:textUpTo(6000),convictions:textUpTo(6000),ideals:textUpTo(6000),flaws:textUpTo(6000),likes:textUpTo(6000),
    dislikes:textUpTo(6000),habits:textUpTo(6000),vulnerabilities:textUpTo(6000),quote:textUpTo(500),story:textUpTo(12000),
    photoFilter:value=>['bw','original','sepia'].includes(value),updatedAt:value=>Number.isSafeInteger(value)&&value>0&&value<=8640000000000000,
    events:registryEvents,links:registryLinks,status:value=>['active','training','away','missing','retired','deceased','fugitive','suspended','unknown'].includes(value)};
const registryPublicShape=fields(registryPublicFields);
const validGear=list(value=>fields({...entry, qty:number, slots:number, slotsCustom:value=>typeof value==='boolean', levels:number, crit:number, peCost:rollCost,damageType:validDamageRef,
  protection:value=>value==='ca'||value==='rd', enchant:strings, extraProps:strings, unique:list(fields({name:string,text:string})),consumable,
  gearImage:validGearImage,gearColor:themeColor,gearHistory:textUpTo(6000),gearOrigin:textUpTo(1000),favorite:value=>typeof value==='boolean',
  gearModes:validGearModes,gearMods:validGearMods})(value)&&validArtifact(value)&&
  (value.type!=='consumivel'||(Number.isInteger(value.qty)&&value.qty>=0&&value.qty<=999&&consumable(value.consumable))));
function uniqueArtifactIds(gear){
  const artifactIds=new Set(gear.filter(item=>item.type==='artifact').map(item=>item.id));
  return gear.filter(item=>artifactIds.has(item.id)).length===artifactIds.size;
}
const sheetFields = fields({
  level:number, kind:string, origin:string, className:string, notes:string, clan:string, technique:string,
  notebook:validNotebook,
  registry:value=>registryPublicShape(value)&&Object.keys(value).every(key=>Object.hasOwn(registryPublicFields,key)),
  sheetPins:value=>strings(value)&&value.length<=8&&new Set(value).size===value.length&&
    value.every(key=>/^(attack|heal|spell|ability|gear|buff|skill):[^\x00-\x1f\x7f]{1,160}$/u.test(key)),
  npcRelationSession:value=>string(value)&&idPattern.test(value),
  history:list(roll), abilities:strings, custom:list(value=>fields({...entry,level:number,category:string,progression:validAptitudeProgress,mechanicalEffects:validMechanicalEffects})(value)&&
    (value.progression==null||value.category==='Aptidão')),
  abilityFavorites:value=>strings(value)&&value.every(Boolean)&&new Set(value).size===value.length,
  skillFavorites:value=>strings(value)&&new Set(value).size===value.length&&value.every(name=>/^[^\x00-\x1f\x7f]{1,160}$/u.test(name)),
  abilityUses:validAbilityUses,resourceJournal:validResourceJournal,deathSaves,defenses:validDefenses,
  attrs:mapping(number), aptitudes:mapping(number), trained:mapping(number), saves:mapping(number),
  skillAdjust:mapping(number), saveAdjust:mapping(number), oficios:strings, originSkills:strings,
  damage:number, spent:number, soulDamage:number, soulWound:number, tempPV:number, tempPE:number,
  staminaSpent:value=>Number.isSafeInteger(value)&&value>=0,
  tempStamina:value=>Number.isSafeInteger(value)&&value>=0,
  restDiceUsed:value=>isRecord(value)&&Object.entries(value).every(([sides,count])=>
    ['8','10','12'].includes(sides)&&Number.isInteger(count)&&count>=0&&count<=30),
  soulMaxLoss:value=>Number.isSafeInteger(value)&&value>=0&&value<=100000,
  soulMaxBonus:value=>Number.isSafeInteger(value)&&value>=0&&value<=100000,
  pvAdjust:number, peAdjust:number, defenseAdjust:number, soulAdjust:number,
  multi:list(fields({cls:string, level:number})), customOrigin:fields({name:string, description:string, traits:list(fields({...entry, level:number}))}),
  secondUniform:value=>isRecord(value)&&textUpTo(100)(value.id)&&textUpTo(180)(value.ability)&&
    ['ca','rd','enchant','skills','mods','defenses'].every(k=>typeof value[k]==='boolean'),
  gear:gear=>validGear(gear)&&uniqueArtifactIds(gear),
  spells:list(spell), techniques:list(fields({...entry,...bookArt,basics:string, attr:string, themeColor, spells:list(spell),
    maximumSpell:value=>activeSpell(value)&&fields({...bookArt,themeColor})(value)})),
  domains:list(domain), attacks:list(fields({...entry, attack})), heals:list(fields({...entry, formula:string, attr:string, peCost:rollCost,temporary:value=>typeof value==='boolean',overflow:healingOverflow})),
  buffs:list(value=>buffDefinition(value)&&(value.roundsLeft==null||value.active===true&&roundCount(value.rounds)&&value.roundsLeft<=value.rounds)),
  summons:list(summon),
  martial:martialStyle, martialStyles:list(martialStyle),
  statePortraits:fields({machucado:isPortrait,almaCritica:isPortrait}), coreName:string,
  house:isRecord, ext:isRecord, picks:isRecord, choices:isRecord
});

const coreIds=new Set(['primary','second','third']);
function validCores(sheet){
  const active=sheet.coreId??'primary',bank=sheet.cores??{};
  if(!coreIds.has(active)||!isRecord(bank)||(active!=='primary'&&!bank.primary))return false;
  const classes=new Set([sheet.className]);
  for(const [id,core] of Object.entries(bank)){
    if(id===active||!coreIds.has(id)||!sheetFields(core)||!string(core.className)||
       !isRecord(core.attrs)||!strings(core.abilities)||!Array.isArray(core.custom))return false;
    if(sheet.origin==='Corpo Amaldiçoado Mutante'&&classes.has(core.className))return false;
    classes.add(core.className);
  }
  return true;
}

function safeKeys(value) {
  const pending = [[value, 0]];
  while (pending.length) {
    const [item, depth] = pending.pop();
    if (!item || typeof item !== 'object') continue;
    if (depth > 40) return false;
    for (const key of Object.keys(item)) {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') return false;
      const child = item[key];
      if (child && typeof child === 'object') pending.push([child, depth + 1]);
    }
  }
  return true;
}

export function validSheet(data) {
  if (!isRecord(data) || !safeKeys(data)) return false;
  const {sheet, portrait, summary, revision} = data;
  if (!isRecord(sheet) || !string(sheet.id) || !idPattern.test(sheet.id) ||
      !string(sheet.name) || !sheet.name.trim() || !isRecord(sheet.attrs) ||
      !Array.isArray(sheet.history) || !Array.isArray(sheet.abilities) || !Array.isArray(sheet.custom)) return false;
  if (!sheetFields(sheet) || !validCores(sheet) || (portrait != null && !isPortrait(portrait)) ||
      (sheet.relationships != null && !validRelationships(sheet.relationships)) ||
      (revision !== null && (!string(revision) || !revision.length || revision.length > 256))) return false;
  return isRecord(summary) && summary.id === sheet.id &&
    fields({
      name:string, kind:string, cls:string, energyLabel:string, level:number, ca:number,death:deathReason,
      pv:fields({value:number, max:number, temp:number}),
      pe:fields({value:number, max:number, temp:number}),
      soul:fields({value:number, max:number, temp:number}),
      stamina:fields({value:number, max:number, temp:number}),
      history:list(roll), thumb:isPortrait
    })(summary);
}
