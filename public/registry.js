const registryIdentityFields=[['fullName','Nome completo',150],['alias','Alcunha ou título',120],['age','Idade',64],
  ['birthDate','Data de nascimento',100],['height','Altura',40],['weight','Peso',40],['affiliation','Afiliação',160],
  ['occupation','Ocupação',160],['grade','Grau de feiticeiro',100],['birthPlace','Local de nascimento',160],
  ['scars','Cicatrizes e marcas',2000,true],['appearance','Aparência física',6000,true]];
const registryProfileFields=[['personality','Personalidade',6000,true],['fears','Medos',6000],['motivations','Motivações',6000],
  ['goals','Objetivos',6000],['convictions','Convicções',6000],['ideals','Ideais',6000],['flaws','Defeitos',6000],
  ['likes','Gostos',6000],['dislikes','Desgostos',6000],['habits','Hábitos e peculiaridades',6000],
  ['vulnerabilities','Vulnerabilidades emocionais',6000],['quote','Frase característica',500,true]];
const registryStoryFields=[['story','História',12000,true]];
const registrySections={identity:{label:'Identificação',fields:registryIdentityFields},
  profile:{label:'Perfil psicológico',fields:registryProfileFields.map(([key,label,max])=>[key,label,max,true])},
  history:{label:'História',fields:registryStoryFields}};
const registryTabs={identity:['Registro',''],profile:['Perfil','Anexo A · Perfil psicológico'],history:['Histórico','Anexo B · História e cronologia'],links:['Vínculos','Anexo C · Vínculos pessoais']};
let registryActiveView=null;
function registryView(a){
  const campaign=sheetCampaign(a);
  const key=JSON.stringify([typeof account==='string'?account:'',typeof gmEdit!=='undefined'?gmEdit?.key:'',a.id,campaign?.id,campaign?.house?.relationships===true]);
  if(registryActiveView?.key!==key){registryLeave();registryActiveView={key,tab:'identity'}}
  return registryActiveView;
}
function registryLeave(){registryActiveView?.privateLoad?.abort();registryActiveView=null}
const registryPhotoFilters={bw:'Preto e branco',original:'Colorido original',sepia:'Sépia'};
const registryStatuses={active:'Em atividade',training:'Em formação',away:'Afastado',missing:'Desaparecido',retired:'Aposentado',
  deceased:'Falecido',fugitive:'Foragido',suspended:'Suspenso',unknown:'Situação desconhecida'};
const canEditRegistryStatus=()=>typeof permitted!=='undefined'&&permitted===true;
const registryDefaultColor='#962C25';
const registryEmblems={grimorio:['Grimório',''],barreira:['Barreira','layers'],escudo:['Escudo','shield'],olho:['Olho','SAB'],estrela:['Estrela','star'],cristal:['Cristal','gem']};

function registryDocumentNumber(a){
  let hash=2166136261;
  for(const char of String(a.id||''))hash=Math.imul(hash^char.codePointAt(0),16777619);
  return (hash>>>0).toString(16).toUpperCase().padStart(8,'0');
}
function registryBrand(campaign){
  const brand=campaign?.registryBrand||{};
  const color=typeof brand.color==='string'&&/^#[0-9a-f]{6}$/i.test(brand.color)?brand.color.toUpperCase():registryDefaultColor;
  return {...brand,color};
}
function registryEmblem(brand){
  const entry=Object.hasOwn(registryEmblems,brand.emblem)?registryEmblems[brand.emblem]:registryEmblems.grimorio;
  return entry[1]?icon(entry[1]):seal;
}
function registryHeader(a,campaign,brand,annex='',id='registry-title'){
  return '<header class="registry-header"><div class="registry-headline"><span class="registry-seal" aria-hidden="true">'+registryEmblem(brand)+'</span><div>'+
    '<p class="registry-kind">'+esc(brand.name||'Arquivo de Feiticeiros')+'</p><h1 id="'+id+'">Registro</h1>'+
    (brand.subtitle?'<p class="registry-subtitle">'+esc(brand.subtitle)+'</p>':'')+'</div></div>'+
    '<div class="registry-issue">'+(campaign?.name?'<p class="registry-campaign"><span>Campanha</span><b>'+esc(campaign.name)+'</b></p>':'')+
    '<p><span>Documento nº</span> <b>'+registryDocumentNumber(a)+'</b></p><p class="registry-clearance">'+esc(brand.classification||'Acesso restrito')+'</p>'+
    (annex?'<p>'+esc(annex)+'</p>':'')+'</div></header>';
}

