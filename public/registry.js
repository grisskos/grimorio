const registryFields=[['age','Idade',64],['scars','Cicatrizes',2000],['fears','Medos',2000],
  ['personality','Personalidade',2000],['story','História',12000]];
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
function registryHeader(a,campaign,brand,annex=''){
  return '<header class="registry-header"><div class="registry-headline"><span class="registry-seal" aria-hidden="true">'+registryEmblem(brand)+'</span><div>'+
    '<p class="registry-kind">'+esc(brand.name||'Arquivo de Feiticeiros')+'</p><h1 id="registry-title">Registro</h1>'+
    (brand.subtitle?'<p class="registry-subtitle">'+esc(brand.subtitle)+'</p>':'')+'</div></div>'+
    '<div class="registry-issue">'+(campaign?.name?'<p class="registry-campaign"><span>Campanha</span><b>'+esc(campaign.name)+'</b></p>':'')+
    '<p><span>Documento nº</span> <b>'+registryDocumentNumber(a)+'</b></p><p class="registry-clearance">'+esc(brand.classification||'Acesso restrito')+'</p>'+
    (annex?'<p>'+esc(annex)+'</p>':'')+'</div></header>';
}

function registryText(value){
  return typeof value==='string'&&value.trim()?'<p>'+esc(value)+'</p>':'<p class="registry-empty">Sem registro</p>';
}

function renderRegistry(a){
  const data=a.registry||{},campaign=sheetCampaign(a),portrait=portraitOf(a);
  const brand=registryBrand(campaign);
  const origin=originLabel(a)||'Sem registro',clan=originClan(a),classes=classEntries(a);
  const style=Rules.isRestricted(a)?martialStyles(a)[0]?.name:'';
  const classification='<aside class="registry-note" aria-label="Anotação sobre a origem e a especialização"><dl>'+
    '<dt>Origem</dt><dd>'+esc(origin+(clan?' · Clã '+clan:''))+'</dd>'+
    '<dt>'+(classes.length>1?'Especializações':'Especialização')+'</dt><dd><ul>'+classes.map(([name,level])=>
      '<li>'+esc(name)+(classes.length>1?' <b>'+esc(level)+'</b>':'')+'</li>').join('')+'</ul></dd>'+
    (style?'<dt>Técnica marcial</dt><dd>'+esc(style)+'</dd>':'')+'</dl></aside>';
  $('#main').innerHTML='<div class="registry-page"><nav class="registry-tools" aria-label="Registro do personagem">'+
    '<a class="btn pagelink" href="#ficha">Voltar à ficha</a>'+button('registryedit',icon('edit')+'Editar registro','btn')+'</nav>'+
    '<article class="registry-paper" aria-labelledby="registry-title" style="--reg-brand:'+brand.color+'">'+registryHeader(a,campaign,brand)+
    '<div class="registry-grid"><section class="registry-identity" aria-label="Identificação"><dl>'+
    '<dt>Nome</dt><dd class="registry-name">'+esc(a.name)+'</dd><dt>Idade</dt><dd class="registry-age">'+
    (data.age?esc(data.age):'<span class="registry-empty">Sem registro</span>')+'</dd></dl></section>'+
    '<figure class="registry-photo">'+(portrait?portraitArt(a):'<div class="registry-no-photo">'+icon('user')+'</div>')+
    '<figcaption>'+(portrait?'Retrato de identificação':'Sem retrato')+'</figcaption></figure>'+
    '<div class="registry-observations">'+registryFields.slice(1,4).map(([key,label])=>'<section><h2>'+label+'</h2>'+registryText(data[key])+'</section>').join('')+'</div>'+
    classification+'</div><section class="registry-history"><h2>História</h2>'+registryText(data.story)+'</section>'+
    '<footer class="registry-footer"><div class="registry-signature"><span>Assinado por</span>'+
    (campaign?.registrySigner?'<b class="registry-autograph">'+esc(campaign.registrySigner)+'</b>':'<b class="registry-empty">Sem assinatura</b>')+
    '</div><div class="registry-seal" aria-hidden="true">'+registryEmblem(brand)+'</div></footer></article></div>';
}

function registryForm(a){
  const data=a.registry||{};
  const input=(key,label,max)=>'<label>'+label+'<textarea name="'+key+'" maxlength="'+max+'" rows="'+(key==='story'?9:3)+'">'+esc(data[key])+'</textarea></label>';
  openModal('Editar registro','<form id="registryform" class="form" data-sheet="'+esc(a.id)+'"><div class="fgrid">'+
    field('Nome','name',a.name,'text','required maxlength="72"')+
    field('Idade','age',data.age||'','text','maxlength="64" placeholder="Ex.: 19 anos"')+'</div>'+
    registryFields.slice(1).map(([key,label,max])=>input(key,label,max)).join('')+
    '<p class="attackerror" role="alert"></p><div class="entryactions">'+button('close','Cancelar','btn')+
    '<button class="add" type="submit">Salvar registro</button></div></form>');
}

document.addEventListener('click',e=>{
  const btn=e.target.closest('[data-act]'),a=c();
  if(btn?.dataset.act==='registryedit'&&a&&characterPage()==='Registro')registryForm(a);
});

document.addEventListener('submit',e=>{
  const form=e.target;if(form.id!=='registryform')return;
  e.preventDefault();
  const a=c();if(a?.id!==form.dataset.sheet||characterPage()!=='Registro')return;
  const data=new FormData(form),name=String(data.get('name')||'').trim(),registry={};
  if(!name||name.length>72){form.querySelector('[role="alert"]').textContent='Informe um nome de até 72 caracteres.';return}
  for(const [key,label,max] of registryFields){
    const value=String(data.get(key)||'').trim();
    if(value.length>max){form.querySelector('[role="alert"]').textContent=label+' pode ter até '+max+' caracteres.';return}
    if(value)registry[key]=value;
  }
  a.name=name;a.registry=registry;
  save();dialog.close();render();notify('Registro salvo.');
});
