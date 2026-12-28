import {field,grid,esc,section,request} from './ui.mjs';
import {instanceUrl} from './encontros.mjs';

const sum=(rows,fn)=>rows.reduce((n,x)=>n+fn(x),0);
const expected=terms=>sum(terms,t=>t.direction*(t.sides?t.count*(t.sides+1)/2:t.value));
function playerAttack(p,i){
 const cfg=p.attacks[i]?.cfg;
 if(!cfg)return {};
 try{
  const {base,extra,mods}=attackPools(cfg);
  const damage=expected([...base,...extra,...mods,...readTerms(cfg.effectDice)])+(!cfg.manual&&cfg.damageAttr?Rules.mod(p.attrs?.[cfg.damageAttr]):0);
  const hit=cfg.manual?expected(readTerms(cfg.manualHit||'1d20'))-10.5:
   sum(attackHitParts(p,cfg,false,{attrs:p.attrs||{}},0),a=>a[0])+expected(readTerms(cfg.hit));
  return {damage,hit};
 }catch{return {}}
}
function player(p){
 let heal='';
 try{if(p.heal)heal=expected(readTerms(p.heal.formula))+(p.heal.attr?Rules.mod(p.attrs?.[p.heal.attr]):0)}catch{}
 return {name:p.name,level:p.level,side:'party',hp:p.pv?.value,temp:p.pv?.temp,ca:p.ca,attacks:1,actions:1,heal,raw:p,...playerAttack(p,0)};
}
function enemy(x){
 const r=x.estimate||{};
 return {name:x.name,level:x.nd,side:x.stance==='ally'?'party':x.stance==='neutral'?'skip':'enemy',hp:x.pv,temp:x.temp,ca:x.ca,hit:r.acerto,damage:r.danoMedio,rd:r.rd,
  attacks:r.comum,actions:r.comum==null?'':r.comum+(r.rapida||0)+(r.reacao||0)+(r.bonus||0),tier:x.tier,enemy:true};
}
const complete=x=>x!==''&&x!=null&&Number.isFinite(Number(x));
const n=x=>Number(x)||0;
export function estimate(rows){
 const side=k=>rows.filter(x=>x.side===k&&n(x.hp)>0);
 const party=side('party'),enemies=side('enemy');
 if(!party.length||!enemies.length)return null;
 function evaluate(src,dst){
  let dpr=0,hits=0,attempts=0;
  for(const a of src)for(const b of dst){
   if(![a.hit,a.damage,a.attacks,b.ca].every(complete))return null;
   const chance=Math.min(1,Math.max(0,(21-Math.ceil(n(b.ca)-n(a.hit)))/20));
   const trials=n(a.attacks)/dst.length;
   hits+=chance*trials;attempts+=trials;
   dpr+=chance*trials*Math.max(0,n(a.damage)-n(b.rd));
  }
  const hp=sum(dst,b=>n(b.hp)+n(b.temp));
  const net=dpr-sum(dst,b=>n(b.heal)+n(b.ward));
  return {chance:attempts?hits/attempts:0,dpr,rounds:net>0?hp/net:Infinity,actions:sum(src,a=>n(a.actions))};
 }
 const offense=evaluate(party,enemies),pressure=evaluate(enemies,party);
 if(!offense||!pressure)return null;
 return {offense,pressure,difference:offense.actions-pressure.actions,rounds:Math.min(offense.rounds,pressure.rounds)};
}
export async function assessment(table,instances,book){
 const people=[];let offset=0;
 do{
  const r=await request(instanceUrl(table)+'&assessment=1&offset='+offset);
  people.push(...r.players);offset=r.next;
 }while(offset!=null);
 const rows=[...people.map(player),...instances.map(enemy)],box=$('#estimate');
 const names={hp:'PV atuais',temp:'PV temporários',ca:'Defesa',hit:'Acerto',damage:'Dano médio',rd:'RD efetiva',attacks:'Ataques / rodada',actions:'Ações / rodada',heal:'Cura / rodada',ward:'Proteção / rodada'};
 const options={party:'Grupo',enemy:'Ameaças',skip:'Fora da análise'};
 const levels=people.map(p=>p.level).join(', ');
 const panel=(r,i)=>section(r.name+' · '+(r.enemy?'ND ':'Nível ')+(r.level??'—'),grid(
  field('side','Lado',r.side,options)+
  (r.raw?.attacks.length?field('attack','Ataque usado',0,Object.fromEntries(r.raw.attacks.map((a,k)=>[k,a.name]))):'')+
  Object.entries(names).map(([k,t])=>field(k,t,r[k]??'','number','step="any" placeholder="Não informado"'+(k==='hit'?'':' min="0"'))).join('')));
 box.innerHTML='<article><h2>Referência do livro · p. 8</h2><p>'+people.length+(people.length===1?' ficha na campanha · nível ':' fichas na campanha · níveis ')+esc(levels||'indisponíveis')+'</p>'+
 instances.map(i=>{
  const line=book.page(8,1).find(r=>r.patamar===i.tier),n=parseInt(line?.jogadores);
  return '<p><b>'+esc(i.name)+'</b> · '+esc(line?line.dificuldade+' · '+n+' jogador(es) de nível '+i.nd+' · '+(n===people.length?'grupo previsto':n>people.length?'+1 passo':'−1 passo'):'Patamar livre')+'</p>';
 }).join('')+
 '<h2>Simulação local</h2><p>Estimativa por d20 + acerto ≥ Defesa, com alvos uniformes e dano médio após RD. Ações ofensivas e cura são hipóteses editáveis. A primeira arma usa os atributos básicos. Sem críticos, bônus temporários, fases futuras ou garantias de duração.</p>'+
 '<div id="forecast" aria-live="polite"></div><p>Ajuste os lados, a cura e as defesas abaixo. Campos opcionais vazios valem zero. Nenhum ajuste altera a ficha.</p>'+
 rows.map((r,i)=>'<div data-row="'+i+'">'+panel(r,i)+'</div>').join('')+'</article>';
 const fmt=x=>Number.isFinite(x)?x.toLocaleString('pt-BR',{maximumFractionDigits:1}):'sem limite estimável';
 function render(){
  const result=estimate(rows);
  const html=(t,x)=>'<p><b>'+t+'</b> · '+fmt(100*x.chance)+'% de acerto · '+fmt(x.dpr)+' dano/rodada · alvo resiste '+fmt(x.rounds)+' rodadas</p>';
  $('#forecast').innerHTML=result?html('Grupo',result.offense)+html('Ameaças',result.pressure)+'<b>Duração até um lado cair · '+fmt(result.rounds)+' rodadas · diferença de ações do grupo '+fmt(result.difference)+'</b>':'Inclua ao menos um participante vivo por lado e informe Defesa, acerto, dano e ataques de todos.';
 }
 box.oninput=({target:f})=>{
  const block=f.closest('[data-row]'),r=rows[+block.dataset.row];
  if(f.name==='attack'){
   const a=playerAttack(r.raw,Number(f.value));
   for(const k of ['hit','damage'])r[k]=block.querySelector('[name='+k+']').value=a[k]??'';
  }else r[f.name]=f.value;
  render();
 };
 render();
}