function registryText(value){
  return typeof value==='string'&&value.trim()?'<p>'+esc(value)+'</p>':'<p class="registry-empty">Sem registro</p>';
}

function registryRichText(value){
  const lines=String(value||'').replace(/\r\n?/g,'\n').split('\n'),blocks=[];
  const inline=line=>esc(line).replace(/\*\*([^*\n]+)\*\*|\*([^*\n]+)\*/g,(_,strong,em)=>
    strong!=null?'<strong>'+strong+'</strong>':'<em>'+em+'</em>');
  let type='',items=[];
  function flush(){
    if(!items.length)return;
    const paragraphs='<p>'+items.map(inline).join('<br>')+'</p>';
    blocks.push(type==='quote'?'<blockquote>'+paragraphs+'</blockquote>':paragraphs);
    items=[];type='';
  }
  for(const line of lines){
    if(!line.trim()){flush();continue}
    if(/^\s*-{3,}\s*$/.test(line)){flush();blocks.push('<hr>');continue}
    const headline=/^(#{1,3})\s+(.+)/.exec(line);
    if(headline){flush();const tag=headline[1].length===1?'h3':'h4';blocks.push('<'+tag+'>'+inline(headline[2])+'</'+tag+'>');continue}
    const quote=/^>\s?(.*)/.exec(line),next=quote?'quote':'text';
    if(type&&type!==next)flush();
    type=next;items.push(quote?quote[1]:line);
  }
  flush();return '<div class="registry-rich">'+blocks.join('')+'</div>';
}

function registryProfile(data){
  const sections=registryProfileFields.filter(([key])=>registryHasText(data[key])).map(([key,label,,wide])=>{
    if(key==='quote')return '<figure class="registry-quote registry-wide"><blockquote>'+esc(data[key])+'</blockquote><figcaption>'+label+'</figcaption></figure>';
    return '<section class="'+(wide||data[key].length>500?'registry-wide':'')+'"><h3>'+label+'</h3>'+registryText(data[key])+'</section>';
  });
  return sections.length?'<section class="registry-appendix"><h2>Perfil psicológico</h2><div class="registry-profile">'+sections.join('')+'</div></section>':'';
}

const registryEditButton=section=>button('registryedit',icon('edit')+'Editar '+registrySections[section].label.toLocaleLowerCase('pt-BR'),'registry-quiet',section);
function registryFooter(campaign,brand,data){
  const date=Number.isSafeInteger(data.updatedAt)&&data.updatedAt>0&&data.updatedAt<=8640000000000000?new Date(data.updatedAt):null;
  const formatted=date?.toLocaleDateString('pt-BR',{timeZone:'America/Sao_Paulo'});
  return '<footer class="registry-footer"><div class="registry-signature"><span>Assinado por</span>'+
    (campaign?.registrySigner?'<b class="registry-autograph">'+esc(campaign.registrySigner)+'</b>':'<b class="registry-empty">Sem assinatura</b>')+
    '</div><div class="registry-footer-meta"><span class="registry-seal" aria-hidden="true">'+registryEmblem(brand)+'</span>'+
    (campaign?.name?'<span>'+esc(campaign.name)+'</span>':'')+(formatted?'<time datetime="'+date.toISOString()+'">Atualizado em '+esc(formatted)+'</time>':'')+'</div></footer>';
}

const registryHasText=value=>typeof value==='string'&&Boolean(value.trim());
function registryIdentification(a,data){
  const portrait=portraitOf(a),photoFilter=Object.hasOwn(registryPhotoFilters,data.photoFilter)?data.photoFilter:'bw';
  const entries=registryIdentityFields.filter(([key])=>registryHasText(data[key])&&(key!=='fullName'||data[key]!==a.name));
  const entry=([key,label])=>'<div><dt>'+esc(label)+'</dt><dd>'+esc(data[key])+'</dd></div>';
  return '<div class="registry-grid"><section class="registry-identity" aria-label="Identificação"><span class="registry-caption">Identificação pessoal</span>'+
    '<h2 class="registry-name">'+esc(a.name)+'</h2><dl class="registry-data-lines"><div><dt>Nível</dt><dd>'+esc(a.level||1)+'</dd></div>'+
    (a.kind?'<div><dt>Tipo</dt><dd>'+esc(a.kind)+'</dd></div>':'')+entries.filter(([, , ,long])=>!long).map(entry).join('')+'</dl>'+
    (Object.hasOwn(registryStatuses,data.status)?'<p class="registry-status" data-registry-status="'+data.status+'">'+registryStatuses[data.status]+'</p>':'')+'</section>'+
    '<figure class="registry-photo" data-portrait-filter="'+photoFilter+'">'+(portrait?portraitArt(a):'<div class="registry-no-photo">'+icon('user')+'</div>')+
    '<figcaption>'+(portrait?'<span class="registry-photo-caption">Fotografia de identificação</span><span class="registry-photo-caption-short">Retrato</span>':'Sem retrato')+'</figcaption></figure>'+
    registryClassification(a)+
    (entries.some(([, , ,long])=>long)?'<dl class="registry-appearance">'+entries.filter(([, , ,long])=>long).map(entry).join('')+'</dl>':'')+'</div>';
}

function registryClassification(a){
  const origin=originLabel(a)||'Sem registro',clan=originClan(a),classes=classEntries(a);
  const style=Rules.isRestricted(a)?martialStyles(a)[0]?.name:'';
  return '<aside class="registry-note" aria-label="Anotação sobre a origem e a especialização"><dl>'+
    '<dt>Origem</dt><dd>'+esc(origin+(clan?' · Clã '+clan:''))+'</dd>'+
    '<dt>'+(classes.length>1?'Especializações':'Especialização')+'</dt><dd><ul>'+classes.map(([name,level])=>
      '<li>'+esc(name)+(classes.length>1?' <b>'+esc(level)+'</b>':'')+'</li>').join('')+'</ul></dd>'+
    (style?'<dt>Técnica marcial</dt><dd>'+esc(style)+'</dd>':'')+'</dl></aside>';
}

function registryAnnex(a,tab,interactive){
  const data=a.registry||{};
  const edit=registrySections[tab]&&interactive?'<div class="registry-section-tools">'+registryEditButton(tab)+
    (tab==='identity'&&canEditRegistryStatus()?button('registrystatus','Situação cadastral','registry-quiet'):'')+'</div>':'';
  if(tab==='identity')return edit+registryIdentification(a,data);
  if(tab==='profile')return edit+(registryProfile(data)||'<p class="registry-empty">Nenhuma informação de perfil registrada.</p>');
  if(tab==='history')return edit+'<section class="registry-history"><h2>História</h2>'+
    (registryHasText(data.story)?registryRichText(data.story):'<p class="registry-empty">Nenhuma história registrada.</p>')+'</section>'+registryTimeline(a,interactive);
  if(tab==='private')return registryPrivatePanel(a,interactive);
  return registryBonds(a,interactive);
}

function registryPaper(a,tab,interactive=true,id='registry-title'){
  const campaign=sheetCampaign(a),brand=registryBrand(campaign);
  const restricted=tab==='private';
  return '<article class="registry-paper'+(restricted?' registry-private-paper':'')+'" aria-labelledby="'+id+'" style="--reg-brand:'+brand.color+'">'+
    registryHeader(a,campaign,brand,restricted?'Anexo reservado · Mestre':registryTabs[tab]?.[1],id)+registryAnnex(a,tab,interactive)+
    registryFooter(campaign,brand,restricted?(registryView(a).privateData||{}):a.registry||{})+'</article>';
}

function registryPrintControls(tab){
  const active=Object.hasOwn(registryTabs,tab)?tab:'identity';
  const choices=Object.fromEntries([...Object.entries(registryTabs).map(([key,[label]])=>[key,label]),['all','Registro completo']]);
  return '<div class="registry-print-controls"><label><span class="sr-only">Documento para impressão</span><select id="registry-print-scope">'+
    registryOptions(choices,active)+'</select></label>'+button('registryprint','Imprimir / PDF','btn')+'</div>';
}

function prepareRegistryPrint(markup){
  if($('#registry-print'))return;
  const output=document.createElement('div');
  output.id='registry-print';output.innerHTML=markup;document.body.append(output);
  document.body.classList.add('registry-printing');
  const cleanup=()=>{output.remove();document.body.classList.remove('registry-printing')};
  window.addEventListener('afterprint',cleanup,{once:true});
  return cleanup;
}
function registryPrintHtml(markup){
  const cleanup=prepareRegistryPrint(markup);if(!cleanup)return;
  try{window.print()}catch{window.removeEventListener('afterprint',cleanup);cleanup();notify('Não foi possível abrir a impressão.')}
}
window.addEventListener('beforeprint',()=>{
  if(registryActiveView?.tab==='private'&&characterPage()==='Registro'&&c()&&!$('#registry-print'))
    prepareRegistryPrint(registryPaper(c(),'identity',false,'registry-print-title-identity'));
});

async function printPublicRegistry(a,scope){
  const pages=scope==='all'?Object.keys(registryTabs):[scope];
  if(!pages.every(page=>Object.hasOwn(registryTabs,page)))return;
  const view=registryView(a);
  if(pages.includes('links')&&registryNeedsDirectory(a)&&!view.directory)await loadRegistryDirectory(a);
  if(registryActiveView!==view||c()?.id!==a.id||characterPage()!=='Registro')return;
  registryPrintHtml(pages.map(page=>registryPaper(c(),page,false,'registry-print-title-'+page)).join(''));
}

function renderRegistry(a){
  const view=registryView(a),brand=registryBrand(sheetCampaign(a)),tabs=registryTabsFor(a);
  if(!Object.hasOwn(tabs,view.tab))view.tab='identity';
  const {tab}=view;
  $('#main').innerHTML='<div class="registry-page" style="--reg-brand:'+brand.color+'"><nav class="registry-tools" aria-label="Controles do Registro">'+
    '<a class="btn pagelink" href="#ficha">Voltar à ficha</a>'+registryPrintControls(tab)+'</nav><div class="registry-tabs" id="registry-tabs" role="tablist" aria-label="Documentos do personagem">'+
    Object.entries(tabs).map(([id,[label]])=>'<button type="button" role="tab" class="registry-tab" id="registry-tab-'+id+'" aria-controls="registry-panel" aria-selected="'+(tab===id)+'" tabindex="'+(tab===id?0:-1)+'" data-act="registrytab" data-v="'+id+'">'+label+'</button>').join('')+
    '</div><div id="registry-panel" role="tabpanel" aria-labelledby="registry-tab-'+tab+'">'+registryPaper(a,tab)+'</div></div>';
  if(tab==='links'&&registryNeedsDirectory(a))void loadRegistryDirectory(a);
  if(tab==='private')void loadPrivateRegistry(a);
}

function registryForm(a,section){
  const data=a.registry||{},spec=registrySections[section];if(!spec)return;
  const input=([key,label,max,long])=>long?'<label>'+label+'<textarea name="'+key+'" maxlength="'+max+'" rows="'+(key==='story'?9:3)+'">'+esc(data[key])+'</textarea></label>':field(label,key,data[key]||'','text','maxlength="'+max+'"');
  openModal('Editar '+spec.label.toLocaleLowerCase('pt-BR'),'<form id="registryform" class="form" data-sheet="'+esc(a.id)+'" data-section="'+section+'">'+
    (section==='identity'?'<div class="fgrid">'+field('Nome na ficha','name',a.name,'text','required maxlength="72"')+
      spec.fields.filter(([, , ,long])=>!long).map(input).join('')+'</div><label>Tratamento do retrato<select name="photoFilter">'+
      Object.entries(registryPhotoFilters).map(([key,label])=>'<option value="'+key+'"'+(key===(data.photoFilter||'bw')?' selected':'')+'>'+label+'</option>').join('')+'</select></label>':'')+
    (section==='history'?'<p class="sectionhint">Use # para títulos, ## para subtítulos, **negrito**, *itálico*, &gt; para citações e --- para divisórias. Separe parágrafos com uma linha em branco.</p>':'')+
    spec.fields.filter(([, , ,long])=>long).map(input).join('')+
    '<p class="attackerror" role="alert"></p><div class="entryactions">'+button('close','Cancelar','btn')+
    '<button class="add" type="submit">Salvar registro</button></div></form>');
}

function registryCommit(a,next,name=a.name){
  if(a.name===name&&JSON.stringify(next)===JSON.stringify(a.registry||{}))return false;
  a.name=name;
  a.registry={...next,updatedAt:Date.now()};
  save();return true;
}

document.addEventListener('click',e=>{
  const btn=e.target.closest('[data-act]'),a=c();
  if(!btn?.dataset.act?.startsWith('registry')||!a||characterPage()!=='Registro')return;
  if(btn.dataset.act==='registryedit')registryForm(a,btn.dataset.v||'identity');
  if(btn.dataset.act==='registryprint')void printPublicRegistry(a,$('#registry-print-scope')?.value||'identity');
  if(btn.dataset.act==='registrystatus'&&canEditRegistryStatus()){
    openModal('Situação cadastral','<form id="registrystatusform" class="form" data-sheet="'+esc(a.id)+'"><label>Situação<select name="status">'+
      registryOptions({'':'Sem carimbo',...registryStatuses},a.registry?.status||'')+'</select></label>'+
      '<div class="entryactions">'+button('close','Cancelar','btn')+'<button class="add" type="submit">Salvar situação</button></div></form>');
  }
  if(btn.dataset.act==='registrytab'&&!dialog.open&&Object.hasOwn(registryTabsFor(a),btn.dataset.v)){
    registryView(a).tab=btn.dataset.v;
    render();$('#registry-tabs [aria-selected="true"]')?.focus?.({preventScroll:true});
  }
});

document.addEventListener('keydown',e=>{
  const button=e.target.closest?.('#registry-tabs [role="tab"]');
  if(!button||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
  const tabs=[...button.parentElement.querySelectorAll('[role="tab"]')],i=tabs.indexOf(button);
  const next=e.key==='Home'?0:e.key==='End'?tabs.length-1:(i+(e.key==='ArrowLeft'?-1:1)+tabs.length)%tabs.length;
  e.preventDefault();tabs[next].click();
});

document.addEventListener('submit',e=>{
  if(e.target.id==='registrystatusform'){
    e.preventDefault();const a=c(),form=e.target;
    if(a?.id!==form.dataset.sheet||characterPage()!=='Registro'||!canEditRegistryStatus())return;
    const status=String(new FormData(form).get('status')||''),next={...a.registry};
    if(status&&!Object.hasOwn(registryStatuses,status))return;
    if(status)next.status=status;else delete next.status;
    const changed=registryCommit(a,next);dialog.close();render();if(changed)notify('Situação registrada.');return;
  }
  const form=e.target;if(form.id!=='registryform')return;
  e.preventDefault();
  const a=c();if(a?.id!==form.dataset.sheet||characterPage()!=='Registro')return;
  const section=form.dataset.section||'identity',spec=registrySections[section];if(!spec)return;
  const data=new FormData(form),name=section==='identity'?String(data.get('name')||'').trim():a.name,registry={...a.registry};
  if(!name||name.length>72){form.querySelector('[role="alert"]').textContent='Informe um nome de até 72 caracteres.';return}
  for(const [key,label,max] of spec.fields){
    const value=String(data.get(key)||'').trim();
    if(value.length>max){form.querySelector('[role="alert"]').textContent=label+' pode ter até '+max+' caracteres.';return}
    if(value)registry[key]=value;else delete registry[key];
  }
  if(section==='identity'){
    if(registry.fullName===name)delete registry.fullName;
    const treatment=data.get('photoFilter');
    if(treatment==='bw')delete registry.photoFilter;
    else if(treatment&&Object.hasOwn(registryPhotoFilters,treatment))registry.photoFilter=treatment;
  }
  const changed=registryCommit(a,registry,name);dialog.close();render();if(changed)notify('Registro salvo.');
});
