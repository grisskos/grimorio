const rollShapes={
 4:['M60 8 112 104H8Z','M60 8V72M8 104 60 72l52 32',[60,97,17]],
 6:['M24 14H96Q106 14 106 24V96Q106 106 96 106H24Q14 106 14 96V24Q14 14 24 14Z','M30 30H90V90H30ZM16 16 30 30M104 16 90 30M104 104 90 90M16 104 30 90',[60,68,24]],
 8:['M60 6 110 60 60 114 10 60Z','M60 6 88 72H32ZM32 72 10 60M88 72 110 60M32 72 60 114 88 72',[60,60,19]],
 10:['M60 6 110 52 60 114 10 52Z','M60 6 40 64 60 76 80 64ZM40 64 10 52M80 64 110 52M60 76V114',[60,58,19]],
 12:['M60 8 111.4 45.3 91.7 105.7H28.3L8.6 45.3Z','M60 32 88.5 52.7 77.6 86.3H42.4L31.5 52.7ZM60 8V32M111.4 45.3 88.5 52.7M91.7 105.7 77.6 86.3M28.3 105.7 42.4 86.3M8.6 45.3 31.5 52.7',[60,67,19]],
 20:['M60 5 107 31 113 83 62 113 9 85 13 34Z','M60 5 36 39 13 34m23 5 49-1L60 5m25 33 22-7M36 39 9 85l21-4 32 32 29-33 22 3-28-45M30 81l6-42 49-1 6 42-61 1ZM36 39l25 49 24-50M30 81l31 7 30-8m-30 8 1 25',[60,64,19]],
 100:['M60 6 110 52 60 114 10 52Z','M60 6 40 64 60 76 80 64ZM40 64 10 52M80 64 110 52M60 76V114',[60,58,15]]
};
/* O detalhamento interpreta o registro já calculado. O total exibido vem da rolagem salva. */
const diceLog=/(?<![\p{L}\d])([+−-])?\s*(\d*)d(\d+)(?: com (vantagem|desvantagem))?\s*\[([^\]]*)\](?:\s*\+\s*explosão\s*\[([^\]]*)\])?/giu;
const activationLog=/^Kokusen:\s*d(10|12)\s*\[(\d+)\]\s*<\s*(\d+)$/i;
const costLog=/^Gasto de (\d+)\s+(PE|de estamina|Estamina)$/i;
const rollSign=n=>n<0?'−'+Math.abs(n):'+'+n;
const faceValue=h=>Number.isInteger(Number(h?.face))&&Number(h.face)>0?Number(h.face):null;
const rollSides=h=>Number(h?.sides)||(!h?.sides&&/^\s*\d+d20(?:\s+com (?:vantagem|desvantagem))?\s*\[/i.test(h?.expr||'')?20:0);
function rollTone(h){
  const face=faceValue(h);
  if(!face||rollSides(h)!==20)return '';
  if(face===20)return h.kokusen===true?'kokusen':'crit';
  if(face===1)return 'fumble';
  if(h.critFrom&&face>=h.critFrom)return 'critrange';
  return '';
}
// A sequência oficial de Raio Negro já veio resolvida pelo motor de inimigos.
const displayTone=h=>h.kokusen===true&&h.kokusenCue&&h.actor?'kokusen':rollTone(h);
const rollToneText={crit:'Acerto crítico',fumble:'Falha crítica',critrange:'Margem de crítico',kokusen:'KOKUSEN'};
const rollStyle=tone=>tone==='critrange'?'crit':tone;
function identifyRoll(result){
  return result.rollId&&result.at?result:{...result,rollId:result.rollId||uid(),at:result.at||Date.now()};
}

function recordedFaces(list,sides){
  const values=list.split(',').map(raw=>{
    const match=/^(\d+)(?:\s*→\s*(\d+))?$/.exec(raw.trim());
    if(!match)return null;
    const before=Number(match[1]),value=match[2]?Number(match[2]):before;
    return before>=1&&before<=sides&&value>=1&&value<=sides?{value,from:match[2]?before:null}:null;
  });
  return values.every(Boolean)?values:null;
}

function makeDiceGroup(match,origin){
  const [,sign,count,sides,mode,list,explosions]=match;
  const faces=recordedFaces(list,Number(sides)),extra=explosions?recordedFaces(explosions,Number(sides)):[];
  if(!faces||!extra||faces.length!==Number(count||1)||!Number(sides))return null;
  const direction=sign==='−'||sign==='-'?-1:1;
  const choose=mode==='vantagem'?Math.max:Math.min;
  const selected=mode?faces.reduce((value,face)=>choose(value,face.value),faces[0].value):null;
  // No empate, os valores são conhecidos, mas o registro não identifica uma posição descartada.
  const tied=mode&&faces.filter(d=>d.value===selected).length>1;
  const subtotal=(mode?selected:faces.reduce((sum,d)=>sum+d.value,0))+extra.reduce((sum,d)=>sum+d.value,0);
  return {sides:Number(sides),mode,origin,direction,faces,extra,selected,tied,subtotal:direction*subtotal};
}

function readRollRemainder(text,details){
  let value=text.trim();
  const note=/^(\([^()]+\))\s*(.*)$/.exec(value);
  if(note){details.notes.push(note[1]);value=note[2]}
  if(!value)return;
  const terms=value.split(/\s+(?=[+\-−]\s*\d)/).map(part=>{
    const match=/^([+\-−])?\s*(\d+)(?:\s+([\p{L}][^()[\]<>→]*))?$/u.exec(part);
    if(!match||!match[1]&&match[3])return null;
    const [,sign,num,label='']=match;
    return {value:Number(num)*(sign==='-'||sign==='−'?-1:1),label:label.trim()};
  });
  if(terms.every(Boolean))details.mods.push(...terms);
  else details.notes.push(value);
}

function groupRecordedDice(dice,h){
  const grouped=[],byType=new Map(),primary=dice[0];
  if(primary&&primary.sides===rollSides(h)&&!primary.activation&&
     (primary.mode||primary.faces.length===1)&&primary.faces.some(d=>d.value===faceValue(h)))primary.primary=true;
  for(const group of dice){
    if(group.primary||group.mode||group.activation){grouped.push(group);continue}
    const key=JSON.stringify([group.sides,group.origin,group.direction]),existing=byType.get(key);
    if(existing){
      existing.faces=existing.faces.concat(group.faces);
      existing.extra=existing.extra.concat(group.extra);
      existing.subtotal+=group.subtotal;
    }else{byType.set(key,group);grouped.push(group)}
  }
  return grouped;
}

function rollBreakdown(h){
  const details={dice:[],mods:[],costs:[],notes:[]};
  let groupIndex=0;
  for(const text of String(h?.expr??'').split(/\s+·\s+/)){
    const section=text.trim(),cost=costLog.exec(section),activation=activationLog.exec(section);
    if(!section)continue;
    if(cost){details.costs.push({amount:Number(cost[1]),unit:cost[2]});continue}
    if(activation){
      const [,sides,face,threshold]=activation.map(Number);
      const faces=recordedFaces(String(face),sides);
      if(faces)details.dice.push({sides,origin:'Teste de Kokusen',direction:1,faces,extra:[],subtotal:null,
        threshold,activation:true,kokusen:rollTone(h)==='kokusen'&&face<threshold});
      else details.notes.push(section);
      continue;
    }
    const matches=[...section.matchAll(diceLog)];
    if(!matches.length){readRollRemainder(section,details);continue}
    let end=0,origin='';
    for(const match of matches){
      const before=section.slice(end,match.index).trim();
      if(end===0&&/^[^\d+\-−[\]<(].*$/.test(before))origin=before.replace(/:\s*$/,'');
      else readRollRemainder(before,details);
      const group=makeDiceGroup(match,h.origins?.[groupIndex++]||origin);
      if(group)details.dice.push(group);
      else details.notes.push(match[0].trim());
      end=match.index+match[0].length;
    }
    readRollRemainder(section.slice(end),details);
  }
  details.dice=groupRecordedDice(details.dice,h);
  return details;
}

function compactRollText(details){
  const {dice,mods,costs,notes}=details,group=dice[0];
  if(dice.length===1&&!group.mode&&!group.threshold&&!group.origin&&!group.extra.length&&
     group.faces.every(d=>d.from===null)&&group.faces.length<=2&&
     !costs.length&&!notes.length&&mods.length<=1){
    const mod=mods[0];
    return (group.direction<0?'−':'')+group.faces.length+'d'+group.sides+
      (mod?.value?' '+(mod.value<0?'−':'+')+' '+Math.abs(mod.value):'');
  }
  const count=dice.reduce((sum,g)=>sum+g.faces.length+g.extra.length,0);
  return [count?count+(count===1?' dado':' dados'):'',mods.length?mods.length+(mods.length===1?' modificador':' modificadores'):'',
    ...costs.map(cost=>cost.amount+' '+cost.unit)].filter(Boolean).join(' · ');
}

const rollCracks='<path class="die-cracks" d="M59 6l6 14-13 8 7 13-8 11m14-32 13 6 8-4M9 67l18-7 11 9-1 11 12 4-3 18m-9-22-11 1-5 8m90-26-15 7-7-7-8 5m15 2 4 13-4 6"/>';
const flashBolts='M4 17l13 8-4 12 19 9-4 13 22 10M134 9l-16 16 6 9-15 16 5 10-16 14M6 104l22-7 9 10 18-8 9 11 17-9m65-6-20-2-5-12-18 3';
const rollLightning='<svg class="roll-lightning" viewBox="0 0 148 122" aria-hidden="true"><path class="bolt-edge" d="'+flashBolts+'"/><path class="bolt-ink" d="'+flashBolts+'"/></svg>';

function rollFace(h,details,tone){
  const activation=details.dice.find(group=>group.kokusen);
  if(tone==='kokusen'&&activation)return {sides:activation.sides,face:activation.faces[0].value};
  if(h.poolRoll&&details.dice.length){const first=details.dice[0];return {sides:first.sides,face:first.faces[0]?.value}}
  return {sides:rollSides(h),face:faceValue(h)};
}
function rollDie(sides,face,style,large=false){
  const [outer,inner,[x,y,fs]]=rollShapes[sides]||rollShapes[20];
  const textY=sides===4?86:y,textSize=sides===4?(large?22:26):Math.max(fs,large?24:31);
  const gradient=style==='kokusen'?'storm':style==='crit'?'gold':'';
  // Prefixado e único por SVG, inclusive quando a mesma rolagem aparece em dois históricos.
  const paint=gradient?'roll-die-'+(++rollDieSequence):'';
  const colors=gradient==='storm'?['#FF5365','#ED1834','#9B0019']:['#FFE5A0','#D4AA50','#A97A24'];
  const fill=paint?' style="fill:url(#'+paint+')"':'';
  const defs=paint?'<defs><linearGradient id="'+paint+'" x2="85%" y2="100%">'+colors.map((color,i)=>
    '<stop offset="'+[0,.52,1][i]+'" stop-color="'+color+'"/>').join('')+'</linearGradient></defs>':'';
  return '<span class="roll-emblem'+(large?' roll-emblem-large':'')+'" aria-hidden="true">'+(style==='kokusen'?rollLightning:'')+
    '<svg class="dice-mark" viewBox="0 0 120 120">'+defs+'<path class="die-shell" d="'+outer+'"'+fill+'/>'+
    '<path class="die-facets" d="'+inner+'"/>'+(style==='kokusen'?rollCracks:'')+
    (face!=null?'<text class="die-reading" x="'+x+'" y="'+textY+'" font-size="'+textSize+
      '" text-anchor="middle" dominant-baseline="middle">'+esc(face)+'</text>':'')+'</svg></span>';
}
let rollDieSequence=0;

function rollMeta(h,actor){
  const timestamp=Number(h.at),date=timestamp>0?new Date(timestamp):null;
  const time=date&&Number.isFinite(date.getTime())?'<time datetime="'+date.toISOString()+'" title="'+
    esc(date.toLocaleString('pt-BR'))+'">'+esc(date.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}))+'</time>':'';
  return [(h.actor||actor)?'<span>'+esc(h.actor||actor)+'</span>':'',time,h.visibility?'<span>'+esc(h.visibility)+'</span>':''].filter(Boolean).join('<span aria-hidden="true">·</span>');
}

