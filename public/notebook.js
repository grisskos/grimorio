const noteCategories=['Geral','Combate','Personagem','Sessão','Missões','Investigação','NPCs','Inimigos','Técnicas','Lore','Pessoal'].map((name,i)=>({id:'default-'+i,name}));
const notebookSpaces={
  personal:{name:'Pessoais',subtitle:'Seu caderno',icon:'lock',visibility:'Pessoal'},
  party:{name:'Party',subtitle:'Caderno coletivo',icon:'users',visibility:'Compartilhada com a mesa'},
  announcements:{name:'Mestre',subtitle:'Comunicados',icon:'scroll',visibility:'Comunicado da mesa'}
};
const noteCategoryIcons=['document','swords','user','calendar','target','search','users','skull','bolt','book','lock'];
const notebookModes={collaborate:'Todos podem criar e editar',own:'Jogadores editam apenas as próprias',read:'Jogadores apenas consultam'};
const notebookViews=new Map(),notebookCache=new Map(),notebookDrafts=new Map();
let notebookMaster=null,notebookVisibleKey='',notebookDraftTimer;
const emptyNotebook=()=>({notes:[],categories:[]});
const noteAuthor=a=>String(a.name||'Personagem').slice(0,120);

function personalNotebook(a){
  if(a.notebook)return a.notebook;
  const book=emptyNotebook();
  if(a.notes){
    const now=Date.now();book.notes.push({id:'legacy-notes',title:'Anotações gerais',content:a.notes,category:'default-0',author:noteAuthor(a),updatedBy:noteAuthor(a),
      createdAt:now,updatedAt:now,pinned:false,archived:false,scope:'personal',revision:uid()});
    a.notebook=book;delete a.notes;save();
  }
  return book;
}
function noteContext(a=c(),masterTable=null){
  const campaign=masterTable||sheetCampaign(a),master=!!(masterTable||gmEdit&&permitted);
  const identity=[account,gmEdit?.key||a?.id||'',a?activeCoreId(a):'master',masterTable?.id||''];
  const key=JSON.stringify(identity);
  if(!notebookViews.has(key))notebookViews.set(key,{scope:masterTable?'party':'personal',query:'',category:'',archived:false,selected:null,mobilePane:'list'});
  const view=notebookViews.get(key),table=campaign?.id;
  const sharedKey=JSON.stringify([account,table,master]);
  const url=table?(master?'/api/master/notebook?table=':'/api/notebook?table=')+encodeURIComponent(table)+(master?'':'&id='+encodeURIComponent(a.id)):null;
  return {a,master,table,tableName:campaign?.name,view,key,sharedKey,url,draftKey:view.scope==='personal'?key:sharedKey+'/'+view.scope};
}
function currentNotebook(){const root=$('#notebook-root');return root?.classList?.contains('notebook')&&(!gmView||dialog.open&&notebookMaster)?noteContext(c(),gmView?notebookMaster:null):null}
function notebookData(ctx){return ctx.view.scope==='personal'?personalNotebook(ctx.a):notebookCache.get(ctx.sharedKey)?.data}
function noteDraft(ctx){
  if(!notebookDrafts.has(ctx.draftKey)){
    try{notebookDrafts.set(ctx.draftKey,JSON.parse(localStorage.getItem('grimorio-note-draft:'+ctx.draftKey))||null)}catch{notebookDrafts.set(ctx.draftKey,null)}
  }
  return notebookDrafts.get(ctx.draftKey);
}
function storeDraft(ctx,draft){
  notebookDrafts.set(ctx.draftKey,draft);
  try{if(draft)localStorage.setItem('grimorio-note-draft:'+ctx.draftKey,JSON.stringify(draft));else localStorage.removeItem('grimorio-note-draft:'+ctx.draftKey)}catch{if(draft)notify('Rascunho mantido na memória. O armazenamento local está indisponível.')}
}
function noteCategoriesFor(book){return [...noteCategories,...(book?.categories||[])]}
function noteCategory(book,id){return noteCategoriesFor(book).find(c=>c.id===id)?.name||'Geral'}
const noteDate=value=>value?new Date(value).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'}):'';
const noteShortDate=value=>value?new Date(value).toLocaleDateString('pt-BR',{day:'2-digit',month:'short'}):'';
function noteCategoryMark(book,id){
  const index=noteCategories.findIndex(c=>c.id===id),tone=index<0?'custom':index,category=esc(noteCategory(book,id));
  return '<span class="note-category" data-category-tone="'+tone+'" title="'+category+'">'+icon(noteCategoryIcons[index]||'document')+
    '<span>'+category+'</span></span>';
}
function noteIconAction(act,glyph,label,id='',extra=''){
  return '<button type="button" class="note-icon-button" data-act="'+act+'" data-v="'+esc(id)+'" title="'+esc(label)+'" aria-label="'+esc(label)+'" '+extra+'>'+icon(glyph)+'</button>';
}
function notePreview(text){
  const preview=String(text||'').replace(/^\s*(?:#{1,3} |[-*] (?:\[[ xX]\] )?|\d+\. |> |---+$)/gm,'')
    .replace(/\*\*|\+\+/g,'').replace(/\*([^*\n]+)\*/g,'$1').replace(/\s+/g,' ').trim();
  return preview?preview.slice(0,160)+(preview.length>160?'…':''):'Sem conteúdo';
}
function noteInline(value){
  return esc(value).replace(/\*\*([^*\n]+)\*\*/g,'<strong>$1</strong>').replace(/\*([^*\n]+)\*/g,'<em>$1</em>').replace(/\+\+([^+\n]+)\+\+/g,'<u>$1</u>');
}
function renderNoteText(value,editable=false){
  const lines=String(value??'').split(/\r?\n/);let list='',html='';
  for(const [index,line] of lines.entries()){
    const task=/^\s*[-*] \[([ xX])\] (.*)$/.exec(line),bullet=!task&&/^\s*[-*] (.*)$/.exec(line),number=/^\s*\d+\. (.*)$/.exec(line);
    const kind=task||bullet?'ul':number?'ol':'';
    if(kind!==list){if(list)html+='</'+list+'>';if(kind)html+='<'+kind+'>';list=kind}
    if(task)html+='<li class="note-task"><label><input type="checkbox" data-note-task="'+index+'"'+(task[1]!==' '?' checked':'')+(editable?'':' disabled')+'>'+noteInline(task[2])+'</label></li>';
    else if(bullet||number)html+='<li>'+noteInline((bullet||number)[1])+'</li>';
    else if(/^#{1,3} /.test(line)){const level=line.match(/^#+/)[0].length+2;html+='<h'+level+'>'+noteInline(line.replace(/^#+ /,''))+'</h'+level+'>'}
    else if(/^\s*---+\s*$/.test(line))html+='<hr>';
    else if(/^> /.test(line))html+='<blockquote>'+noteInline(line.slice(2))+'</blockquote>';
    else html+='<p>'+ (line?noteInline(line):'<br>') +'</p>';
  }
  return html+(list?'</'+list+'>':'');
}
const noteCanCreate=(ctx,book)=>ctx.view.scope==='personal'||!!book&&(ctx.master||ctx.view.scope==='party'&&book.mode!=='read');
const noteCanEdit=(ctx,note)=>ctx.view.scope==='personal'||note?.edit===true;
const noteCanRemove=(ctx,note)=>ctx.view.scope==='personal'||note?.remove===true;
const noteManage=(ctx,note)=>ctx.view.scope==='personal'||ctx.master||note?.mine===true;
function noteEditor(ctx,book,draft){
  const conflict=draft.conflict&&book?.notes.find(n=>n.id===draft.id),manage=ctx.master||ctx.view.scope==='personal'||draft.manage;
  const limit=ctx.view.scope==='personal'?Math.max(240000,draft.content.length):24000;
  return '<form class="form notebook-editor" id="notebook-editor"><div class="note-editor-header">'+icon('edit')+'<h3>'+(draft.revision?'Editar nota':'Nova nota')+'</h3><small>'+icon('document')+' Rascunho local</small></div><div class="note-editor-fields">'+field('Título','title',draft.title,'text','required maxlength="120"')+
    '<label>Categoria<select name="category">'+optionList(noteCategoriesFor(book).map(c=>[c.id,c.name]),draft.category)+'</select></label></div>'+
    (draft.error?'<p class="attackerror" role="alert">'+esc(draft.error)+'</p>':'')+
    '<div class="note-writing"><div class="note-format-tools" role="group" aria-label="Formatação">'+[
      [['bold','Negrito','<b>B</b>'],['italic','Itálico','<i>I</i>'],['underline','Sublinhado','<u>U</u>']],
      [['heading','Título','H'],['subheading','Subtítulo','H2']],
      [['bullet','Lista','•'],['number','Lista numerada','1.'],['task','Tarefa',icon('tick')],['quote','Citação','“'],['divider','Separador','—']],
      [['undo','Desfazer','↶'],['redo','Refazer','↷']]
    ].map(group=>'<span class="note-format-group">'+group.map(([id,title,label])=>button('note-format',label,'note-format-button',id,title)).join('')+'</span>').join('')+'</div>'+
    '<label class="sr-only" for="note-content">Conteúdo da anotação</label><textarea id="note-content" name="content" maxlength="'+limit+'" rows="10" placeholder="Escreva sua anotação…">'+esc(draft.content)+'</textarea></div><div class="note-editor-options">'+
    (manage?'<label class="carrycheck"><input type="checkbox" name="pinned"'+(draft.pinned?' checked':'')+'> Fixar</label><label class="carrycheck"><input type="checkbox" name="archived"'+(draft.archived?' checked':'')+'> Arquivar</label>':'')+
    (ctx.master&&ctx.view.scope!=='personal'?'<label class="carrycheck"><input type="checkbox" name="locked"'+(draft.locked?' checked':'')+'> Bloquear alterações dos jogadores</label>':'')+'</div>'+
    (conflict?'<details class="skill-book-disclosure" open><summary><span>Versão atualizada · '+esc(conflict.title)+'</span>'+bookExpandMark()+'</summary><div class="note-prose">'+renderNoteText(conflict.content)+'</div>'+button('note-reconcile','Usar revisão atual e manter meu texto','btn small')+'</details>':'')+
    '<div class="entryactions"><button type="submit" class="add">Salvar anotação</button>'+button('note-duplicate-draft','Salvar como cópia','btn small')+button('note-discard','Descartar rascunho','linkbtn')+'</div></form>';
}
function notebookAdmin(ctx,book){
  if(!book||ctx.view.scope!=='personal'&&!ctx.master)return '';
  const settings=ctx.view.scope!=='personal'?'<form class="form" id="notebook-settings"><label>Permissões<select name="mode">'+optionList(Object.entries(notebookModes),book.mode)+'</select></label><button class="btn small" type="submit">Salvar permissão</button></form>':'';
  return bookDisclosure(ctx.view.scope==='personal'?'Categorias pessoais':'Categorias e permissões',settings+'<form class="form" id="notebook-category"><label>Categoria personalizada<select name="categoryId">'+
    optionList([['','Nova categoria'],...book.categories.map(c=>[c.id,c.name])],'')+'</select></label>'+field('Nome','name','','text','maxlength="72"')+
    '<div class="entryactions"><button class="btn small" type="submit">Salvar categoria</button>'+button('note-category-remove','Remover categoria','skill-book-quiet')+'</div></form>','notebook-admin');
}
function matchingNotes(ctx,book){
  const {view}=ctx,term=fold(view.query);
  return book.notes.filter(n=>n.scope===view.scope&&n.archived===view.archived&&(!view.category||view.category===n.category)&&
    fold([n.title,n.content,n.author,noteCategory(book,n.category)].join(' ')).includes(term)).sort((a,b)=>Number(b.pinned)-Number(a.pinned)||b.updatedAt-a.updatedAt);
}
function notebookHeader(ctx){
  return '<div class="notebook-heading"><span class="notebook-emblem">'+icon('book')+'</span><div><h2'+(gmView?' class="sr-only"':'')+'>Caderno da campanha</h2>'+
    '<p>'+esc(ctx.tableName||'Sem mesa vinculada')+'</p></div></div><div class="notebook-spaces" role="group" aria-label="Espaços do caderno">'+
    Object.entries(notebookSpaces).filter(([key])=>!gmView||key!=='personal').map(([key,space])=>
      '<button type="button" data-act="note-space" data-v="'+key+'" aria-pressed="'+(ctx.view.scope===key)+'"><span class="note-space-icon">'+icon(space.icon)+'</span>'+
      '<span class="note-space-label"><strong>'+space.name+'</strong><small>'+space.subtitle+'</small></span></button>').join('')+'</div>';
}
function noteToolbar(ctx,book,draft){
  const view=ctx.view,filterCount=Number(!!view.category)+Number(!!view.archived);
  const filters='<div id="notebook-filters" class="note-filters"'+(view.filtersOpen?'':' hidden')+'><label>Categoria<select data-note-filter="category">'+
    optionList([['','Todas'],...noteCategoriesFor(book).map(c=>[c.id,c.name])],view.category)+'</select></label><label class="carrycheck"><input type="checkbox" data-note-filter="archived"'+(view.archived?' checked':'')+'> Arquivadas</label>'+
    (filterCount?button('note-clear-filters','Limpar filtros','linkbtn'):'')+'</div>';
  return '<div class="notebook-toolbar"><label class="note-search">'+icon('search')+'<input type="search" aria-label="Buscar notas" data-note-filter="query" value="'+esc(view.query)+'" placeholder="Buscar no caderno…"></label>'+
    '<div class="note-toolbar-actions">'+(noteCanCreate(ctx,book)?button('note-new',icon('plus')+'Nova nota','add'):'')+
    noteIconAction('note-filters','filter',filterCount?'Filtros ('+filterCount+(filterCount===1?' ativo)':' ativos)'):'Filtros','',
      'aria-expanded="'+!!view.filtersOpen+'" aria-controls="notebook-filters"'+(filterCount?' data-active="true"':'')+'')+
    (view.scope!=='personal'?noteIconAction('note-refresh','refresh','Atualizar caderno'):'')+'</div></div>'+
    filters+(draft&&!view.editing?'<div class="note-draft-banner">'+icon('document')+'<span>Rascunho disponível</span>'+button('note-resume','Continuar rascunho','skill-book-quiet')+'</div>':'');
}
function noteList(ctx,book,notes,selected){
  return '<aside class="note-list" aria-label="Anotações"><div class="note-list-heading"><strong>'+ (ctx.view.archived?'Arquivadas':'Notas')+'</strong><span>'+notes.length+'</span></div>'+
    '<div class="note-list-items">'+notes.map(note=>'<button type="button" class="note-list-card" data-act="note-select" data-v="'+esc(note.id)+'" aria-pressed="'+(note===selected&&!ctx.view.editing)+'">'+
      '<span class="note-list-category">'+noteCategoryMark(book,note.category)+'<time>'+esc(noteShortDate(note.updatedAt))+'</time></span>'+
      '<strong class="note-list-title">'+esc(note.title)+'</strong><span class="note-list-preview">'+esc(notePreview(note.content))+'</span>'+
      ((note.scope!=='personal'||note.pinned||note.locked)?'<span class="note-list-meta">'+(note.scope!=='personal'?'<span class="note-list-author">'+esc(note.author)+'</span>':'')+
        (note.pinned?'<span class="note-list-flag" title="Fixada">'+icon('pin')+'<span class="sr-only">Fixada</span></span>':'')+
        (note.locked?'<span class="note-list-flag" title="Bloqueada">'+icon('lock')+'<span class="sr-only">Bloqueada</span></span>':'')+'</span>':'')+'</button>').join('')+
    (notes.length?'':'<div class="note-list-empty">'+icon('document')+'<p>'+(ctx.view.query||ctx.view.category?'Nenhum resultado':'Nenhuma nota')+'</p></div>')+'</div></aside>';
}
function noteReader(ctx,book,note,draft,cached){
  const {view}=ctx;
  if(!note)return '<article class="note-reader note-empty-reader"><span class="note-empty-emblem">'+icon('book')+'</span><h3>'+(view.query||view.category?'Nenhuma nota encontrada':view.archived?'Nenhuma nota arquivada':'O caderno está vazio')+'</h3>'+
    '<p>'+(view.query||view.category?'Altere sua pesquisa ou os filtros.':view.archived?'As notas arquivadas aparecem aqui.':noteCanCreate(ctx,book)?'Comece uma nota para registrar os acontecimentos da campanha.':'As anotações publicadas neste espaço aparecerão aqui.')+'</p></article>';
  const edit=noteCanEdit(ctx,note),manage=noteManage(ctx,note)&&edit,create=noteCanCreate(ctx,book);
  const menuAction=(act,glyph,label,cls='')=>button(act,icon(glyph)+esc(label),'note-menu-action '+cls,note.id);
  const secondary=(create?menuAction('note-copy','copy','Duplicar'):'')+
    (view.scope==='personal'&&ctx.table?menuAction('note-share','share','Compartilhar com a Party'):'')+
    (manage?menuAction('note-archive','archive',note.archived?'Desarquivar':'Arquivar'):'')+
    (ctx.master&&view.scope!=='personal'&&edit?menuAction('note-lock',note.locked?'unlock':'lock',note.locked?'Desbloquear':'Bloquear'):'')+
    menuAction('note-details','info',view.detailsFor===note.id?'Ocultar detalhes':'Detalhes')+
    (noteCanRemove(ctx,note)?menuAction('note-delete','trash','Excluir','note-danger-action'):'');
  const status=globalThis.navigator?.onLine===false?'Sem conexão · versão local':view.scope==='personal'?(gmEdit?.status||syncLabel||'Salva na ficha'):cached?.error?'Última versão carregada':'Salva no caderno da mesa';
  const details=view.detailsFor===note.id?'<dl class="note-detail-panel"><div><dt>Criada em</dt><dd>'+esc(noteDate(note.createdAt))+'</dd></div>'+
    (note.updatedAt!==note.createdAt?'<div><dt>Última edição</dt><dd>'+esc(noteDate(note.updatedAt))+' · '+esc(note.updatedBy)+'</dd></div>':'')+
    '<div><dt>Acesso</dt><dd>'+(edit?'Edição permitida':'Somente leitura')+(note.locked?' · Bloqueada':'')+'</dd></div></dl>':'';
  return '<article class="note-reader"><div class="note-page-top">'+noteCategoryMark(book,note.category)+'<div class="note-page-actions">'+
    (edit?noteIconAction('note-edit','edit','Editar nota',note.id):'')+
    (manage?noteIconAction('note-pin','pin',note.pinned?'Desafixar nota':'Fixar nota',note.id,'aria-pressed="'+!!note.pinned+'"'):'')+
    '<details class="sheet-menu note-page-menu"><summary class="note-icon-button" title="Mais ações" aria-label="Mais ações">'+icon('more')+'</summary><div class="sheet-menu-body">'+secondary+'</div></details></div></div>'+
    '<h3 tabindex="-1" class="note-page-title">'+esc(note.title)+'</h3><p class="note-meta"><span>'+esc(note.author)+'</span><span>'+esc(noteDate(note.createdAt))+'</span>'+
    (note.pinned?'<span class="note-page-flag">'+icon('pin')+'Fixada</span>':'')+
    (note.locked||!edit?'<span class="note-page-flag">'+icon('lock')+(note.locked?'Bloqueada':'Somente leitura')+'</span>':'')+'</p>'+
    details+'<div class="note-prose">'+renderNoteText(note.content,edit&&!draft)+'</div>'+
    '<footer class="note-page-footer"><span>'+icon(notebookSpaces[view.scope].icon)+notebookSpaces[view.scope].visibility+'</span><span>'+icon(globalThis.navigator?.onLine===false||view.scope!=='personal'&&cached?.error?'alert':'check')+'<span'+(view.scope==='personal'?' data-note-sync':'')+'>'+esc(status)+'</span></span></footer></article>';
}
function notebookContent(ctx){
  const book=notebookData(ctx),view=ctx.view,cached=notebookCache.get(ctx.sharedKey),draft=noteDraft(ctx);
  const header=notebookHeader(ctx);
  if(view.scope!=='personal'&&!ctx.table)return header+'<div class="note-empty-reader note-reader">'+icon('lock')+'<h3>Sem mesa vinculada</h3><p>Vincule a ficha a uma mesa para acessar o caderno compartilhado.</p></div>';
  if(!book)return header+'<div class="note-reader note-empty-reader" role="status">'+icon('book')+'<p>'+esc(cached?.error||(globalThis.navigator?.onLine===false?'Sem conexão.':'Carregando caderno…'))+'</p>'+button('note-refresh',icon('refresh')+'Atualizar','skill-book-quiet')+'</div>'+
    (draft?noteEditor(ctx,emptyNotebook(),draft):'');
  const notes=matchingNotes(ctx,book),note=notes.find(n=>n.id===view.selected)||notes[0];
  return header+noteToolbar(ctx,book,draft)+(view.scope!=='personal'&&cached?.error?'<p class="attackerror" role="alert">'+esc(cached.error)+'</p>':'')+
    '<div class="notebook-layout" data-pane="'+(view.mobilePane==='reader'||view.editing?'reader':'list')+'">'+noteList(ctx,book,notes,note)+
    '<div class="note-reading-pane">'+button('note-back',icon('arrowleft')+'Voltar às notas','note-mobile-back')+
    (view.editing&&draft?noteEditor(ctx,book,draft):noteReader(ctx,book,note,draft,cached))+'</div></div>'+notebookAdmin(ctx,book);
}
function notebookBody(a){const ctx=noteContext(a);return '<section id="notebook-root" class="notebook" data-scope="'+ctx.view.scope+'">'+notebookContent(ctx)+'</section>'}
function paintNotebook(ctx=currentNotebook()){
  if(!ctx)return;
  const root=$('#notebook-root');if(!root)return;
  root.dataset.scope=ctx.view.scope;root.innerHTML=notebookContent(ctx);
}
function loadNotebook(ctx,force=false){
  if(!ctx.url||document.hidden||globalThis.navigator?.onLine===false)return;
  let cached=notebookCache.get(ctx.sharedKey);
  if(!cached){cached={};notebookCache.set(ctx.sharedKey,cached)}
  if(cached.loading||!force&&cached.at&&Date.now()-cached.at<15000)return cached.loading;
  const version=cached.version||0;
  cached.loading=(async()=>{
    try{
      const response=await apiFetch(ctx.url,{cache:'no-store'});
      if(!response.ok){if([401,403,404].includes(response.status))delete cached.data;throw Error('Caderno indisponível. Confira o acesso à mesa.')}
      const data=await response.json();if((cached.version||0)===version){cached.data=data;cached.at=Date.now();cached.error='';}
    }catch(error){cached.error=error.message||'Falha de conexão. Tente novamente.'}
    finally{cached.loading=null;const current=currentNotebook();if(current?.sharedKey===ctx.sharedKey&&current.view.scope!=='personal'&&!current.view.editing)paintNotebook(current);}
  })();return cached.loading;
}
function trackNotebook(){
  const ctx=currentNotebook(),key=ctx&&ctx.view.scope!=='personal'?ctx.sharedKey+'/'+ctx.view.scope:'';
  if(key&&key!==notebookVisibleKey)loadNotebook(ctx);notebookVisibleKey=key;
}
function beginNote(ctx,note,copy=false){
  const prior=noteDraft(ctx);
  if(prior&&!confirm('Substituir o rascunho local por esta anotação?'))return;
  const draft={id:copy||!note?uid():note.id,revision:copy||!note?null:note.revision,title:note?.title||'',content:note?.content||'',category:note?.category||'default-0',
    pinned:copy?false:!!note?.pinned,archived:copy?false:!!note?.archived,locked:copy?false:!!note?.locked,manage:!note||copy||noteManage(ctx,note)};
  storeDraft(ctx,draft);ctx.view.editing=true;ctx.view.mobilePane='reader';paintNotebook(ctx);$('#notebook-editor [name=title]')?.focus();
}
function captureNote(ctx,form){
  const draft=noteDraft(ctx);if(!draft||!form)return draft;
  const data=new FormData(form);
  for(const key of ['title','content','category'])draft[key]=String(data.get(key)??draft[key]);
  for(const key of ['pinned','archived','locked'])if(form.elements[key])draft[key]=data.has(key);
  return draft;
}
async function sendNote(ctx,input){
  const cache=notebookCache.get(ctx.sharedKey)||{};notebookCache.set(ctx.sharedKey,cache);
  if(cache.saving)return false;cache.saving=true;
  try{
    const response=await apiFetch(ctx.url,{method:'POST',headers:{'Content-Type':'application/json','X-Grimorio-Account':account},body:JSON.stringify(input)});
    const result=await response.json().catch(()=>null);if(!response.ok){if([401,403,404].includes(response.status))delete cache.data;throw Object.assign(Error(result?.error||'Não foi possível salvar. Confira suas permissões.'),{status:response.status})}
    if(!result||!Array.isArray(result.notes))throw Error('Resposta inválida.');
    cache.version=(cache.version||0)+1;cache.data=result;cache.at=Date.now();cache.error='';return true;
  }catch(error){const message=error.status?error.message:'Sem conexão com o caderno. Seu rascunho foi preservado.';
    const draft=noteDraft(ctx);if(draft){draft.error=message;draft.conflict=error.status===409;storeDraft(ctx,draft)}else cache.error=message;
    if(error.status===409){cache.at=0;await loadNotebook(ctx,true)}return false;
  }finally{cache.saving=false}
}
async function saveNote(ctx,draft){
  if(!draft.title.trim()||draft.title.trim().length>120){draft.error='Informe um título válido.';storeDraft(ctx,draft);paintNotebook(ctx);return}
  const editing=ctx.view.editing;
  if(ctx.view.scope==='personal'){
    const book=personalNotebook(ctx.a),old=book.notes.find(n=>n.id===draft.id);
    if((old?.revision??null)!==draft.revision){draft.error='A anotação mudou. Consulte a versão atual ou salve como cópia.';draft.conflict=true;storeDraft(ctx,draft);paintNotebook(ctx);return}
    if(!old&&book.notes.length>=160){notify('Limite de anotações atingido.');return}
    const {id,title,content,category,pinned,archived}=draft,now=Date.now(),note={id,title:title.trim(),content,category,pinned,archived,scope:'personal',
      author:old?.author||noteAuthor(ctx.a),updatedBy:noteAuthor(ctx.a),createdAt:old?.createdAt??now,updatedAt:now,revision:uid()};
    if(!old||['title','content','category','pinned','archived'].some(key=>old[key]!==note[key])){
      if(old)Object.assign(old,note);else book.notes.push(note);ctx.a.notebook=book;save();
    }
  }else if(!await sendNote(ctx,{...draft,op:'save',scope:ctx.view.scope})){ctx.view.editing=true;paintNotebook();return}
  if(editing&&!matchingNotes(ctx,notebookData(ctx)).some(note=>note.id===draft.id)){
    Object.assign(ctx.view,{query:'',category:'',archived:!!draft.archived});
  }
  ctx.view.selected=draft.id;ctx.view.editing=false;ctx.view.mobilePane='reader';storeDraft(ctx,null);paintNotebook();
}
const activeNote=ctx=>matchingNotes(ctx,notebookData(ctx)).find(n=>n.id===ctx.view.selected)||matchingNotes(ctx,notebookData(ctx))[0];
function formatNote(act){
  const area=$('#note-content');if(!area)return;area.focus();
  if(act==='undo'||act==='redo'){document.execCommand(act);return}
  const start=area.selectionStart,end=area.selectionEnd,selection=area.value.slice(start,end),wrap={bold:'**',italic:'*',underline:'++'},prefix={heading:'# ',subheading:'## ',bullet:'- ',number:'1. ',task:'- [ ] ',quote:'> '};
  const next=wrap[act]?wrap[act]+selection+wrap[act]:act==='divider'?'\n---\n':selection.split('\n').map(line=>prefix[act]+line).join('\n');
  if(!document.execCommand('insertText',false,next)){area.setRangeText(next,start,end,'end');area.dispatchEvent(new Event('input',{bubbles:true}))}
}
document.addEventListener('click',async event=>{
  const b=event.target.closest('[data-act]'),act=b?.dataset.act,v=b?.dataset.v;
  if(act==='gmnotebook'&&gmView&&permitted){notebookMaster=gmData.mesas.tables.find(t=>t.id===v);if(!notebookMaster)return;
    const ctx=noteContext(c(),notebookMaster);openModal('Caderno da campanha','<section id="notebook-root" class="notebook" data-scope="'+ctx.view.scope+'">'+notebookContent(ctx)+'</section>');trackNotebook();return}
  if(!act?.startsWith('note-'))return;
  let ctx=currentNotebook();if(!ctx)return;
  if(notebookCache.get(ctx.sharedKey)?.saving&&ctx.view.scope!=='personal')return;
  if(act==='note-space'){
    const previous=noteDraft(ctx);if(previous)storeDraft(ctx,previous);
    Object.assign(ctx.view,{scope:v,query:'',category:'',archived:false,selected:null,editing:false,mobilePane:'list',detailsFor:null,filtersOpen:false});
    paintNotebook();trackNotebook();document.querySelector('[data-act="note-space"][aria-pressed=true]')?.focus();return;
  }
  if(act==='note-filters'){
    ctx.view.filtersOpen=!ctx.view.filtersOpen;paintNotebook(ctx);$('[data-act="note-filters"]')?.focus();return;
  }
  if(act==='note-clear-filters'){
    Object.assign(ctx.view,{category:'',archived:false,mobilePane:'list'});paintNotebook(ctx);$('[data-act="note-filters"]')?.focus();return;
  }
  if(act==='note-back'){
    const draft=noteDraft(ctx);if(draft)storeDraft(ctx,draft);
    ctx.view.editing=false;ctx.view.mobilePane='list';paintNotebook(ctx);
    ($('.note-list-card[aria-pressed=true]')||$('[data-note-filter="query"]'))?.focus();return;
  }
  if(act==='note-refresh'){await loadNotebook(ctx,true);paintNotebook();return}
  if(act==='note-format'){formatNote(v);return}
  if(act==='note-resume'){ctx.view.editing=true;ctx.view.mobilePane='reader';paintNotebook();$('#notebook-editor [name=title]')?.focus();return}
  if(act==='note-discard'){if(confirm('Descartar o rascunho?')){storeDraft(ctx,null);ctx.view.editing=false;paintNotebook()}return}
  if(act==='note-duplicate-draft'||act==='note-reconcile'){
    const draft=noteDraft(ctx);captureNote(ctx,$('#notebook-editor'));
    if(act==='note-duplicate-draft')Object.assign(draft,{id:uid(),revision:null,manage:true,locked:false});
    else{const current=notebookData(ctx)?.notes.find(n=>n.id===draft.id);if(!current)return;draft.revision=current.revision;}
    delete draft.conflict;delete draft.error;storeDraft(ctx,draft);paintNotebook();return;
  }
  if(act==='note-category-remove'){
    const id=$('#notebook-category')?.elements.categoryId.value;if(id&&confirm('Remover a categoria? As notas irão para Geral.'))await changeNoteCategory(ctx,{id,remove:true});return;
  }
  const book=notebookData(ctx);if(!book)return;
  const note=book.notes.find(n=>n.id===v&&n.scope===ctx.view.scope);
  if(act==='note-select'){
    ctx.view.selected=v;ctx.view.editing=false;ctx.view.mobilePane='reader';ctx.view.detailsFor=null;paintNotebook();
    if($('#notebook-root')?.clientWidth<=560)$('.note-page-title')?.focus();
    else $('.note-list-card[aria-pressed=true]')?.focus({preventScroll:true});
    return;
  }
  if(act==='note-new'&&noteCanCreate(ctx,book)){beginNote(ctx,null);return}
  if(!note)return;
  if(act==='note-details'){ctx.view.detailsFor=ctx.view.detailsFor===note.id?null:note.id;paintNotebook();$('.note-page-menu summary')?.focus();return}
  if(act==='note-edit'&&noteCanEdit(ctx,note))beginNote(ctx,note);
  if(act==='note-copy'&&noteCanCreate(ctx,book))beginNote(ctx,note,true);
  if(act==='note-share'&&ctx.table&&ctx.view.scope==='personal'&&confirm('Publicar uma cópia desta anotação para todos os membros da mesa?')){
    Object.assign(ctx.view,{scope:'party',editing:false,query:'',category:'',archived:false,mobilePane:'reader',detailsFor:null,filtersOpen:false});
    ctx=noteContext(ctx.a);await loadNotebook(ctx,true);
    if(!noteCanCreate(ctx,notebookData(ctx))){notify('Você não pode publicar neste caderno.');paintNotebook();return}
    const draft={...note,id:uid(),revision:null,category:noteCategories.some(c=>c.id===note.category)?note.category:'default-0',pinned:false,archived:false,scope:'party'};
    if(noteDraft(ctx)){notify('Já existe um rascunho da Party. Conclua-o antes de compartilhar.');paintNotebook();return}
    storeDraft(ctx,draft);await saveNote(ctx,draft);trackNotebook();return;
  }
  if(act==='note-delete'&&noteCanRemove(ctx,note)&&confirm('Excluir esta anotação?')){
    if(ctx.view.scope==='personal'){book.notes=book.notes.filter(n=>n!==note);ctx.a.notebook=book;save()}
    else await sendNote(ctx,{op:'delete',id:note.id,revision:note.revision});ctx.view.editing=false;paintNotebook();return;
  }
  if(['note-pin','note-archive','note-lock'].includes(act)&&noteManage(ctx,note)&&noteCanEdit(ctx,note)&&(act!=='note-lock'||ctx.master&&ctx.view.scope!=='personal')){
    const flag=act==='note-pin'?'pinned':act==='note-archive'?'archived':'locked';if(noteDraft(ctx)){notify('Conclua o rascunho antes de alterar outra anotação.');return}
    const draft={...note,[flag]:!note[flag],manage:true};storeDraft(ctx,draft);await saveNote(ctx,draft);
  }
});
async function changeNoteCategory(ctx,input){
  const book=notebookData(ctx);if(!book)return;
  if(ctx.view.scope==='personal'){
    const category=book.categories.find(c=>c.id===input.id);
    if(input.remove){book.categories=book.categories.filter(c=>c!==category);for(const note of book.notes)if(note.category===input.id){note.category='default-0';note.revision=uid();note.updatedAt=Date.now();note.updatedBy=noteAuthor(ctx.a)}}
    else if(input.name.trim()&&input.name.trim().length<=72){if(category)category.name=input.name.trim();else if(book.categories.length<50)book.categories.push({id:input.id,name:input.name.trim()})}
    ctx.a.notebook=book;save();
  }else await sendNote(ctx,{...input,op:'category',revision:book.revision});
  paintNotebook();
}
document.addEventListener('submit',async event=>{
  const form=event.target;if(!['notebook-editor','notebook-category','notebook-settings'].includes(form.id))return;
  event.preventDefault();const ctx=currentNotebook();if(!ctx)return;
  if(form.id==='notebook-editor'){const draft=captureNote(ctx,form);storeDraft(ctx,draft);await saveNote(ctx,draft)}
  else if(form.id==='notebook-category')await changeNoteCategory(ctx,{id:form.elements.categoryId.value||uid(),name:form.elements.name.value});
  else if(ctx.master){await sendNote(ctx,{op:'settings',mode:form.elements.mode.value,revision:notebookData(ctx).revision});paintNotebook()}
});
for(const eventName of ['input','change'])document.addEventListener(eventName,event=>{
  const target=event.target;
  if(!['notebook-editor','notebook-category'].includes(target.form?.id)&&target.dataset?.noteFilter===undefined&&target.dataset?.noteTask===undefined)return;
  const ctx=currentNotebook();if(!ctx)return;
  if(target.form?.id==='notebook-editor'){
    const draft=captureNote(ctx,target.form);clearTimeout(notebookDraftTimer);notebookDraftTimer=setTimeout(()=>{if(noteDraft(ctx)===draft)storeDraft(ctx,draft)},250);return;
  }
  if(target.dataset?.noteFilter){
    const field=target.dataset.noteFilter;ctx.view[field]=field==='archived'?target.checked:target.value;
    if($('#notebook-root')?.clientWidth<=560){ctx.view.mobilePane='list';ctx.view.editing=false;}
    const selection=target.selectionStart;paintNotebook(ctx);const focus=$('[data-note-filter="'+field+'"]');focus?.focus();if(typeof selection==='number')focus.setSelectionRange(selection,selection);return;
  }
  if(eventName==='change'&&target.form?.id==='notebook-category'&&target.name==='categoryId')target.form.elements.name.value=notebookData(ctx).categories.find(c=>c.id===target.value)?.name||'';
  if(eventName==='change'&&target.dataset?.noteTask!==undefined){
    const note=activeNote(ctx);if(!noteCanEdit(ctx,note)||noteDraft(ctx))return;
    const lines=note.content.split('\n'),index=Number(target.dataset.noteTask);lines[index]=lines[index].replace(/\[[ xX]\]/,target.checked?'[x]':'[ ]');
    const draft={...note,content:lines.join('\n'),manage:noteManage(ctx,note)};storeDraft(ctx,draft);void saveNote(ctx,draft);
  }
});
window.addEventListener('focus',()=>{const ctx=currentNotebook();if(ctx?.view.scope!=='personal'&&ctx&&!document.hidden)loadNotebook(ctx)});
document.addEventListener('visibilitychange',()=>{if(!document.hidden){const ctx=currentNotebook();if(ctx&&ctx.view.scope!=='personal')loadNotebook(ctx)}});
document.addEventListener('close',event=>{if(event.target===dialog&&notebookMaster){notebookMaster=null;notebookVisibleKey=''}},true);
window.addEventListener('pagehide',()=>{clearTimeout(notebookDraftTimer);for(const [key,draft] of notebookDrafts)try{if(draft)localStorage.setItem('grimorio-note-draft:'+key,JSON.stringify(draft))}catch{}});
