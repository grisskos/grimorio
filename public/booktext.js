/* Textos do livro: o jogador carrega o PDF do próprio Livro de Regras (e do Guia do Narrador) e a ficha passa a mostrar
   o texto completo de cada habilidade, com a página. A leitura acontece só neste navegador, com pdf.js; o app não traz
   nenhum texto do livro embutido. Os textos ficam guardados no navegador (localStorage). */
const BOOK_KEY='grimorio-textos-livro',PDFJS='https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/legacy/build/';
let bookStore=null,bookBusy=null;
function bookData(){
  if(!bookStore){try{bookStore=JSON.parse(localStorage.getItem(BOOK_KEY))}catch{}bookStore??={};bookStore.books??={};bookStore.texts??={};bookStore.sources??={};bookStore.manual??={}}
  return bookStore;
}
// As melhorias repetidas do Guia remetem ao mesmo verbete da primeira aquisição.
const bookSharedSource={
  'melhoria-de-alma-2':'melhoria-de-alma','melhoria-de-classe-de-armadura-2':'melhoria-de-classe-de-armadura',
  'melhoria-de-classe-de-dificuldade-2':'melhoria-de-classe-de-dificuldade','melhoria-de-energia-2':'melhoria-de-energia',
  'melhoria-de-vida-2':'melhoria-de-vida','melhoria-de-vida-3':'melhoria-de-vida'
};
function bookTextKey(x){return x.textId||bookSharedSource[x.id]||x.id||x.favoriteId||('origem:'+x.name)}
function bookEntry(key,legacy=''){
  const data=bookData(),actual=Object.hasOwn(data.texts,key)?key:legacy;
  if(Object.hasOwn(data.manual,key))return {text:data.manual[key],status:'manual'};
  if(Object.hasOwn(data.sources,key)&&['ambiguous','incomplete'].includes(data.sources[key].status))return {...data.sources[key],text:data.texts[key]||''};
  if(actual&&Object.hasOwn(data.texts,actual))return {...data.sources[actual],status:data.sources[actual]?.status||'legacy',text:data.texts[actual]};
  return {status:'missing',text:''};
}
function bookAbilityEntry(x){
  if(x.custom||x.originCustom||x.category==='Personalizada'||!x.page)return {status:'custom',text:''};
  return bookEntry(bookTextKey(x),x.category==='Origem'?'origem:'+x.name:bookSharedSource[x.id]?x.id:'');
}
function bookFull(x){const entry=bookAbilityEntry(x);return ['manual','complete'].includes(entry.status)?entry.text:''}
function bookNotice(x){
  const entry=bookAbilityEntry(x);if(entry.status==='custom'||entry.status==='complete'||entry.status==='manual'||entry.status==='missing'&&!Object.keys(bookData().books).length)return '';
  return '<p class="sectionhint">'+esc(bookStatusLabels[entry.status]||'Texto indisponível')+' · exibindo resumo.</p>'+button('bookreview','Consultar descrição','skill-book-quiet',bookTextKey(x));
}
function bookTextHtml(x){const t=bookFull(x);return t?'<div class="booktext">'+esc(t)+'</div>':''}
const BookParse=(()=>{
  const fold=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toUpperCase().replace(/[^A-Z0-9]+/g,' ').trim();
  async function pageLines(page){
    const tc=await page.getTextContent();await page.getOperatorList();
    const W=page.view[2],H=page.view[3],MID=W/2;
    const items=tc.items.filter(i=>i.str&&i.str.trim()).map(i=>{let font='';try{font=(page.commonObjs.get(i.fontName)?.name||'').split('+').pop()}catch{}const t=i.transform;return {str:i.str,x:t[4],x1:t[4]+i.width,top:H-t[5],size:Math.round(Math.hypot(t[2],t[3])),font}});
    items.sort((a,b)=>a.top-b.top||a.x-b.x);
    const rows=[];for(const it of items){const r=rows[rows.length-1];if(r&&Math.abs(r.top-it.top)<3)r.items.push(it);else rows.push({top:it.top,items:[it]})}
    const out=[];
    for(const r of rows){
      const ws=r.items.sort((a,b)=>a.x-b.x),segs=[[ws[0]]];
      for(const w of ws.slice(1)){const prev=segs[segs.length-1].at(-1);if(prev.x1<=MID-.1&&w.x>=MID+2.4)segs.push([w]);else segs[segs.length-1].push(w)}
      for(const s of segs){
        const x0=s[0].x,x1=s.at(-1).x1,col=x0<MID-.1&&x1>MID+2.4?'F':x0<MID-.1?'L':'R',fonts={};
        for(const w of s){const k=w.font+'@'+w.size;fonts[k]=(fonts[k]||0)+w.str.length}
        let text='',end=null;
        for(const w of s){if(text&&!/\s$/.test(text)&&!/^\s/.test(w.str)&&(w.x-end>0.3||(w.str.startsWith('[')&&/[.,;:]$/.test(text))))text+=' ';text+=w.str;end=w.x1}
        out.push({col,top:r.top,ind:col==='R'?x0-MID:x0,font:Object.entries(fonts).sort((a,b)=>b[1]-a[1])[0][0],text:text.replace(/\s+/g,' ').trim()});
      }
    }
    return order(out);
  }
  function order(lines){
    const isF=l=>l.col==='F'||l.font.startsWith('NotoSansJP');
    const F=lines.filter(isF).sort((a,b)=>a.top-b.top),cuts=F.map(l=>l.top),bands=new Map();
    for(const l of lines.filter(l=>!isF(l))){let b=0;for(const c of cuts)if(l.top>c)b++;if(!bands.has(b))bands.set(b,[]);bands.get(b).push(l)}
    const seq=[];
    for(let b=0;b<=cuts.length;b++){if(b>0)seq.push(F[b-1]);const bl=bands.get(b)||[];seq.push(...bl.filter(l=>l.col==='L').sort((x,y)=>x.top-y.top),...bl.filter(l=>l.col==='R').sort((x,y)=>x.top-y.top))}
    return seq;
  }
  // Livro de Regras: títulos em caixa alta (NotoSerif 12, ou 11 com duas palavras ou mais) abrem cada habilidade.
  function mark(l){
    const f=l.font,t=l.text,size=Number(f.split('@')[1]);
    if(f.startsWith('Bahnschrift'))return 'skip';
    if(f.startsWith('NotoSansJP'))return 'head';
    const upper=t.toUpperCase()===t&&/[A-ZÀ-Ý]/.test(t);
    if(f.startsWith('NotoSerif')&&upper&&(size===12||(size===11&&t.split(' ').length>=2&&t.length>=8&&(t.match(/[A-ZÀ-Ý]/g)||[]).length>=6&&!/\d/.test(t))))return 'title';
    return '';
  }
  // Junta palavras quebradas no fim da linha; mantém hífen em nomes compostos e pronomes (acertá-lo, Pré-Requisito).
  const tidy=s=>s.replace(/([\p{L}\d])- ([\p{L}\d]+)/gu,(m,a,b)=>/^\p{Lu}/u.test(b)||/^(lo|la|los|las|lhe|lhes|se|me|te|nos|vos|o|a|os|as)$/u.test(b.replace(/[^\p{L}].*$/u,''))?a+'-'+b:a+b).replace(/[ \t]+/g,' ').replace(/ ?\n ?/g,'\n').trim();
  const joinLines=ls=>tidy(ls.map((t,i)=>(i&&/^(•|\n)/.test(t)?(t.startsWith('\n')?'':'\n'):i?' ':'')+t).join(''));
  const connectors=new Set(['de','da','do','das','dos','e','em','no','na','nos','nas','a','o','as','os','pelo','pela','com','para','por','ao','à','sobre']);
  function runInHeading(t){const m=t.match(/^([\p{Lu}][\p{L}-]*(?:\s+[\p{L}-]+){0,6})\.(\s|$)/u);if(!m||m[1].length>45)return '';return m[1].split(/\s+/).every(w=>connectors.has(w)||/^\p{Lu}/u.test(w))?m[1]:''}
  async function readPages(doc,from,to,progress){
    const lines=[];
    for(let p=from;p<=Math.min(to,doc.numPages);p++){
      const page=await doc.getPage(p);for(const l of await pageLines(page))lines.push({...l,page:p,mark:mark(l)});
      page.cleanup();progress?.(p-from+1,to-from+1);
    }
    return lines;
  }
  function titled(lines){
    const out=[];let cur=null;
    for(const l of lines){if(l.mark==='skip')continue;if(l.mark==='title'){if(cur)cur.closed=true;cur={name:l.text,page:l.page,lines:[]};out.push(cur);continue}if(l.mark==='head'){if(cur)cur.closed=true;cur=null;continue}if(cur)cur.lines.push(l.text)}
    return out.map(e=>({name:e.name,page:e.page,text:joinLines(e.lines),closed:e.closed===true}));
  }
  // Habilidades base e características de origem aparecem como "Nome. Texto…" no começo da linha.
  function runIn(lines,targets,known=new Set(),metadata={}){
    // Tabelas dentro da habilidade (ex.: NÍVEL DE EMPOLGAÇÃO) seguem no texto; só um título de outra habilidade encerra.
    const body=lines.filter(l=>l.mark!=='skip').map(l=>l.mark==='title'&&!known.has(fold(l.text))?{...l,mark:'',table:true}:l),found=[];
    for(const t of targets){
      const pre=fold(t.name);let best=-1,tied=false;
      body.forEach((l,i)=>{
        const dot=l.text.indexOf('.');if(l.mark||dot<0||Math.abs(l.page-t.page)>2||fold(l.text.slice(0,dot))!==pre)return;
        if(best<0||Math.abs(l.page-t.page)<Math.abs(body[best].page-t.page)){best=i;tied=false}
        else if(Math.abs(l.page-t.page)===Math.abs(body[best].page-t.page))tied=true;
      });
      if(tied){metadata[t.key]={status:'ambiguous'};continue}
      if(best>=0)found.push({...t,i:best});
    }
    const starts=new Set(found.map(f=>f.i)),res={};
    for(const f of found){
      if(found.some(other=>other!==f&&other.i===f.i)){metadata[f.key]={status:'ambiguous'};continue}
      const ls=[body[f.i].text.slice(body[f.i].text.indexOf('.')+1).trim()];let closed=false;
      for(let j=f.i+1;j<body.length;j++){
        const l=body[j],transition=/^(No|Nos) (primeiro |\d+\S* )?n[ií]ve(l|is)\b.*\brecebe.*\bhabilidade\b/i.test(l.text);
        if(l.mark||starts.has(j)||transition){closed=true;break}
        if(runInHeading(l.text)&&!/^\s*[•-]/.test(l.text))break;
        ls.push(l.table?'\n'+l.text:l.text);
      }
      const text=joinLines(ls);res[f.key]=text;metadata[f.key]={status:bookIntegrity(text,closed),page:body[f.i].page};
    }
    return res;
  }
  // Guia do Narrador: listas com marcadores "• Nome. Texto…" e o talento do Jogo do Abate entre colchetes.
  function guideItems(lines){
    const out=[];let cur=null;
    const stop=l=>l.font.startsWith('Bahnschrift')||/^Um sistema por Setsugiri/.test(l.text)||/^\d+$/.test(l.text);
    for(const l of lines){
      if(stop(l))continue;
      if(l.mark==='head'){if(cur)cur.closed=true;cur=null;continue}
      if(/^•/.test(l.text)){if(cur)cur.closed=true;cur={page:l.page,lines:[l.text.replace(/^•\s*/,'')]};out.push(cur);continue}
      if(cur)cur.lines.push(l.text);
    }
    return out.map(e=>{const t=joinLines(e.lines),i=t.indexOf('. ');return i>0?{name:t.slice(0,i),page:e.page,text:t.slice(i+2).trim(),closed:e.closed===true}:null}).filter(Boolean);
  }
  function bracketAfter(lines,name,page){
    const hits=lines.map((l,i)=>({l,i})).filter(({l})=>fold(l.text)===fold(name)&&Math.abs(l.page-page)<=1);
    if(hits.length!==1)return '';const ls=[];
    for(let j=hits[0].i+1;j<lines.length&&ls.length<30;j++){
      const line=lines[j];if(!ls.length&&!/^\[/.test(line.text.trim()))return '';
      ls.push(line.text);if(/\]\s*$/.test(line.text))return joinLines(ls).replace(/^\[|\]$/g,'').trim();
    }
    return '';
  }
  // Opções em lista ("• Nome. Texto…", ou "Nome. Texto…" nas colunas estreitas da anatomia): o item segue
  // enquanto as linhas continuam recuadas e para no próximo item, título ou marcador.
  function options(lines,targets,metadata={}){
    const body=lines.filter(l=>l.mark!=='skip'&&l.text.trim()!=='•'&&!/^\d+$/.test(l.text.trim())),res={};
    const heading=t=>fold(t.text.replace(/^•\s*/,'').split('.')[0]);
    const matches=[];
    for(const t of targets){
      const pre=fold(t.name);let best=-1,tied=false;
      body.forEach((l,i)=>{if(l.mark||Math.abs(l.page-t.page)>1||!l.text.includes('.')||heading(l)!==pre)return;
        const dist=Math.abs(l.page-t.page);
        if(best<0||dist<Math.abs(body[best].page-t.page)){best=i;tied=false}
        else if(dist===Math.abs(body[best].page-t.page))tied=true});
      if(tied)metadata[t.key]={status:'ambiguous'};
      else if(best>=0)matches.push({t,best});
    }
    for(const {t,best} of matches){
      if(matches.some(other=>other.t.key!==t.key&&other.best===best)){metadata[t.key]={status:'ambiguous'};continue}
      const first=body[best],bullet=/^•/.test(first.text),others=targets.filter(o=>o.set===t.set&&o!==t).map(o=>fold(o.name));
      const ls=[first.text.slice(first.text.indexOf('.')+1).trim()];let closed=false;
      for(let j=best+1;j<body.length&&ls.length<40;j++){
        const l=body[j];
        if(l.mark||/^•/.test(l.text)||others.includes(heading(l))){closed=true;break}
        if(bullet&&first.ind!=null&&l.ind!=null&&l.page===first.page&&l.col===first.col&&l.ind<=first.ind+4){closed=true;break}
        ls.push(l.text);
      }
      const txt=joinLines(ls);if(txt){res[t.key]=txt;metadata[t.key]={status:bookIntegrity(txt,closed),page:first.page}}
    }
    return res;
  }
  return {fold,readPages,titled,runIn,guideItems,bracketAfter,options};
})();
async function loadPdfjs(){
  if(globalThis.pdfjsLib)return globalThis.pdfjsLib;
  const lib=await import(PDFJS+'pdf.min.mjs');lib.GlobalWorkerOptions.workerSrc=PDFJS+'pdf.worker.min.mjs';globalThis.pdfjsLib=lib;return lib;
}
const bookStatusLabels={complete:'Extração sem sinais de corte',manual:'Correção manual',missing:'Sem correspondência',incomplete:'Possivelmente incompleta',ambiguous:'Correspondência ambígua',legacy:'Importação antiga sem verificação',unloaded:'PDF correspondente ainda não carregado'};
function bookIntegrity(text,closed=true){return text&&closed&&/[.!?…\])”»]\s*$/.test(text)&&text.length>=20?'complete':'incomplete'}
function bookTargets(){
  const official=Rules.abilities.filter(x=>x.page&&!x.textId&&!bookSharedSource[x.id]).map(x=>({key:x.id,name:x.name,page:x.page,level:x.level,category:x.category,group:x.className||x.group,guide:x.src==='Guia do Narrador'}));
  const origin=Object.entries(originTraits).flatMap(([origin,list])=>list.map(([name,,page],i)=>({key:'origem-regra:'+origin+':'+(i+1),name,page,category:'Origem',group:origin,legacy:'origem:'+name})));
  for(const [clan,[name,,page]] of Object.entries(clans))origin.push({key:'origem-cla:'+clan,name,page,category:'Origem',group:clan,legacy:'origem:'+name});
  origin.push({key:'origem:Olhos Sombrios',name:'Olhos Sombrios',page:36,category:'Origem',group:'Anatomia'});
  return [...official,...origin,...bookOptionTargets().map(x=>({...x,category:'Opção',group:OptionSets[x.set]?.title}))];
}
function matchBookEntries(targets,entries,texts,sources){
  const matches=[];
  for(const target of targets){
    const candidates=entries.filter(e=>BookParse.fold(e.name)===BookParse.fold(target.name)&&Math.abs(e.page-target.page)<=3).sort((a,b)=>Math.abs(a.page-target.page)-Math.abs(b.page-target.page));
    if(!candidates.length)continue;
    if(candidates[1]&&Math.abs(candidates[0].page-target.page)===Math.abs(candidates[1].page-target.page)){sources[target.key]={status:'ambiguous'};continue}
    matches.push([target,candidates[0]]);
  }
  for(const [target,entry] of matches){
    if(matches.some(([other,hit])=>other.key!==target.key&&hit===entry)){sources[target.key]={status:'ambiguous'};continue}
    texts[target.key]=entry.text;sources[target.key]={status:bookIntegrity(entry.text,entry.closed),page:entry.page};
  }
}
function processBookLines(lines,guide){
  const targets=bookTargets().filter(x=>!!x.guide===guide),texts={},sources={};
  if(guide){
    matchBookEntries(targets,BookParse.guideItems(lines),texts,sources);
    for(const target of targets)if(!sources[target.key]){
      const value=BookParse.bracketAfter(lines,target.name,target.page);
      if(value){texts[target.key]=value;sources[target.key]={status:bookIntegrity(value),page:target.page}}
    }
  }
  else{
    const titled=targets.filter(x=>!['Base','Origem','Opção'].includes(x.category));
    matchBookEntries(titled,BookParse.titled(lines),texts,sources);
    Object.assign(texts,BookParse.runIn(lines,targets.filter(x=>['Base','Origem'].includes(x.category)),new Set(titled.map(x=>BookParse.fold(x.name))),sources));
    Object.assign(texts,BookParse.options(lines,bookOptionTargets(),sources));
  }
  for(const target of targets)sources[target.key]??={status:'missing'};
  return {texts,sources};
}
async function bookRaw(kind,lines){
  if(!globalThis.indexedDB)return null;
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open('grimorio-book-extraction',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('lines');request.onerror=()=>reject(request.error);
    request.onsuccess=()=>{const db=request.result,write=lines!==undefined,tx=db.transaction('lines',write?'readwrite':'readonly'),store=tx.objectStore('lines');
      const action=lines===null?store.delete(kind):write?store.put(lines,kind):store.get(kind);tx.oncomplete=()=>{db.close();resolve(write?true:action.result)};tx.onerror=()=>{db.close();reject(tx.error)}};
  });
}
function storeBook(data){localStorage.setItem(BOOK_KEY,JSON.stringify(data));bookStore=data}
async function importBook(file,progress){
  const lib=await loadPdfjs(),doc=await lib.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false}).promise;
  try{
    const meta=await doc.getMetadata().catch(()=>({})),title=String(meta?.info?.Title||''),guide=/guia/i.test(title)||doc.numPages<120;
    if(!guide&&doc.numPages<200)throw Error('Este PDF não parece ser o Livro de Regras de Feiticeiros & Maldições.');
    const lines=await BookParse.readPages(doc,guide?1:25,guide?doc.numPages:200,progress),kind=guide?'guia':'regras',result=processBookLines(lines,guide);
    const count=Object.keys(result.texts).length;if(!count)throw Error('Nenhuma habilidade encontrada neste PDF. Use o Livro de Regras v2.5 ou o Guia do Narrador.');
    applyBookResult(kind,result,file.name);
    try{await bookRaw(kind,lines)}catch{notify('Textos guardados. A extração original não coube no armazenamento local.')}
    return {guide,count};
  }finally{await doc.destroy()}
}
function applyBookResult(kind,result,name){
  const data=structuredClone(bookData());
  for(const key of Object.keys(result.sources)){
    if(Object.hasOwn(result.texts,key))data.texts[key]=result.texts[key];
    else if(result.sources[key].status==='missing'&&data.texts[key])result.sources[key]={status:'legacy'};
    data.sources[key]=result.sources[key];
  }
  data.books[kind]={count:Object.keys(result.texts).length,at:Date.now(),name:String(name||data.books[kind]?.name||'PDF local').slice(0,120)};
  try{storeBook(data)}catch{throw Error('Sem espaço para guardar os textos neste navegador.')}
}
function bookDiagnostics(){
  const targets=bookTargets(),data=bookData(),results=targets.map(target=>({...target,...bookDiagnosticEntry(target)}));
  const counts={complete:0,manual:0,missing:0,incomplete:0,ambiguous:0,legacy:0,unloaded:0};
  for(const target of results)counts[target.status]++;
  return {results,counts,imported:Object.keys(data.texts).length};
}
function bookDiagnosticEntry(target){
  const entry=bookEntry(target.key,target.legacy);
  return entry.status==='missing'&&!bookData().books[target.guide?'guia':'regras']?{...entry,status:'unloaded'}:entry;
}
const bookTargetContext=target=>[target.category,target.group,target.level>1?'Nível '+target.level:'',target.guide?'Guia do Narrador':'Livro de Regras','p. '+target.page,bookStatusLabels[target.status]].filter(Boolean).join(' · ');
function bookDiagnosticForm(){
  const {counts,imported}=bookDiagnostics();
  openModal('Integridade das descrições','<div class="book-diagnostic"><p>'+imported+' textos importados · '+(counts.complete+counts.manual)+' referências utilizáveis</p>'+
    '<p class="sectionhint">Sem correspondência '+counts.missing+' · Possivelmente incompletas '+counts.incomplete+' · Ambíguas '+counts.ambiguous+' · Legadas '+counts.legacy+' · Manuais '+counts.manual+' · PDF ausente '+counts.unloaded+'</p>'+
    '<div class="entryactions">'+button('bookreprocess','Reprocessar textos locais','btn small')+'</div><label>Buscar<input id="book-diagnostic-q" type="search" placeholder="Nome, categoria ou especialização"></label>'+
    '<label>Estado<select id="book-diagnostic-filter"><option value="problems">Com problemas</option><option value="all">Todas</option>'+Object.entries(bookStatusLabels).map(([key,label])=>'<option value="'+key+'">'+esc(label)+'</option>').join('')+'</select></label><div id="book-diagnostic-results"></div></div>');
  paintBookDiagnostics();
}
function paintBookDiagnostics(){
  const root=$('#book-diagnostic-results');if(!root)return;
  const query=fold($('#book-diagnostic-q').value),filter=$('#book-diagnostic-filter').value;
  const rows=bookDiagnostics().results.filter(row=>(filter==='all'||filter==='problems'&&!['complete','manual'].includes(row.status)||row.status===filter)&&fold([row.name,row.group,row.category].join(' ')).includes(query));
  root.innerHTML='<p class="sectionhint">'+rows.length+' '+(rows.length===1?'referência':'referências')+'</p>'+rows.slice(0,100).map(row=>'<div class="book-diagnostic-row"><span><b>'+esc(row.name)+'</b><small>'+esc(bookTargetContext(row))+'</small></span>'+button('bookreview','Consultar','skill-book-quiet',row.key)+'</div>').join('')+(rows.length>100?'<p class="sectionhint">Refine a busca para visualizar outras referências.</p>':'');
}
function bookReview(key){
  const target=bookTargets().find(x=>x.key===key);if(!target)return;
  const entry=bookDiagnosticEntry(target),manual=bookData().manual[key];
  openModal(target.name,'<form class="form" id="book-review" data-key="'+esc(key)+'"><p class="sectionhint">'+esc(bookTargetContext({...target,...entry}))+'</p>'+
    (entry.text?bookDisclosure('Texto disponível localmente','<div class="booktext">'+esc(entry.text)+'</div>'):'<p>Não foi recuperado um texto completo para esta referência.</p>')+
    '<div class="entryactions">'+button('bookrecover','Recuperar do PDF processado','btn small',key)+button('bookverify','Diagnóstico','skill-book-quiet')+'</div>'+
    '<label>Correção manual<textarea name="description" rows="9" maxlength="24000" placeholder="Cole ou corrija a descrição usando o livro como fonte.">'+esc(manual??entry.text)+'</textarea></label><div class="entryactions"><button class="add">Salvar correção manual</button>'+
    (manual!==undefined?button('bookmanualremove','Remover correção','linkbtn',key):'')+'</div></form>');
}
async function reprocessBook(key){
  let done=0;
  for(const kind of ['regras','guia']){
    const lines=await bookRaw(kind);if(!lines)continue;
    const result=processBookLines(lines,kind==='guia');
    if(key){if(!Object.hasOwn(result.sources,key))continue;const data=structuredClone(bookData());data.sources[key]=result.sources[key];if(Object.hasOwn(result.texts,key))data.texts[key]=result.texts[key];storeBook(data)}
    else applyBookResult(kind,result);
    done++;
  }
  return done;
}
function bookPanel(){
  const d=bookData(),r=d.books.regras,g=d.books.guia;
  const stats=r||g?bookDiagnostics():null;
  const status=bookBusy?'<p class="bookstatus" role="status">'+esc(bookBusy)+'</p>':(stats?'<p class="bookstatus">'+stats.imported+' textos importados · '+(stats.counts.complete+stats.counts.manual)+' associados · '+stats.counts.missing+' sem correspondência · '+stats.counts.incomplete+' possivelmente incompletos · '+stats.counts.ambiguous+' ambíguos · '+stats.counts.legacy+' legados · '+stats.counts.unloaded+' aguardam PDF</p>':'');
  return '<section class="bookpanel'+(r||g?' loaded':'')+'"><div>'+icon('book')+'<div><b>'+(r?'Texto completo do livro':'Ver o texto completo das habilidades')+'</b>'+
    (r?status:'<p>A ficha mostra um resumo com a página. Carregue o PDF do seu Livro de Regras (e, se quiser, do Guia do Narrador) para ver o texto integral de cada habilidade. O arquivo é lido só neste navegador e não é enviado.</p>'+status)+'</div></div>'+
    '<div class="bookacts">'+button('bookpick',icon('plus')+(r?'Carregar outro PDF':'Carregar PDF do livro'),r?'btn small':'add small','',bookBusy?'Aguarde a leitura terminar':'')+button('bookverify','Verificar integridade','skill-book-quiet')+(r||g?button('bookclear','Apagar importação','btn small quiet'):'')+'</div><input type="file" id="bookfile" accept="application/pdf,.pdf" multiple hidden></section>';
}
function setBookBusy(msg){bookBusy=msg;const s=$('.bookpanel');if(s)s.outerHTML=bookPanel()}
document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-act]');if(!b)return;
  if(b.dataset.act==='bookpick'){if(bookBusy)return;$('#bookfile')?.click()}
  if(b.dataset.act==='bookclear'&&confirm('Apagar os textos e a extração local, preservando correções manuais?')){
    try{storeBook({books:{},texts:{},sources:{},manual:bookData().manual});await Promise.all(['regras','guia'].map(kind=>bookRaw(kind,null)));render();notify('Textos importados apagados')}
    catch{render();notify('Não foi possível limpar todos os dados locais da importação.')}
  }
  if(b.dataset.act==='bookverify')bookDiagnosticForm();
  if(b.dataset.act==='bookreview')bookReview(b.dataset.v);
  if(b.dataset.act==='bookrecover'||b.dataset.act==='bookreprocess'){
    try{const key=b.dataset.act==='bookrecover'?b.dataset.v:null,done=await reprocessBook(key);notify(done?'Extração local reprocessada.':'Carregue novamente o PDF para recuperar a extração original.');if(key)bookReview(key);else bookDiagnosticForm()}
    catch(error){notify(error.message)}
  }
  if(b.dataset.act==='bookmanualremove'){const data=structuredClone(bookData());delete data.manual[b.dataset.v];storeBook(data);render();bookReview(b.dataset.v)}
});
document.addEventListener('input',e=>{if(['book-diagnostic-q','book-diagnostic-filter'].includes(e.target.id))paintBookDiagnostics()});
document.addEventListener('change',e=>{if(e.target.id==='book-diagnostic-filter')paintBookDiagnostics()});
document.addEventListener('submit',e=>{if(e.target.id!=='book-review')return;e.preventDefault();const value=e.target.elements.description.value;if(!value.trim())return;
  try{const data=structuredClone(bookData());data.manual[e.target.dataset.key]=value;storeBook(data);dialog.close();render();notify('Correção mantida neste navegador.')}catch(error){notify(error.message)}});
document.addEventListener('change',async e=>{
  if(e.target.id!=='bookfile'||!e.target.files.length)return;
  const files=[...e.target.files],done=[];
  try{
    for(const f of files){
      if(!/\.pdf$/i.test(f.name)&&f.type!=='application/pdf')throw Error(f.name+' não é um PDF.');
      setBookBusy('Abrindo '+f.name+'…');
      const r=await importBook(f,(i,n)=>setBookBusy('Lendo '+f.name+': página '+i+' de '+n+'…'));
      done.push(r.count+(r.guide?' do Guia do Narrador':' do Livro de Regras'));
    }
    bookBusy=null;render();notify('Textos importados: '+done.join(' e ')+'. Consulte o diagnóstico de integridade.');
  }catch(err){bookBusy=null;render();notify(/import|fetch|module/i.test(String(err?.message))?'Não foi possível baixar o leitor de PDF. Verifique a conexão e tente de novo.':(err?.message||'Não foi possível ler o PDF.'))}
});