function diceGroupHtml(group,h,tone){
  const kept=group.selected,primary=group.sides===rollSides(h)&&group.faces.some(d=>d.value===faceValue(h));
  const pickTone=group.kokusen?'kokusen':tone!=='kokusen'&&!group.activation&&group.primary&&primary?tone:'';
  const chips=group.faces.map(d=>{
    const discarded=group.mode&&!group.tied&&d.value!==kept;
    const annotated=pickTone&&(!group.mode||!discarded&&!group.tied)&&d.value===(group.kokusen?group.faces[0].value:faceValue(h));
    const label=discarded?'Descartado pela '+group.mode:d.from!=null?'Rerrolado: '+d.from+' para '+d.value:'';
    return '<span class="roll-chip'+(discarded?' discarded':'')+(annotated?' roll-'+rollStyle(pickTone):'')+'"'+
      (label?' aria-label="'+esc(label)+'" title="'+esc(label)+'"':'')+'>'+
      (d.from!=null?'<s>'+esc(d.from)+'</s><span aria-hidden="true">→</span>':'')+esc(d.value)+'</span>';
  }).join('')+group.extra.map(d=>'<span class="roll-chip explosion" title="Explosão"><span aria-hidden="true">+</span>'+
    '<span class="sr-only">Explosão </span>'+esc(d.value)+'</span>').join('');
  const descriptor=[group.origin,group.mode,group.tied?'empate · um dado contado':''].filter(Boolean).map(esc).join(' · ');
  return '<div class="roll-dice-group"><div class="roll-group-label"><strong>'+group.faces.length+'d'+group.sides+'</strong>'+
    (descriptor?'<small>'+descriptor+'</small>':'')+
    (group.threshold?'<small>Precisa tirar menos de '+esc(group.threshold)+'</small>':'')+
    (group.subtotal==null?'':'<b aria-label="Subtotal '+esc(group.subtotal)+'">'+esc(rollSign(group.subtotal))+'</b>')+
    '</div><div class="roll-chips">'+chips+'</div></div>';
}

