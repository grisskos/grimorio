import {section,grid,esc,field,btn,check,notify} from './ui.mjs';
import {calculate,stats,saves} from './motor.mjs';

export const textLists={gear:'Equipamentos',techniques:'Técnicas e domínios',special:'Características e aptidões',protections:'Resistências, imunidades e vulnerabilidades'};
export function skillList(book){
 return book.page(21).map(({pericia,atributo},i)=>({name:pericia,key:'s'+i,attr:Object.keys(Rules.attrs).find(k=>Rules.attrs[k]===atributo)}));
}
export function extraFields(e,book){
 return section('Perícias · p. 21',grid(skillList(book).filter(x=>x.name!=='Percepção').map(x=>check('skill.'+x.key,x.name+' · '+x.attr,e.skills?.includes(x.key))).join(''))+'<p>Marque as perícias dominadas. Percepção é definida em Criação e atributos.</p>')+
 section('Equipamento e técnicas',grid(Object.entries(textLists).map(([k,v])=>field(k,v,e[k],'area')).join('')));
}
const sign=n=>n>0?'+'+n:String(n);
const roll=(label,n)=>n==null?'':btn('roll',esc(label)+' '+icon('dice')+' <b>'+esc(sign(n))+'</b>',label+'|'+n);
export function dice(sides){
 const d=new Uint32Array(1),max=Math.floor(4294967296/sides)*sides;
 do{crypto.getRandomValues(d)}while(d[0]>=max);
 return d[0]%sides+1;
}
export function record(s,name,result,extras={}){
 const h={name,at:Date.now(),rollId:crypto.randomUUID(),total:result.total,expr:result.parts.join(' '),face:result.face??0,sides:result.face?20:0,...extras};
 s.history=[h,...s.history].slice(0,15);
 return h;
}
export function startState(v){
 return {pv:v.pv,pe:v.pe,soul:v.soul,temp:0,round:1,conditions:'',history:[]};
}
export function resource(s,k,amount,max){
 if(!Number.isFinite(amount)||max==null)throw Error('Recurso indisponível.');
 if(k==='pv'&&amount<0){
  const spent=Math.min(s.temp,-amount);
  amount+=spent;s.temp-=spent;
 }
 s[k]=Math.min(max,Math.max(k==='pv'?-Number.MAX_SAFE_INTEGER:0,s[k]+amount));
}
export function skillBonus(e,v,x){
 const trained=x.name==='Percepção'?e.perception:e.skills?.includes(x.key);
 const base=v[trained?'dominada':'naoDominada'];
 return {trained,value:base==null?null:base+Rules.mod(e.attrs?.[x.attr])};
}
export function sheet(e,book,extras=''){
 const {final:v,warnings}=calculate(e,book);
 const ordered=['pv','pe','soul','ca','atencao','mov','rd','bt','acerto','cd','dados'];
 const cells=keys=>keys.filter(k=>v[k]!=null).map(k=>'<div><span>'+stats[k]+'</span><b>'+esc(v[k])+'</b></div>').join('');
 return '<div class="indicators">'+cells(ordered)+'</div>'+
 '<div class="row tests">'+roll('Iniciativa',v.iniciativa)+Object.keys(saves).map(k=>roll(stats[k],v[k])).join('')+'</div>'+
 extras+
 '<div class="attributes">'+Object.keys(Rules.attrs).map(k=>roll(k,Rules.mod(e.attrs?.[k])).replace(esc(k)+' ',k+' '+esc(e.attrs?.[k]??10)+' ')).join('')+'</div>'+
 section('Perícias','<div class="row tests">'+skillList(book).map(x=>{
  const {trained,value}=skillBonus(e,v,x);
  return roll(x.name+(trained?' · D':''),value);
 }).join('')+'</div>')+
 Object.entries(textLists).filter(([k])=>e[k]).map(([k,label])=>section(label,'<p class="prose">'+esc(e[k])+'</p>',true)).join('')+
 section('Parâmetros e referências','<div class="indicators">'+cells(Object.keys(stats).filter(k=>!ordered.includes(k)))+'</div>'+warnings.map(w=>'<p>'+esc(w)+'</p>').join(''));
}
