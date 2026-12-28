export const profiles={Iniciante:'Iniciante',Intermediario:'Intermediário',Experiente:'Experiente'};
export const sizes=['Minúsculo','Pequeno','Médio','Grande','Enorme','Colossal'];
export const stats={
 bt:'Treinamento',atributos:'Pontos de atributo',limite:'Limite individual',pv:'PV máximos',pe:'PE máximos',soul:'Alma máxima',ca:'Defesa',atencao:'Atenção',iniciativa:'Iniciativa',mov:'Deslocamento (m)',rd:'RD geral',rdIrredutivel:'Piso de RD',ignorarRD:'Ignorar RD',pvPorAtaque:'PV temp. por ataque',guarda:'Guarda Inabalável',parcial:'Resistência Parcial',total:'Resistência Total',
 acerto:'Acerto',cd:'CD',danoMedio:'Dano médio',dados:'Dados de dano',alcance:'Alcance máximo (m)',area:'Área máxima (m)',cac:'Conversão CaC (dados)',
 comum:'Ações comuns',rapida:'Ações rápidas',bonus:'Ações bônus',movimento:'Ações de movimento',reacao:'Reações',
 Fortitude:'Fortitude',Reflexos:'Reflexos',Integridade:'Integridade',Vontade:'Vontade',Astucia:'Astúcia',
 quantidade:'Perícias dominadas',naoDominada:'Base de perícia',dominada:'Base dominada',dotes:'Dotes',aptidoes:'Aptidões',nivelAptidao:'Níveis de aptidão',carac:'Características',imuneCondicao:'Imunidades a condições',vantagemCondicao:'Vantagens a condições',resistencias:'Resistências',imunidades:'Imunidades',regeneracao:'Cura por regeneração',reversa:'Cura por energia reversa'
};
export const saves={Fortitude:'CON',Reflexos:'DES',Integridade:'CON',Vontade:'SAB',Astucia:'INT'};
export function indexTables(data){
 const rows=new Map(),byPage=new Map();
 for(const t of data.tabelas){
  const list=t.linhas.map(a=>Object.fromEntries(a.map((v,i)=>[t.colunas[i],v])));
  if(!byPage.has(t.pagina))byPage.set(t.pagina,[]);
  byPage.get(t.pagina).push({...t,linhas:list});
  if(t.patamar&&t.colunas[0]==='nd')for(const r of list){
   const key=t.patamar+'/'+r.nd.slice(3);
   const row=rows.get(key)||{pages:[]};row.pages.push(t.pagina);
   rows.set(key,Object.assign(row,r));
  }
 }
 return {rows,tables:[...byPage.values()].flat(),page:(n,i=0)=>byPage.get(n)?.[i]?.linhas||[]};
}
const decimal=s=>parseFloat(String(s).replace(',','.'));
const uses=(s,nd)=>{const m=s?.match(/^(?:(\d+) \+ )?1 a cada (\d+)/);return m?Number(m[1]||0)+Math.floor(nd/Number(m[2])):undefined};
export function calculate(e,book){
 const nd=Number(e.nd),t=e.tier,p=e.profile||'Intermediario',attrs=e.attrs||{},mod=k=>Rules.mod(attrs[k]);
 const row=book.rows.get(t+'/'+nd),warnings=[],ref={},final={},changes=e.changes||{},free=e.mode==='free';
 const apply=(k,v)=>{
  if(v!=null&&(k==='dados'||Number.isFinite(v)))ref[k]=v;
  const change=changes[k]||{},delta=Number(change.add||0);
  const fixed=change.value!=null&&change.value!=='';
  final[k]=fixed?(k==='dados'?change.value:+change.value):free||ref[k]==null?null:k==='dados'?ref[k]:ref[k]+delta;
  return final[k];
 };
 const guide=book.page(8,1).find(x=>x.patamar===t);
 const players=parseInt(guide?.jogadores);
 if(!row)warnings.push('Sem tabela para este patamar e ND. Preencha manualmente, sem extrapolação.');
 if(free)warnings.push('Modo livre. Preencha os valores finais. A referência serve apenas para comparação.');
 if(row){
  const level=book.page(8).find(x=>{const [lo,hi]=x.nd.match(/\d+/g).map(Number);return nd>=lo&&nd<=(hi??Infinity)});
  const bt=apply('bt',+level.bt)??+level.bt;
  const enabled=id=>!e.features?.some(f=>f.originId===id&&f.disabled);
  const jujutsu=enabled(e.origin==='Não-Feiticeiro'?'v1-p12-6':'v1-p11-89')&&['Feiticeiro Jujutsu','Usuário de Maldição','Não-Feiticeiro'].includes(e.origin)&&!e.noTraining;
  const spirit=e.origin==='Espírito Amaldiçoado',artificial=e.origin==='Corpo Amaldiçoado';
  const restricted=e.origin==='Restrito Celeste',puppet=enabled('v1-p14-18')&&e.origin==='Restrição de Corpo por Energia'&&!e.noDouble;
  const attr=mod(e.attackAttr||'FOR'),tech=mod(e.techAttr||'INT'),dex=mod('DES'),con=Number(attrs.CON??10);
  const profile=k=>row[k+p]||row[k]||(k==='cd'?row.cdIntermediarioExperiente:null);
  const bonus=s=>parseInt(s)+(/Técn/.test(s)?tech:attr)/(/\/ 2/.test(s)?2:1);
  const ap=book.page(16).find(v=>v.patamar===t).regra;
  apply('atributos',+row.atributos);apply('limite',Number(ap.match(/Limite (\d+)/)[1]));
  if(t==='Calamidade'&&nd>=25)warnings.push('Atributos · p. 45 indica '+row.atributos+' e a fórmula da p. 16 dá '+(25+nd*2+2*Number(level.bt))+'. Mantida a tabela.');
  const hp=row.pv.match(/\d+/g).map(Number),pe=Number(row.pe);
  const base=hp[0]+con*hp[1];
  apply('pv',base+(e.extraLife==='double'?base:e.extraLife==='group'?con*bt*2*Number(e.players||0):0));
  if(Number.isFinite(pe))apply('pe',pe*(puppet?2:1)+(e.reserve&&(spirit&&enabled('v1-p10-57')&&t!=='Lacaio'||artificial&&enabled('v1-p15-27'))?nd:0));
  apply('ca',parseInt(profile('defesa'))+dex);
  apply('acerto',bonus(profile('acerto')));apply('cd',bonus(profile('cd')));
  apply('danoMedio',parseInt(row.danoMedio));apply('dados',row.dados);
  apply('iniciativa',t==='Lacaio'?dex:(t==='Calamidade'?Math.min(nd,20):nd)+dex/2);
  const size=book.page(18).find(x=>x.tamanho===(e.size||'Médio'));
  apply('mov',decimal(size?.deslocamento)*decimal(row.deslocamento?.split('*')[1]||1));
  apply('quantidade',(parseInt(row.quantidade)||0)+Math.max(mod('INT'),mod('SAB'),mod('PRE'))+(jujutsu?bt:0));
  for(const k of ['naoDominada','dominada'])apply(k,parseInt(row[k]));
  const perception=final[e.perception?'dominada':'naoDominada'];
  if(perception!=null)apply('atencao',perception+mod('SAB')+({Lacaio:0,Capanga:5,Comum:10,Desafio:15,Calamidade:nd<20?15:20})[t]);
  for(const [k,a] of Object.entries(saves))apply(k,parseInt(profile('tr'))+mod(a));
  for(const k of ['rd','ignorarRD','rdIrredutivel','pvPorAtaque','imuneCondicao','vantagemCondicao','resistencias','imunidades','guarda','dotes'])apply(k,Number(row[k]));
  for(const k of ['parcial','total','aptidoes','nivelAptidao'])if(!restricted||!['aptidoes','nivelAptidao'].includes(k))apply(k,uses(row[k],nd));
  if(row.aptidoes&&!restricted)warnings.push('Aptidões · tabela de patamar a cada 2 níveis. A p. 64 diz uma por nível.');
  if(t==='Comum'&&nd>=9)warnings.push('A p. 31 supera o limite de resistências da p. 22'+(nd>=12?' e também o de imunidades':'')+'.');
  if(t==='Lacaio'&&nd===4)warnings.push('A média publicada é 7. A média matemática de 2d4+3 é 8.');
  const action=book.page(53,1).find(x=>Number(x.bt)===bt);
  if(action){apply('alcance',decimal(action.alcance));apply('area',decimal(action.area));apply('cac',parseInt(action.reducaoCaC))}
  const divisor={Comum:5,Desafio:8,Calamidade:10}[t];
  apply('comum',divisor?({Comum:1,Desafio:2,Calamidade:3})[t]+Math.floor(nd/divisor):1);
  apply('rapida',divisor?1+Math.floor(nd/(t==='Desafio'?8:10)):0);
  for(const k of ['bonus','movimento','reacao'])apply(k,1);
  apply('carac',Number(book.page(60).find(x=>x.patamar===t).quantidade.match(/\d+/)[0]));
  const regen=book.page(10).find(x=>x.patamar===t)['bt'+bt];
  if(spirit&&enabled('v1-p10-14'))apply('regeneracao',mod('CON')*Number(regen?.split('* ')[1]));
  const er=book.page(70).find(x=>x.patamar===t)['bt'+bt];
  if(!spirit&&!restricted&&er?.startsWith('Mod'))apply('reversa',mod('CON')*bt*(er.includes('1,5')?1.5:er.includes('* 2')?2:1));
  if(e.extraLife==='group'&&!Number(e.players))warnings.push('Informe o número de jogadores para calcular o acréscimo de PV.');
  if([final.cd,final.iniciativa].some(x=>x!=null&&!Number.isInteger(x)))warnings.push('Fração sem arredondamento geral explícito. Ajuste o valor final se necessário.');
 }
 for(const k in stats)if(!(k in final))apply(k,null);
 return {row,ref,final,warnings,players,difficulty:guide?.dificuldade};
}