function rollDetailHtml(h,details,tone){
  return '<div class="roll-details">'+
    (details.dice.length?'<div class="roll-detail-heading">Dados</div>'+details.dice.map(group=>diceGroupHtml(group,h,tone)).join(''):
      faceValue(h)?'<p class="roll-notes">Face registrada '+esc(faceValue(h))+'</p>':'')+
    (details.mods.length?'<div class="roll-detail-heading">Modificadores</div><ul class="roll-mods">'+details.mods.map(mod=>
      '<li><span>'+esc(mod.label||'Modificador')+'</span><b>'+esc(rollSign(mod.value))+'</b></li>').join('')+'</ul>':'')+
    (details.costs.length?'<div class="roll-detail-heading">Recursos</div><ul class="roll-mods">'+details.costs.map(cost=>
      '<li><span>Gasto</span><b>'+esc(cost.amount+' '+cost.unit)+'</b></li>').join('')+'</ul>':'')+
    (details.notes.length?'<p class="roll-notes">'+details.notes.map(esc).join(' · ')+'</p>':'')+
    (h.burst?'<div class="roll-detail-heading">'+(h.burst.bonus?'Explosão Máxima':'Explosão Encadeada')+'</div>'+
      '<p class="roll-notes">Dano original '+esc(h.burst.original)+(h.burst.bonus?' · bônus +'+esc(h.burst.bonus):'')+'</p>'+
      '<div class="roll-chips">'+h.burst.extra.map(d=>'<span class="roll-chip explosion" title="Dado adicional de explosão">d'+esc(d.sides)+' · '+esc(d.value)+'</span>').join('')+'</div>':'')+
    '<div class="roll-final"><span>Total</span><b>'+esc(h.total)+'</b></div></div>';
}

