/* Textos do livro: o jogador carrega o PDF do próprio Livro de Regras (e do Guia do Narrador) e a ficha passa a mostrar
   o texto completo de cada habilidade, com a página. A leitura acontece só neste navegador, com pdf.js; o app não traz
   nenhum texto do livro embutido. Os textos ficam guardados no navegador (localStorage). */
const BOOK_KEY='grimorio-textos-livro',PDFJS='https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/legacy/build/';
let bookStore=null,bookBusy=null;
function bookData(){if(!bookStore){try{bookStore=JSON.parse(localStorage.getItem(BOOK_KEY))}catch{}bookStore??={books:{},texts:{}}}return bookStore}
function bookTextKey(x){return x.textId||x.id||('origem:'+x.name)}
function bookFull(x){return bookData().texts[bookTextKey(x)]||''}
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
    for(const l of lines){if(l.mark==='skip')continue;if(l.mark==='title'){cur={name:l.text,page:l.page,lines:[]};out.push(cur);continue}if(l.mark==='head'){cur=null;continue}if(cur)cur.lines.push(l.text)}
    return out.map(e=>({name:e.name,page:e.page,text:joinLines(e.lines)}));
  }
  // Habilidades base e características de origem aparecem como "Nome. Texto…" no começo da linha.
  function runIn(lines,targets,known=new Set()){
    // Tabelas dentro da habilidade (ex.: NÍVEL DE EMPOLGAÇÃO) seguem no texto; só um título de outra habilidade encerra.
    const body=lines.filter(l=>l.mark!=='skip').map(l=>l.mark==='title'&&!known.has(fold(l.text))?{...l,mark:'',table:true}:l),found=[];
    for(const t of targets){
      const pre=t.name.toLocaleLowerCase('pt-BR')+'.';let best=-1;
      body.forEach((l,i)=>{if(!l.mark&&Math.abs(l.page-t.page)<=2&&l.text.toLocaleLowerCase('pt-BR').startsWith(pre)&&(best<0||Math.abs(l.page-t.page)<Math.abs(body[best].page-t.page)))best=i});
      if(best>=0)found.push({...t,i:best});
    }
    const starts=new Set(found.map(f=>f.i)),res={};
    for(const f of found){
      const ls=[body[f.i].text.slice(f.name.length+1).trim()];
      for(let j=f.i+1;j<body.length;j++){const l=body[j];if(l.mark||starts.has(j)||(/:\s*$/.test(l.text)&&/habilidade/i.test(l.text))||/^(No|Nos) (primeiro |\d+\S* )?n[ií]ve(l|is)\b.*\brecebe/i.test(l.text)||runInHeading(l.text))break;ls.push(l.table?'\n'+l.text:l.text)}
      res[f.key]=joinLines(ls);
    }
    return res;
  }
  // Guia do Narrador: listas com marcadores "• Nome. Texto…" e o talento do Jogo do Abate entre colchetes.
  function guideItems(lines){
    const out=[];let cur=null;
    const stop=l=>l.font.startsWith('Bahnschrift')||/^Um sistema por Setsugiri/.test(l.text)||/^\d+$/.test(l.text);
    for(const l of lines){
      if(stop(l)){cur=null;continue}
      if(/^•/.test(l.text)){cur={page:l.page,lines:[l.text.replace(/^•\s*/,'')]};out.push(cur);continue}
      if(cur)cur.lines.push(l.text);
    }
    return out.map(e=>{const t=joinLines(e.lines),i=t.indexOf('. ');return i>0?{name:t.slice(0,i),page:e.page,text:t.slice(i+2).trim()}:null}).filter(Boolean);
  }
  function bracketAfter(lines,name){
    const i=lines.findIndex(l=>l.text.trim()===name);if(i<0)return '';const ls=[];
    for(let j=i+1;j<lines.length&&ls.length<30;j++){ls.push(lines[j].text);if(/\]\s*$/.test(lines[j].text))break}
    return joinLines(ls).replace(/^\[|\]$/g,'').trim();
  }
  // Opções em lista ("• Nome. Texto…", ou "Nome. Texto…" nas colunas estreitas da anatomia): o item segue
  // enquanto as linhas continuam recuadas e para no próximo item, título ou marcador.
  function options(lines,targets){
    const norm=t=>String(t||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
    const body=lines.filter(l=>l.mark!=='skip'&&l.text.trim()!=='•'&&!/^\d+$/.test(l.text.trim())),res={};
    const starts=t=>norm(t.text.replace(/^•\s*/,''));
    for(const t of targets){
      const pre=norm(t.name)+'.';let best=-1;
      body.forEach((l,i)=>{if(!l.mark&&Math.abs(l.page-t.page)<=1&&starts(l).startsWith(pre)&&(best<0||Math.abs(l.page-t.page)<Math.abs(body[best].page-t.page)))best=i});
      if(best<0)continue;
      const first=body[best],bullet=/^•/.test(first.text),others=targets.filter(o=>o.set===t.set&&o!==t).map(o=>norm(o.name)+'.');
      const ls=[first.text.replace(/^•\s*/,'').slice(t.name.length+1).trim()];
      for(let j=best+1;j<body.length&&ls.length<40;j++){
        const l=body[j],st=starts(l);
        if(l.mark||/^•/.test(l.text)||others.some(o=>st.startsWith(o)))break;
        if(bullet&&first.ind!=null&&l.ind!=null&&l.page===first.page&&l.col===first.col&&l.ind<=first.ind+4)break;
        ls.push(l.text);
      }
      const txt=joinLines(ls);if(txt)res[t.key]=txt;
    }
    return res;
  }
  return {fold,readPages,titled,runIn,guideItems,bracketAfter,options};
})();
async function loadPdfjs(){
  if(globalThis.pdfjsLib)return globalThis.pdfjsLib;
  const lib=await import(PDFJS+'pdf.min.mjs');lib.GlobalWorkerOptions.workerSrc=PDFJS+'pdf.worker.min.mjs';globalThis.pdfjsLib=lib;return lib;
}
function nearest(cands,page){return cands.filter(e=>Math.abs(e.page-page)<=3).sort((x,y)=>Math.abs(x.page-page)-Math.abs(y.page-page))[0]}
async function importBook(file,progress){
  const lib=await loadPdfjs(),doc=await lib.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false}).promise;
  const meta=await doc.getMetadata().catch(()=>({})),title=String(meta?.info?.Title||''),guide=/guia/i.test(title)||doc.numPages<120,texts={};
  const origin=Object.entries(originTraits).flatMap(([,list])=>list.map(([name,,page])=>({key:'origem:'+name,name,page})));
  for(const [,[name,,page]] of Object.entries(clans))origin.push({key:'origem:'+name,name,page});
  origin.push({key:'origem:Olhos Sombrios',name:'Olhos Sombrios',page:36});
  if(guide){
    const lines=await BookParse.readPages(doc,1,doc.numPages,progress),items=BookParse.guideItems(lines);
    for(const x of Rules.abilities.filter(x=>x.src==='Guia do Narrador')){
      const base=x.name.replace(/\s*\((segunda|terceira) vez\)$/,''),hit=nearest(items.filter(e=>BookParse.fold(e.name)===BookParse.fold(base)),x.page);
      if(hit)texts[x.id]=hit.text;else{const t=BookParse.bracketAfter(lines,x.name);if(t)texts[x.id]=t}
    }
  }else{
    if(doc.numPages<200)throw Error('Este PDF não parece ser o Livro de Regras de Feiticeiros & Maldições.');
    const lines=await BookParse.readPages(doc,25,200,progress),titles=BookParse.titled(lines);
    for(const x of Rules.abilities.filter(x=>!x.src&&x.category!=='Base')){const hit=nearest(titles.filter(e=>BookParse.fold(e.name)===BookParse.fold(x.name)),x.page);if(hit)texts[x.id]=hit.text}
    Object.assign(texts,BookParse.runIn(lines,[...Rules.abilities.filter(x=>x.category==='Base').map(x=>({key:x.id,name:x.name,page:x.page})),...origin],new Set(Rules.abilities.filter(x=>x.category!=='Base').map(x=>BookParse.fold(x.name)))));
    Object.assign(texts,BookParse.options(lines,bookOptionTargets()));
  }
  const count=Object.keys(texts).length;if(!count)throw Error('Nenhuma habilidade encontrada neste PDF. Use o Livro de Regras v2.5 ou o Guia do Narrador.');
  const data=bookData();Object.assign(data.texts,texts);data.books[guide?'guia':'regras']={count,at:Date.now(),name:file.name.slice(0,120)};
  try{localStorage.setItem(BOOK_KEY,JSON.stringify(data))}catch{throw Error('Sem espaço para guardar os textos neste navegador.')}
  doc.destroy();return {guide,count};
}
function bookPanel(){
  const d=bookData(),r=d.books.regras,g=d.books.guia;
  const status=bookBusy?'<p class="bookstatus" role="status">'+esc(bookBusy)+'</p>':(r||g?'<p class="bookstatus">Textos completos guardados neste navegador: '+[r?r.count+' do Livro de Regras':'',g?g.count+' do Guia do Narrador':''].filter(Boolean).join(' e ')+'.</p>':'');
  return '<section class="bookpanel'+(r||g?' loaded':'')+'"><div>'+icon('book')+'<div><b>'+(r?'Texto completo do livro':'Ver o texto completo das habilidades')+'</b>'+
    (r?status:'<p>A ficha mostra um resumo com a página. Carregue o PDF do seu Livro de Regras (e, se quiser, do Guia do Narrador) para ver o texto integral de cada habilidade. O arquivo é lido só neste navegador e não é enviado.</p>'+status)+'</div></div>'+
    '<div class="bookacts">'+button('bookpick',icon('plus')+(r?'Carregar outro PDF':'Carregar PDF do livro'),r?'btn small':'add small','',bookBusy?'Aguarde a leitura terminar':'')+(r||g?button('bookclear','Apagar textos','btn small quiet'):'')+'</div><input type="file" id="bookfile" accept="application/pdf,.pdf" multiple hidden></section>';
}
function setBookBusy(msg){bookBusy=msg;const s=$('.bookpanel');if(s)s.outerHTML=bookPanel()}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]');if(!b)return;
  if(b.dataset.act==='bookpick'){if(bookBusy)return;$('#bookfile')?.click()}
  if(b.dataset.act==='bookclear'){bookStore={books:{},texts:{}};try{localStorage.removeItem(BOOK_KEY)}catch{}render();notify('Textos do livro apagados deste navegador')}
});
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
    bookBusy=null;render();notify('Textos completos carregados: '+done.join(' e '));
  }catch(err){bookBusy=null;render();notify(/import|fetch|module/i.test(String(err?.message))?'Não foi possível baixar o leitor de PDF. Verifique a conexão e tente de novo.':(err?.message||'Não foi possível ler o PDF.'))}
});