function rollTotalSize(total){
  const length=String(total??'').length;
  return length>=11?' roll-total-extended':length>=7?' roll-total-long':'';
}
function rollCardHtml(roll,key,actor){
  const tone=displayTone(roll)||(roll.kokusen===true?'kokusen':''),details=rollBreakdown(roll),{sides,face}=rollFace(roll,details,tone);
  const style=rollStyle(tone);
  const meta=rollMeta(roll,actor),brief=compactRollText(details)||(String(roll.expr??'').trim()?'Ver registro':'');
  const name=String(roll.name||''),action=/^(Acerto|Dano|Cura|Iniciativa)\b/i.exec(name)?.[1];
  const kind=roll.damage?'Dano':roll.free?'Rolagem livre':roll.combatInitiative?'Iniciativa':action||(rollSides(roll)===20?'Teste':'');
  return '<details class="roll-entry'+(style?' roll-'+style:'')+'" data-roll-key="'+esc(key)+'"><summary>'+
    rollDie(sides,face,style)+(face!=null?'<span class="sr-only">Dado '+esc(face)+'</span>':'')+
    '<span class="roll-entry-info">'+(meta?'<small class="roll-entry-meta">'+meta+'</small>':'')+
    '<strong class="roll-entry-name">'+esc(roll.name)+'</strong>'+
    (roll.damage?damageBadge(roll.damage):'')+
    (kind&&!name.toLocaleLowerCase('pt-BR').includes(kind.toLocaleLowerCase('pt-BR'))?'<small class="roll-entry-kind">'+kind+'</small>':'')+
    (brief?'<small class="roll-entry-brief">'+esc(brief)+'</small>':'')+
    (tone?'<small class="roll-entry-label">'+rollToneText[tone]+'</small>':'')+
    '</span><b class="roll-entry-total'+rollTotalSize(roll.total)+'">'+esc(roll.total)+'</b><span class="roll-chevron" aria-hidden="true"></span></summary>'+
    rollDetailHtml(roll,details,tone)+'</details>';
}

function rollEntries(rolls,actor){
  const repeats=new Map();
  return rolls.filter(Boolean).map(roll=>{
    const fingerprint=JSON.stringify([actor,roll.id,roll.rollId,roll.at,roll.actor,roll.name,roll.expr,roll.total,
      roll.face,roll.sides,roll.critFrom,roll.kokusen,roll.visibility,roll.origins,roll.damage,roll.burst]);
    const base=roll.rollId?'local/'+roll.rollId:roll.id?'mesa/'+roll.id+'/'+roll.at:'legado/'+fingerprint;
    const occurrence=repeats.get(base)||0;
    repeats.set(base,occurrence+1);
    return {roll,actor,key:base+'/'+occurrence,fingerprint};
  });
}

const rollCardVersions=new WeakMap();
const emptySheetRolls='<p class="empty">Role um dado ou faça um teste para registrar o primeiro resultado.</p>';
const emptyMasterRolls='<p class="empty">Seus resultados aparecem aqui durante esta visita.</p>';
const emptyGmCardRolls='<p class="empty">Nenhuma rolagem registrada.</p>';
function rollHistoryHtml(rolls,actor,emptyHtml){
  return rollEntries(rolls,actor).map(({roll,key})=>rollCardHtml(roll,key,actor)).join('')||emptyHtml;
}
function rememberRollHistory(host,rolls,actor){
  const entries=new Map(rollEntries(rolls,actor).map(({key,fingerprint})=>[key,fingerprint]));
  for(const card of host?.querySelectorAll?.('[data-roll-key]')||[]){
    const fingerprint=entries.get(card.dataset.rollKey);
    if(fingerprint)rollCardVersions.set(card,fingerprint);
  }
}
const recentSheetRolls=a=>a.history.filter(Boolean).slice(0,5);
const sheetRollScope=a=>JSON.stringify([gmEdit?.key||'',a.id]);
function rollHistory(a,keepList=false,embedded=false){
  const list='<div id="sheet-roll-history" class="roll-history-list" tabindex="0" role="region" aria-label="Minhas rolagens" data-roll-scope="'+esc(sheetRollScope(a))+'">'+
    (keepList?'':rollHistoryHtml(recentSheetRolls(a),a.name,emptySheetRolls))+'</div>';
  return embedded?list:panel(title('clock','Últimas rolagens')+list,'historypanel');
}
function paintRollHistory(host,rolls,actor,emptyHtml){
  if(!host)return;
  const entries=rollEntries(rolls,actor);
  if(!entries.length){
    if(host.innerHTML!==emptyHtml)host.innerHTML=emptyHtml;
    return;
  }
  const old=new Map([...host.children].map(card=>[card.dataset.rollKey,card]));
  let cursor=host.firstElementChild;
  for(const {roll,key,fingerprint} of entries){
    const previous=old.get(key);
    let card=previous;
    if(!card||rollCardVersions.get(card)!==fingerprint){
      const template=document.createElement('template');
      template.innerHTML=rollCardHtml(roll,key,actor);
      card=template.content.firstElementChild;
      rollCardVersions.set(card,fingerprint);
      if(previous){
        card.open=previous.open;
        const focused=previous.querySelector('summary')===document.activeElement;
        if(cursor===previous)cursor=card;
        previous.replaceWith(card);
        if(focused)card.querySelector('summary').focus({preventScroll:true});
      }
    }
    if(card!==cursor)host.insertBefore(card,cursor);
    cursor=card.nextElementSibling;
    old.delete(key);
  }
  for(const card of old.values())card.remove();
}

let rollDismissTimer;
const animatedKokusen=new Set();
function showRoll(a,h){
  const card=$('#rollcard'),tone=displayTone(h),details=rollBreakdown(h),{sides,face}=rollFace(h,details,tone);
  const style=rollStyle(tone);
  const activation=h.kokusenCue?.id||h.rollId;
  const repeat=tone==='kokusen'&&activation&&animatedKokusen.has(activation);
  if(tone==='kokusen'&&activation)animatedKokusen.add(activation);
  clearTimeout(rollDismissTimer);
  card.hidden=false;card.className='';
  void card.offsetWidth;
  card.innerHTML=button('dismissroll',icon('x'),'dismiss','','Fechar resultado')+
    (a?'<div class="rollwho">'+esc(a.name)+' rolou</div>':'')+
    '<h3>'+esc(h.name)+'</h3><div class="rollface">'+rollDie(sides,face,style,true)+
    '<strong class="rollnum'+rollTotalSize(h.total)+'" aria-hidden="true">'+esc(h.total)+'</strong></div>'+
    (tone?'<div class="rolltag">'+rollToneText[tone]+'</div>':'')+
    '<div class="formula">'+esc(h.expr)+'</div><span class="sr-only">Total '+esc(h.total)+'</span>';
  card.className=(style?'roll-'+style:'')+(repeat?'':' roll-live');
  rollDismissTimer=setTimeout(()=>card.hidden=true,tone?11000:8000);
}
$('#rollcard').addEventListener('mouseenter',()=>clearTimeout(rollDismissTimer));
$('#rollcard').addEventListener('mouseleave',()=>{clearTimeout(rollDismissTimer);rollDismissTimer=setTimeout(()=>$('#rollcard').hidden=true,4000)});
