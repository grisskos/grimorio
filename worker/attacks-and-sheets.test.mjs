import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import {validSheet} from './sheet-validation.mjs';

const read=file=>readFileSync(new URL('../public/'+file,import.meta.url),'utf8');

function app(records=[]){
  const nodes=new Map(),listeners=new Map(),elementEvents=new Map(),requests=[];
  const node=id=>{
    if(!nodes.has(id)){
      const attributes=new Map(),classes=new Set();
      nodes.set(id,{
        innerHTML:'',textContent:'',dataset:{},elements:{attackAttr:{}},
        addEventListener(event,fn){elementEvents.set(id+':'+event,fn)},
        setAttribute(name,value){attributes.set(name,value)},removeAttribute(name){attributes.delete(name)},getAttribute:name=>attributes.get(name),
        classList:{add(){},remove(){},toggle(name,force){if(force)classes.add(name);else classes.delete(name)},contains:name=>classes.has(name)},
        showModal(){this.open=true},close(){this.open=false},
        append(){},remove(){},closest:()=>null,replaceChildren(){},replaceWith(){},querySelector:selector=>node(id+' '+selector),getBoundingClientRect:()=>({left:10,right:80,top:10,bottom:80})
      });
    }
    return nodes.get(id);
  };
  const context=vm.createContext({
    document:{documentElement:node('html'),body:node('body'),querySelector:selector=>
      selector==='#combat-initiative'&&!node('#main').innerHTML.includes('id="combat-initiative"')?null:node(selector),
      querySelectorAll:()=>[],createElement:()=>({setAttribute(){}}),
      addEventListener(event,fn){listeners.set(event,[...listeners.get(event)||[],fn])}},
    localStorage:{getItem:()=>null,setItem(){},removeItem(){}},location:{hash:''},
    crypto:globalThis.crypto,structuredClone,URLSearchParams,initAuth(){},addEventListener(){},
    setInterval(){},clearInterval(){},setTimeout(){},clearTimeout(){},matchMedia:()=>({matches:true}),
    FormData:class {constructor(form){const entries=Object.entries(form.data);entries.get=name=>form.data[name]??null;return entries}},
    apiFetch:async (path,options)=>{
      requests.push({path,options});
      return {ok:true,json:async()=>path==='/api/session'?{gm:false,account:'teste'}:{account:'teste',records,cursor:null}};
    }
  });
  context.window=context;
  const run=source=>vm.runInContext(source,context);
  for(const [,file] of read('mestre/index.html').matchAll(/<script defer src="\/?([^"]+)"/g)){
    if(!file.startsWith('https:')&&file!=='auth.js')vm.runInContext(read(file),context,{filename:file});
  }
  return {run,node,requests,
    elementEvent(id,event,props={}){elementEvents.get(id+':'+event)({target:node(id),...props})},
    click(act,v='',data={},check=null){
      const control={dataset:{act,v,...data},closest:selector=>check&&selector==='.hit-control'?{querySelector:()=>check}:null};
      const target={closest:selector=>selector==='[data-act]'?control:null};
      for(const listener of listeners.get('click'))listener({target});
    },
    toggleAbility(ref,open=true){
      const root={dataset:{abilityView:run('abilityView.scope')}};
      const detail={innerHTML:'',firstElementChild:null};
      const target={open,isConnected:true,dataset:{abilityRow:'sheet/'+ref,abilityPlace:'sheet',key:ref},
        parentElement:{dataset:{abilityRef:ref}},closest:()=>root,querySelector:()=>detail};
      for(const listener of listeners.get('toggle'))listener({target});
      return detail.innerHTML;
    },
    change(form,name){for(const listener of listeners.get('change'))listener({target:{form,name,dataset:{}}})},
    submit(form){for(const listener of listeners.get('submit'))listener({target:form,preventDefault(){}})}
  };
}

test('liberações opcionais de técnica são alternativas às aptidões e isoladas por campanha',()=>{
  const a=app();
  a.run(`const actor=fresh();actor.level=7;actor.trained['Feitiçaria']=2;actor.techniques=[{id:'t',name:'Vento',spells:[]}];
    state={sheets:[actor],active:actor.id}; const campaign={id:'mesa',house:{noAptLevels:true}};
    characterCampaigns.set(actor.id,campaign);`);
  for(const [stage,level] of [['incomplete',8],['complete',12],['maximum',18],['barrierless',20]]){
    a.run('actor.level='+ (level-1));
    assert.equal(a.run(`techniqueUnlock(actor,'${stage}').allowed`),false);
    a.run('actor.level='+level);
    assert.equal(a.run(`techniqueUnlock(actor,'${stage}').allowed`),true);
  }
  a.run("campaign.house={};actor.level=20");
  for(const stage of ['incomplete','complete','maximum','barrierless'])assert.equal(a.run(`techniqueUnlock(actor,'${stage}').allowed`),false);
  a.run("actor.level=13;actor.abilities=['tecnica-maxima'];actor.aptitudes={BAR:3,DOM:3}");
  assert.equal(a.run("techniqueUnlock(actor,'maximum').allowed"),true);
  a.run("actor.level=10;actor.abilities.push('tecnicas-de-barreira','expansao-de-dominio-incompleta','expansao-de-dominio-completa')");
  assert.equal(a.run("techniqueUnlock(actor,'complete').allowed"),true);
  a.run("campaign.house={noAptLevels:true};actor.level=12;actor.domains=[{id:'original',name:'Domínio',description:'Texto',themeColor:'#AABBCC',effects:[{name:'Efeito'}]}]");
  a.submit({id:'domainform',data:{name:'Domínio',description:'Texto',stage:'complete',themeColor:'#AABBCC',effect0Name:'Efeito'}});
  assert.equal(a.run('actor.domains[0].id'),'original');
  assert.equal(a.run('actor.domains[0].stage'),'complete');
  assert.equal(a.run('actor.domains[0].themeColor'),'#AABBCC');
  a.run("actor.abilities=[];characterCampaigns.set(actor.id,{id:'outra',house:{}})");
  assert.equal(a.run("techniqueUnlock(actor,'complete').allowed"),false);
  assert.match(a.run('domainPanel(actor)'),/Domínio/);
  assert.equal(a.run('actor.domains[0].stage'),'complete');
});

test('caderno pessoal migra uma vez, preserva conteúdo e escapa HTML',()=>{
  const a=app();
  a.run("const actor=fresh();actor.notes='Texto antigo\\n\\n<script>alert(1)</script>';state={sheets:[actor],active:actor.id};const legacy=actor.notes");
  assert.equal(a.run("personalNotebook(actor).notes[0].content===legacy"),true);
  assert.equal(a.run("personalNotebook(actor).notes.length"),1);
  assert.equal(a.run("Object.hasOwn(actor,'notes')"),false);
  assert.equal(validSheet(a.run('({sheet:actor,summary:summary(actor),revision:null})')),true);
  const html=a.run("renderNoteText('# Título\\n**Negrito**\\n*Itálico*\\n++Sublinhado++\\n- [x] Tarefa\\n- item\\n1. número\\n> Citação\\n---\\n<script>x</script>',true)");
  for(const markup of ['<strong>','<em>','<u>','<ol>','<ul>','<blockquote>','<hr>','checked','&lt;script&gt;'])assert.ok(html.includes(markup),markup);
  assert.doesNotMatch(html,/<script>/);
});

test('caderno apresenta ações e detalhes conforme as permissões e escapa a prévia editorial',()=>{
  const a=app();
  a.run(`const note={id:'registro',title:'<b>Registro</b>',content:'**Pista** <script>alert(1)</script>',category:'default-5',scope:'announcements',
    author:'Mestre',updatedBy:'Mestre',createdAt:1,updatedAt:2,pinned:true,archived:false,locked:true,edit:false,remove:false};
    const book={mode:'collaborate',notes:[note],categories:[]},ctx={master:false,table:'mesa',view:{scope:'announcements',detailsFor:note.id}};`);
  const readonly=a.run('noteReader(ctx,book,note,null,{})');
  assert.match(readonly,/Bloqueada/);
  assert.match(readonly,/Última edição/);
  assert.doesNotMatch(readonly,/data-act="note-(edit|delete|lock|pin|copy)"/);
  assert.doesNotMatch(readonly,/<script>/);
  assert.match(a.run('noteList(ctx,book,[note],note)'),/&lt;b&gt;Registro&lt;\/b&gt;/);
  assert.match(a.run('noteList(ctx,book,[note],note)'),/&lt;script&gt;/);
  a.run('ctx.master=true;note.edit=true;note.remove=true');
  const master=a.run('noteReader(ctx,book,note,null,{})');
  for(const action of ['edit','pin','lock','delete','copy'])assert.match(master,new RegExp('data-act="note-'+action+'"'));
  assert.match(master,/Desbloquear/);
});

test('campanha desativada suspende tipos homebrew e automações sem apagar registros',()=>{
  const a=app();
  a.run(`const actor=fresh();actor.level=22;actor.legendary=true;
    const campaign={id:'mesa',house:{legendary:true},mechanics:{enabled:{defenses:true,damageTypes:true,effects:true,overflow:true},
      types:[{id:'hb-teste',name:'Especial',color:'#AABBCC'}]}};
    characterCampaigns.set(actor.id,campaign);
    actor.custom=[{id:'regra',name:'Regra',category:'Personalizada',mechanicalEffects:[{id:'efeito',trigger:'damage',op:'type',type:'hb-teste',cost:0}]}];
    actor.abilities=['regra'];
    actor.defenses=[{id:'rd1',source:'manual',when:'always',kind:'rd',value:2,types:['hb-teste']}];
    state={sheets:[actor],active:actor.id};`);
  assert.equal(a.run("damageMark(actor,'hb-teste').name"),'Especial');
  assert.equal(a.run("availableMechanicalEffects(actor,['damage']).length"),1);
  assert.equal(a.run('currentDefenses(actor,liveResources(actor)).length'),1);
  a.run('campaign.mechanics.enabled.damageTypes=false;campaign.house={}');
  assert.equal(a.run("damageMark(actor,'hb-teste')"),undefined);
  assert.equal(a.run("availableMechanicalEffects(actor,['damage']).length"),0);
  assert.equal(a.run('currentDefenses(actor,liveResources(actor)).length'),0);
  assert.throws(()=>a.run("previewTypedDamage(actor,[{type:'hb-teste',amount:10}],{})"),/não está disponível/);
  assert.equal(a.run('legendaryActive(actor)'),false);
  assert.equal(a.run('actor.level'),22);
  assert.equal(a.run('actor.defenses.length'),1);
  a.run('campaign.mechanics.enabled.damageTypes=true;campaign.house.legendary=true');
  assert.equal(a.run("availableMechanicalEffects(actor,['damage']).length"),1);
  assert.equal(a.run('currentDefenses(actor,liveResources(actor)).length'),1);
});

test('importador diferencia títulos exatos, conserva continuação entre páginas e correções manuais',()=>{
  const a=app();
  a.run(`const metadata={},targets=[{key:'treino',name:'Treinamento em Controle',page:90},{key:'treino2',name:'Treinamento em Controle Avançado',page:91}];
    const lines=[{page:90,text:'Treinamento em Controle. Você é treinado para realizar invocações com maior'},
      {page:90,text:'eficiência. Ao obter esta habilidade, você:'},{page:91,text:'• Pode realizar uma ação complexa.'},
      {page:91,text:'Treinamento em Controle Avançado. Outra descrição precisa e completa.'},{page:91,mark:'head',text:'Outra seção'}];
    const parsed=BookParse.runIn(lines,targets,new Set(),metadata);`);
  assert.match(a.run('parsed.treino'),/ação complexa/);
  assert.doesNotMatch(a.run('parsed.treino'),/Outra descrição/);
  assert.equal(a.run('metadata.treino.status'),'complete');
  a.run("const sources={},texts={};matchBookEntries([{key:'x',name:'Habilidade',page:10}],[{name:'Habilidade',page:9,text:'Primeira'},{name:'Habilidade',page:11,text:'Segunda'}],texts,sources)");
  assert.equal(a.run('sources.x.status'),'ambiguous');
  a.run("bookData().texts.x='Texto anterior';bookData().manual.x='Correção conferida';applyBookResult('regras',{texts:{x:'Nova extração'},sources:{x:{status:'incomplete'}}})");
  assert.equal(a.run("bookEntry('x').text"),'Correção conferida');
  assert.equal(a.run("bookEntry('x').status"),'manual');
  a.run("delete bookData().manual.x;bookData().texts.antigo='Texto não verificado'");
  assert.equal(a.run("bookEntry('x').status"),'incomplete');
  assert.equal(a.run("bookEntry('antigo').status"),'legacy');
});

test('habilidades agrupam multiclasse e referenciam favoritos sem duplicar efeitos',()=>{
  const {run}=app();
  run([
    "const actor=fresh();actor.level=20;actor.className='Especialista em Combate'",
    "actor.multi=[{cls:actor.className,level:14},{cls:'Especialista em Técnica',level:6}]",
    "state={sheets:[actor],active:actor.id}",
    "const acquired=Rules.abilities.filter(x=>x.category==='Especialização'&&actor.multi.some(m=>m.cls===x.className)).slice(0,55)",
    "actor.abilities=acquired.map(x=>x.id)",
    "actor.custom=[{id:'minha-habilidade',name:'Habilidade de teste',description:'Descrição original',level:2,category:'Personalizada'}]",
    "actor.abilities.push('minha-habilidade')",
    "const effects=JSON.stringify(liveResources(actor)),count=known(actor).length",
    "const origin=traits(actor)[0],automatic=known(actor).find(x=>x.category==='Base'),selected=acquired[1]",
    "actor.abilityFavorites=[abilityRef(origin),abilityRef(automatic),selected.id,'minha-habilidade']"
  ].join(';\n'));
  const html=run('abilitiesBody(actor)');
  assert.ok(run('count')>50);
  assert.ok(run('JSON.stringify(liveResources(actor))===effects&&known(actor).length===count'));
  assert.match(run('abilityRef(origin)'),/^origem-regra:Inato:\d+$/);
  assert.match(html,/data-ability-category="favorites"[\s\S]*minha-habilidade[\s\S]*data-ability-category="base"/);
  assert.match(html,/data-ability-tone="origin"/);
  assert.match(html,/<h4>Especialista em Combate<\/h4>/);
  assert.match(html,/<h4>Especialista em Técnica<\/h4>/);
  const moved=run("moveAbilityFavorite(actor.abilityFavorites,'minha-habilidade',selected.id).slice(-2).join('|')");
  assert.equal(moved,run("'minha-habilidade|'+selected.id"));
  run("actor.abilities=actor.abilities.filter(id=>id!==selected.id);reconcile(actor)");
  assert.equal(run('actor.abilityFavorites.includes(selected.id)'),false);
});

test('aba vazia e catálogo por nível mantêm busca, categorias e controles originais',()=>{
  const {run,node,click}=app();
  run("const actor=fresh();state={sheets:[actor],active:actor.id};const knownForTest=known;known=()=>[]");
  assert.match(run('abilitiesBody(actor)'),/0 habilidades na ficha/);
  assert.doesNotMatch(run('abilitiesBody(actor)'),/data-ability-category="favorites"/);
  run("known=knownForTest;actor.className='Especialista em Combate';actor.level=20");
  node('#catq').value='';
  click('catalog','Especialização');
  assert.match(node('#dialogbody').innerHTML,/aria-label="Buscar habilidade"/);
  const html=node('#catlist').innerHTML;
  assert.match(html,/catalog-level-number" aria-hidden="true">02<\/span>[\s\S]*Habilidades de 2º nível/);
  assert.match(html,/class="btn catalog-learn" data-act="learn"/);
  assert.ok(html.indexOf('Habilidades de 2º nível')<html.indexOf('Habilidades de 4º nível'));
  const example=run("Rules.abilities.find(x=>x.className===actor.className&&x.category==='Especialização'&&Rules.eligible(actor,x)).name");
  node('#catq').value=example.normalize('NFD').replace(/\p{M}/gu,'').toUpperCase();
  run('catalogList({resetScroll:true})');
  assert.ok(node('#catlist').innerHTML.includes(example));
  assert.equal(node('#catlist').scrollTop,0);
});

test('origem homebrew recolhe a descrição e abre características no formato da aba Habilidades',()=>{
  const {run,toggleAbility}=app();
  run(`const actor=fresh();actor.origin=CUSTOM_ORIGIN;actor.level=3;
    actor.customOrigin={name:'Personificação <do Pecado>',description:'Origem com <b>bônus</b>',traits:[
      {id:'pacto',name:'Pacto',description:'Descrição do pacto',level:1},
      {id:'futuro',name:'Despertar',description:'Traço futuro',level:5}
    ]};state={sheets:[actor],active:actor.id}`);
  const html=run('abilitiesBody(actor)');
  assert.match(html,/data-ability-category="custom-origin" data-default-open="false"><summary>/);
  assert.match(html,/Personificação &lt;do Pecado&gt;[\s\S]+Origem com &lt;b&gt;bônus&lt;\/b&gt;/);
  assert.match(html,/data-act="coedit"[\s\S]+data-act="cotraitnew"/);
  assert.equal(html.split('data-ability-row="sheet/origem-pacto"').length-1,1);
  assert.doesNotMatch(html,/Descrição do pacto|Despertar/);
  assert.match(toggleAbility('origem-pacto'),/Descrição do pacto[\s\S]+data-act="cotraitedit"[\s\S]+data-act="cotraitremove"/);
  assert.match(run('abilitiesBody(actor)'),/data-sheet-entry="ability:origem-pacto" open/);
  toggleAbility('origem-pacto',false);
  assert.doesNotMatch(run('abilitiesBody(actor)'),/Descrição do pacto/);
});

test('Escudo cadastra e edita um ataque privado, e só dobra os dados-base no crítico',()=>{
  const ui=app(),{run,node,click,submit,requests}=ui;
  run(`const savedMasterAttacks=new Map();
    localStorage.getItem=id=>savedMasterAttacks.get(id)||null;
    localStorage.setItem=(id,value)=>savedMasterAttacks.set(id,value);
    showRoll=()=>{};rnd=()=>3;gmView=true;permitted=true;authenticated=true`);
  const form=(id,values)=>({id:'gm-attack-form',dataset:{id},elements:Object.fromEntries(
    Object.entries(values).map(([key,value])=>[key,{value}])),querySelector:()=>node('.attackerror')});
  click('gm-attack-new');
  assert.match(node('#dialogbody').innerHTML,/Dados-base/);
  const fields={name:'Golpe do NPC',hit:'1d20 + 6',base:'2d6',mods:'+4',extra:'1d4'};
  submit(form('',fields));
  assert.match(node('#gm-attacks').innerHTML,/Golpe do NPC/);
  const id=run('masterAttacks()[0].id');
  const advantage={checked:true,defaultChecked:false};
  click('gm-attack-hit',id,{},advantage);
  assert.match(run('masterRolls[0].expr'),/2d20 com vantagem/);
  assert.equal(run('masterRolls[0].total'),9);
  assert.equal(advantage.checked,false);
  click('gm-attack-critical',id);
  assert.equal(run('masterRolls[0].total'),19);
  assert.equal(run('masterRolls[0].visibility'),'Privada');
  assert.equal(requests.filter(request=>request.options?.method==='POST').length,0);
  submit(form(id,{...fields,name:'Golpe revisado'}));
  assert.equal(run('masterAttacks().length'),1);
  assert.match(node('#gm-attacks').innerHTML,/Golpe revisado/);
  click('gm-attack-confirm',id);
  assert.equal(run('masterAttacks().length'),0);
});

test('personalizadas dos quatro tipos podem ser editadas na ficha e excluídas da lista após retirar',async()=>{
  const ui=app(),{run,node,click,submit,requests}=ui;
  run("const actor=fresh();actor.level=22;state={sheets:[actor],active:actor.id};authenticated=true;render()");
  const form={sheet:run('actor.id'),core:'primary'};
  node('#catq').value='';
  for(const kind of ['Especialização','Aptidão','Talento','Lendária']){
    click('catalog',kind==='Lendária'?'Lendário':kind);
    click('custom');
    assert.match(node('#dialogbody').innerHTML,new RegExp('<option value="'+kind+'" selected>'));
    submit({id:'custom',dataset:{...form,entry:'',from:'catalog'},
      data:{name:'Poder da mesa',description:'Original',category:kind,level:kind==='Lendária'?'22':'1'}});
    const id=run('actor.custom[0].id');
    assert.equal(run('actor.abilities[0]'),id);
    const editButton=new RegExp('data-act="customedit" data-v="sheet/'+id+'"');
    assert.doesNotMatch(node('#main').innerHTML,editButton);
    assert.match(ui.toggleAbility(id),editButton);
    click('customedit','sheet/'+id);
    assert.match(node('#dialogbody').innerHTML,/name="name" value="Poder da mesa"/);
    assert.match(node('#dialogbody').innerHTML,/>Original<\/textarea>/);
    submit({id:'custom',dataset:{...form,entry:id,from:'sheet'},
      data:{name:'Poder revisado',description:'<b>Revisão</b>',category:kind,level:kind==='Lendária'?'22':'2'}});
    assert.equal(run('actor.custom[0].id'),id);
    assert.equal(run('actor.abilities[0]'),id);
    assert.match(node('#main').innerHTML,/&lt;b&gt;Revisão&lt;\/b&gt;/);
    if(kind==='Lendária')assert.ok(run('actor.custom[0].legendary && !Rules.eligible({...actor,level:21},actor.custom[0])'));
    run(`actor.abilityUses=[{key:'${id}',max:2,spent:1,rest:'manual'}];actor.sheetPins=['ability:${id}','ability:outra']`);
    click('forget',id);
    assert.equal(run('actor.abilities.length'),0);
    assert.equal(run('actor.custom.length'),1);
    click('catalog',kind==='Lendária'?'Lendário':kind);
    assert.match(node('#catlist').innerHTML,/<details class="ability compact-ability"><summary>/);
    assert.match(node('#catlist').innerHTML,new RegExp('data-act="customremove" data-v="catalog/'+id+'"'));
    click('customremove','catalog/'+id);
    assert.match(node('#dialogbody').innerHTML,/Excluir <strong>Poder revisado<\/strong>/);
    assert.equal(run('actor.custom.length'),1);
    submit({id:'customdelete',dataset:{...form,entry:id,from:'catalog'},data:{}});
    assert.equal(run('actor.custom.length'),0);
    assert.equal(run('actor.abilityUses.length'),0);
    assert.equal(run('actor.sheetPins.join()'),'ability:outra');
    assert.doesNotMatch(node('#catlist').innerHTML,/Poder revisado/);
  }
  click('catalog','Talento');click('custom');
  submit({id:'custom',dataset:{...form,entry:'',from:'catalog'},
    data:{name:'Talento para guardar',description:'Válido.',category:'Talento',level:'1'}});
  await run('flush()');
  const payload=JSON.parse(requests.find(call=>call.options?.method==='PUT').options.body);
  assert.equal(validSheet(payload),true);
  const reopened=app([{...payload,id:payload.sheet.id,revision:'1'}]);
  await reopened.run('startAccount()');
  assert.equal(reopened.run('c().custom.map(x=>x.name).join()'),'Talento para guardar');
});

test('gerenciar personalizadas alcança registros bloqueados e legados e respeita o núcleo ativo',()=>{
  const ui=app(),{run,node,click,submit}=ui;
  run(`const actor=fresh();actor.origin=mutantOrigin;actor.custom=[
    {id:'legado',name:'Poder legado',category:'Personalizada',description:'Antigo.'},
    {id:'futuro',name:'Poder futuro',category:'Especialização',level:20,description:'Bloqueado.'},
    {id:'eterno',name:'Poder eterno',category:'Lendária',level:22,description:'Guardado.',legendary:true}
  ];state={sheets:[actor],active:actor.id};render()`);
  const form={sheet:run('actor.id'),core:'primary',from:'manage'};
  node('#catq').value='';
  node('#locked').checked=false;
  click('catalog','Especialização');
  assert.match(node('#dialogbody').innerHTML,/Gerenciar personalizadas/);
  assert.doesNotMatch(node('#catlist').innerHTML,/Poder futuro|Poder eterno/);
  click('custommanage');
  assert.match(node('#dialogbody').innerHTML,/Poder legado[\s\S]+Poder futuro[\s\S]+Poder eterno/);
  assert.equal(node('#dialogbody').innerHTML.split('<details class="ability compact-ability"><summary>').length-1,3);
  click('customedit','manage/futuro');
  submit({id:'custom',dataset:{...form,entry:'futuro'},
    data:{name:'Aptidão arquivada',description:'Descrição nova',category:'Aptidão',level:'1'}});
  assert.equal(run('actor.custom[1].category'),'Aptidão');
  assert.equal(run('actor.abilities.length'),0);
  click('customremove','manage/legado');
  click('customback','manage');
  assert.match(node('#dialogbody').innerHTML,/Poder legado/);
  click('customremove','manage/eterno');
  run("activateCore(actor,'second',{...fresh(),className:'Suporte'})");
  const deleteForm={id:'customdelete',dataset:{...form,entry:'eterno'},data:{}};
  submit(deleteForm);
  assert.equal(run('actor.cores.primary.custom.length'),3);
  run("activateCore(actor,'primary')");
  submit(deleteForm);
  assert.deepEqual(Array.from(run('actor.custom.map(x=>x.id)')),['legado','futuro']);
  assert.doesNotMatch(node('#dialogbody').innerHTML,/Poder eterno/);
  run("actor.abilities=['legado'];actor.picks={legado:'FOR'};actor.choices={legado:['Opção']};render()");
  click('customremove','sheet/legado');
  submit({id:'customdelete',dataset:{...form,from:'sheet',entry:'legado'},data:{}});
  assert.equal(run("actor.abilities.length || actor.picks.legado || actor.choices.legado || actor.custom.some(x=>x.id==='legado')"),false);
  assert.doesNotMatch(node('#main').innerHTML,/Poder legado/);
});

test('relações mostram três pontos, escapam nomes e acompanham a troca de núcleo',()=>{
  const a=app();
  a.run(`
    const actor=fresh();actor.origin=mutantOrigin;
    actor.relationships=[{id:'guia',name:'<img src=x onerror=alert(1)>',title:'<b>Pacto</b>',nickname:'Apelido',note:'<b>Uma nota</b>',
      kind:'npc',attitude:'negative',level:2}];
    state={sheets:[actor],active:actor.id};
    tab='Relações';render();
  `);
  const html=a.node('#main').innerHTML;
  assert.match(html,/data-v="Relações" class="selected"/);
  assert.match(html,/&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.doesNotMatch(html,/<img src=x/);
  assert.match(html,/&lt;b&gt;Uma nota&lt;\/b&gt;/);
  assert.match(html,/class="relationship-title">&lt;b&gt;Pacto&lt;\/b&gt;</);
  assert.doesNotMatch(html,/<b>Pacto<\/b>/);
  assert.match(html,/>Apelido<\/button>/);
  assert.equal(html.match(/class="relationship-point neutral filled"/g).length,2);
  assert.equal(html.match(/class="relationship-point neutral"/g).length,1);
  a.run('actor.relationships[0].rank=-1');
  a.run("actor.relationships[0].spentSession='avulsa:inicial'");
  assert.equal(a.run('relationshipGame(actor,actor.relationships[0]).locked'),true);
  assert.equal(a.run('relationshipGame(actor,actor.relationships[0]).points'),2);
  a.run("actor.npcRelationSession='sessao-seguinte'");
  assert.equal(a.run('relationshipGame(actor,actor.relationships[0]).locked'),false);
  a.run("relationshipView={a:actor,account,gmEdit,thumbs:new Map(),pending:new Set(),directory:{assigned:false,session:'avulsa:sessao-seguinte',npcPoints:{guia:{points:0,slots:[{color:'positive',approved:false},null,null]}}}};render()");
  assert.match(a.node('#main').innerHTML,/Esperando aprovação do mestre/);
  assert.match(a.node('#main').innerHTML,/guia\/cycle-point\/0\/positive/);
  assert.doesNotMatch(a.node('#main').innerHTML,/guia\/approve-point/);
  assert.match(html,/data-act="relationshipadd" data-v="npc"/);
  assert.match(html,/id="relationship-heading-player">Jogadores/);
  assert.match(html,/id="relationship-heading-npc">NPCs/);
  a.run(`
    activateCore(actor,'second',{...fresh(),className:Rules.classes.find(cls=>cls!==actor.className)});
    permitted=true;render();
  `);
  assert.ok(a.run("actor.relationships.length===1 && actor.cores.primary.relationships===undefined"));
  assert.match(a.node('#main').innerHTML,/data-act="relationshipadd" data-v="npc"/);
  assert.match(a.node('#main').innerHTML,/guia\/approve-point\/0\/positive/);
  assert.equal(validSheet(a.run('({sheet:actor,summary:summary(actor),revision:null})')),true);
  assert.equal(validSheet(a.run("({sheet:{...actor,relationships:[{...actor.relationships[0],title:'a'.repeat(61)}]},summary:summary(actor),revision:null})")),false);
  a.run("actor.relationships[0].kind='player';actor.relationships[0].target='a'.repeat(64);actor.relationships.push({...actor.relationships[0],id:'duplicado'})");
  assert.equal(validSheet(a.run('({sheet:actor,summary:summary(actor),revision:null})')),false);
});

test('Registro reutiliza nome, retrato e classificação da ficha e mantém os dados entre núcleos',()=>{
  const a=app();
  a.run(`
    const actor=fresh(),camp={id:'mesa',name:'Campanha <A>',registrySigner:'<b>Assinatura da mesa</b>'};
    actor.name='Nome original';actor.origin=mutantOrigin;actor.className='Especialista em Combate';
    portraitCache.set(actor.id,'data:image/png;base64,YWJj');
    actor.statePortraits={machucado:'data:image/png;base64,ZWZn'};
    state={sheets:[actor],active:actor.id};characterCampaigns.set(actor.id,camp);render();
  `);
  assert.match(a.node('#main').innerHTML,/href="#registro\/[a-f0-9-]+">Registro/);
  a.run("location.hash='#registro/'+actor.id;render()");
  let html=a.node('#main').innerHTML;
  assert.match(html,/id="registry-title">Registro/);
  assert.match(html,/data:image\/png;base64,YWJj/);
  assert.doesNotMatch(html,/data:image\/png;base64,ZWZn/);
  assert.match(html,/Corpo Amaldiçoado Mutante/);
  assert.match(html,/Especialista em Combate/);
  assert.match(html,/&lt;b&gt;Assinatura da mesa&lt;\/b&gt;/);
  a.click('registryedit');
  assert.match(a.node('#dialogbody').innerHTML,/name="name" value="Nome original"/);
  assert.doesNotMatch(a.node('#dialogbody').innerHTML,/name="signer"/);
  const form={id:'registryform',dataset:{sheet:a.run('actor.id')}};
  a.submit({...form,data:{name:'Outro nome',age:'19 anos',scars:'Corte no braço',registrySigner:'Forjado'}});
  a.submit({...form,dataset:{...form.dataset,section:'profile'},data:{fears:'Escuro',personality:'Atenta'}});
  a.submit({...form,dataset:{...form.dataset,section:'history'},data:{story:'Primeiro parágrafo\n\n<script>texto</script>'}});
  html=a.node('#main').innerHTML;
  assert.match(html,/Outro nome/);
  assert.match(html,/19 anos/);
  a.click('registrytab','history');
  assert.match(a.node('#main').innerHTML,/<p>Primeiro parágrafo<\/p><p>&lt;script&gt;texto&lt;\/script&gt;<\/p>/);
  assert.doesNotMatch(a.node('#main').innerHTML,/<script>|Forjado/);
  assert.equal(a.run("activateCore(actor,'second',{...fresh(),className:'Suporte'});actor.registry.age"),'19 anos');
  assert.equal(a.run('actor.cores.primary.registry'),undefined);
  const payload=a.run('({sheet:actor,summary:summary(actor),revision:null})');
  assert.equal(validSheet(payload),true);
  assert.equal(validSheet({...payload,sheet:{...payload.sheet,registry:{story:'x'.repeat(12001)}}}),false);
  assert.equal(validSheet({...payload,sheet:{...payload.sheet,registry:{fears:{text:'x'}}}}),false);
  a.run("characterCampaigns.delete(actor.id);render()");
  assert.match(a.node('#main').innerHTML,/Sem assinatura/);
});

test('a cronologia permite períodos livres, ordenação e exclusão intencionais',()=>{
  const a=app();
  a.run("const actor=fresh();state={sheets:[actor],active:actor.id};location.hash='#registro';render()");
  a.click('registrytab','history');
  const sheet=a.run('actor.id'),form={id:'registryeventform',dataset:{sheet,id:''}};
  a.submit({...form,data:{title:'Despertar',period:'Durante a infância',session:'0',category:'awakening',description:'**Primeiro sinal**'}});
  a.submit({...form,data:{title:'Missão',period:'Depois do inverno',session:'3',category:'mission'}});
  const id=a.run('actor.registry.events[1].id');a.click('registryeventearlier',id);
  assert.equal(a.run('actor.registry.events[0].title'),'Missão');
  assert.match(a.node('#main').innerHTML,/Sessão 0[\s\S]*<strong>Primeiro sinal<\/strong>/);
  a.click('registryeventconfirm',id);
  assert.equal(a.run('actor.registry.events.length'),1);
  assert.equal(validSheet(a.run('({sheet:actor,summary:summary(actor),revision:null})')),true);
});

test('personalização e vínculos do Registro ficam na ficha, sem tocar nas relações mecânicas',()=>{
  const a=app();
  a.run(`const actor=fresh();actor.registry={fullName:'Nome extenso',photoFilter:'original',quote:'Eu volto amanhã.'};
    actor.relationships=[];state={sheets:[actor],active:actor.id};location.hash='#registro';render();
    const initialNumber=registryDocumentNumber(actor),before=JSON.stringify(liveResources(actor));`);
  a.click('registrytab','links');
  a.submit({id:'registrylinkform',dataset:{sheet:a.run('actor.id'),id:''},data:{name:'O guardião',nature:'Vizinho',level:'2',points:'0',
    description:'Mantém a biblioteca.',notes:'<script>nota</script>'}});
  const html=a.node('#main').innerHTML;
  assert.match(html,/O guardião[\s\S]*Nível 2 · Amigo[\s\S]*0 de 3 pontos[\s\S]*&lt;script&gt;nota&lt;\/script&gt;/);
  assert.doesNotMatch(html,/<script>/);
  assert.equal(a.run('actor.relationships.length'),0);
  assert.equal(a.run('JSON.stringify(liveResources(actor))===before'),true);
  a.click('registrytab','identity');
  assert.match(a.node('#main').innerHTML,/Nome extenso/);
  assert.ok(a.node('#main').innerHTML.includes(a.run('initialNumber')));
  assert.equal(validSheet(a.run('({sheet:actor,summary:summary(actor),revision:null})')),true);
});

test('busca da ficha usa acentos, descrições e tipos para localizar entradas existentes',()=>{
  const a=app();
  a.run(`
    const actor=fresh();actor.level=8;actor.attacks=[{id:'golpe',name:'Círculo de Ferro',attack:{baseDice:'2d6'}}];
    actor.heals=[{id:'cura',name:'Cura do ferreiro',formula:'2d6'}];
    actor.abilities=['geada'];actor.custom=[{id:'geada',name:'Círculo de Geada',category:'Personalizada',description:'Bloqueia rotas de fuga.'}];
    actor.techniques=[{id:'tecnica',name:'Dobras',spells:[{id:'garoa',name:'Garoa',level:1,kind:'passive'}],
      maximumSpell:{id:'maxima',name:'Catedral',level:5}}];
    actor.gear=[{id:'pocao',name:'Poção de ferro',type:'consumivel',qty:1,consumable:{recovery:{pv:'3'}}}];
    actor.buffs=[{id:'b',name:'Proteção',note:'Escudo improvisado.'}];
    state={sheets:[actor],active:actor.id};render();
    const index=sheetEntryIndex(actor);
  `);
  assert.match(a.node('#main').innerHTML,/aria-label="Buscar na ficha"/);
  assert.deepEqual(Array.from(a.run("searchSheetEntries(index,'circulo').map(x=>x.key)")),['attack:golpe','ability:geada']);
  assert.equal(a.run("searchSheetEntries(index,'fuga','ability')[0].key"),'ability:geada');
  assert.equal(a.run("searchSheetEntries(index,'ferro','gear')[0].key"),'gear:pocao');
  assert.equal(a.run("searchSheetEntries(index,'escudo','buff')[0].key"),'buff:b');
  assert.equal(a.run("searchSheetEntries(index,'medicina')[0].key"),'skill:Medicina');
  assert.equal(a.run("index.get('skill:Medicina').roll"),null);
  assert.equal(a.run("index.get('spell:garoa').roll"),null);
  assert.equal(a.run("index.has('spell:maxima')"),false);
});

test('atalhos salvam referências por núcleo, mostram o custo e usam a mesma rolagem da ficha',()=>{
  const a=app();
  a.run(`
    const actor=fresh();actor.origin=mutantOrigin;
    actor.attacks=[{id:'golpe',name:'Golpe <b>rápido</b>',attack:{attr:'FOR',baseDice:'1d6',peCost:2}}];
    state={sheets:[actor],active:actor.id};render();
  `);
  assert.doesNotMatch(a.node('#main').innerHTML,/class="sheet-shortcuts"/);
  a.click('sheetfind');
  assert.match(a.node('#dialogbody').innerHTML,/id="sheetfinder-query"/);
  a.click('sheetpin','attack:golpe');
  assert.deepEqual(Array.from(a.run('actor.sheetPins')),['attack:golpe']);
  const dock=a.node('#sheet-shortcuts').innerHTML;
  assert.match(dock,/Golpe &lt;b&gt;rápido&lt;\/b&gt;/);
  assert.match(dock,/<small>2 PE<\/small>/);
  assert.match(dock,/data-act="strike" data-v="a:golpe"/);
  assert.doesNotMatch(dock,/<b>rápido<\/b>/);
  const saved=a.run('({sheet:actor,summary:summary(actor),revision:null})');
  assert.equal(validSheet(saved),true);
  for(const sheetPins of [['attack:golpe','attack:golpe'],['other:golpe'],Array.from({length:9},(_,i)=>'attack:a'+i)]){
    assert.equal(validSheet({...saved,sheet:{...saved.sheet,sheetPins}}),false);
  }
  a.click('close');
  a.click('strike','a:golpe');
  assert.equal(a.run('actor.spent'),2);
  assert.match(a.run('lastRoll.expr'),/Gasto de 2 PE/);
  a.run("activateCore(actor,'second',{...fresh(),className:'Suporte'});render()");
  assert.doesNotMatch(a.node('#main').innerHTML,/class="sheet-shortcuts"/);
  a.run("activateCore(actor,'primary');render()");
  assert.match(a.node('#main').innerHTML,/class="sheet-shortcuts"/);
  a.click('sheetfind','pins');
  a.click('sheetpin','attack:golpe');
  assert.equal(a.run('actor.sheetPins.length'),0);
  assert.equal(a.node('#sheet-shortcuts').innerHTML,'');
});

test('resultado de feitiço abre a aba da técnica correta com sua ficha de detalhes disponível',()=>{
  const a=app();
  a.run(`
    const actor=fresh();actor.level=8;
    actor.techniques=[{id:'a',name:'Primeira',spells:[]},{id:'b',name:'Segunda',spells:[{id:'selo',name:'Selo',level:2}]}];
    state={sheets:[actor],active:actor.id};render();
  `);
  a.click('sheetopen','spell:selo');
  assert.match(a.run('location.hash'),/^#tecnica\//);
  a.run('const landing=takeSheetDestination(location.hash);prepareSheetDestination(landing);render()');
  assert.equal(a.run('landing.key'),'spell:selo');
  assert.equal(a.run('techTab'),'b');
  assert.match(a.node('#main').innerHTML,/data-sheet-entry="spell:selo"/);
});

test('a biblioteca vincula variantes, encontra-as pelo nível próprio e referencia favoritos sem ocupar espaços',()=>{
  const a=app();
  a.run(`
    const actor=fresh();actor.level=13;
    const base={id:'brisa',name:'Brisa',level:1,variants:[{id:'rajada',name:'Rajada',level:3,favorite:true}]};
    actor.techniques=[{id:'vento',name:'Ventos',spells:[base,{id:'passivo',kind:'passive',name:'Aerodinâmica',level:2}]}];
    state={sheets:[actor],active:actor.id};
    const lib=spellLibrary(actor,actor.techniques[0],{cost:0}),view=bookLibraryState(lib.scope);
  `);
  assert.match(a.run('bookResults(lib,view)'),/data-book-entry="brisa"[\s\S]*data-book-branch="brisa"[\s\S]*data-book-entry="rajada"/);
  assert.equal(a.run('actor.techniques[0].spells.length'),2);
  assert.match(a.run('bookQuickLinks(lib,view)'),/data-book-jump="rajada"/);
  assert.doesNotMatch(a.run('bookQuickLinks(lib,view)'),/data-book-entry/);
  a.run("Object.assign(view,{level:'3',category:'variant',query:'brisa',favorites:true})");
  const filtered=a.run('bookResults(lib,view)');
  assert.match(filtered,/Nível 3[\s\S]*Variante de Brisa/);
  assert.doesNotMatch(filtered,/data-book-(?:entry|branch)="brisa"|Aerodinâmica/);
});

test('cores das três habilidades persistem separadas e preservam cálculos, limites e registros antigos',()=>{
  const a=app();
  a.run(`
    const actor=fresh();actor.level=20;actor.house={noAptLevels:true};actor.trained['Feitiçaria']=2;
    const t={id:'vento',name:'Ventos',attr:'INT',basics:'Nota antiga',spells:[{id:'p',name:'Passivo antigo',kind:'passive',level:2}],maximumSpell:{id:'max',name:'Rajada máxima'}};
    actor.techniques=[t];actor.domains=[{id:'barreira',name:'Barreira',effect:'Acerto antigo'}];
    state={sheets:[actor],active:actor.id};location.hash='#tecnica';render();
    const original=JSON.stringify([techNumbers(actor,t),spellsExpected(actor),passiveSpellReduction(actor)]);
  `);
  assert.doesNotMatch(a.node('#main').innerHTML,/<textarea|data-book-hex/);
  a.click('techedit','vento');
  assert.match(a.node('#dialogbody').innerHTML,/type="color"[\s\S]*#E45463/);
  a.submit({id:'techform',dataset:{id:'vento'},data:{name:'Ventos',attr:'INT',basics:'Nota antiga',themeColor:'#aabbcc'}});
  a.submit({id:'spellform',dataset:{id:'max',technique:'vento'},elements:{},data:{name:'Rajada máxima',themeColor:'#ffffff'}});
  a.submit({id:'domainform',data:{name:'Barreira',guaranteedDescription:'Acerto antigo',themeColor:'#000000'}});
  assert.equal(a.run("[t.themeColor,t.maximumSpell.themeColor,actor.domains[0].themeColor].join()"),'#AABBCC,#FFFFFF,#000000');
  assert.equal(a.run('JSON.stringify([techNumbers(actor,t),spellsExpected(actor),passiveSpellReduction(actor)])===original'),true);
  assert.match(a.node('#main').innerHTML,/--book-color:#000000/);
  a.run("bookStoreColor(t,'#FF; background:url(test)','technique')");
  assert.equal(a.run('t.themeColor'),'#AABBCC');
  assert.equal(validSheet(a.run("({sheet:{...actor,techniques:[{...t,themeColor:'invalid'}]},summary:summary(actor),revision:null})")),false);
  assert.equal(validSheet(a.run("({sheet:actor,summary:summary(actor),revision:null})")),true);
  a.run("bookStoreColor(t,'#e45463','technique')");
  assert.equal(a.run('t.themeColor'),undefined);
  assert.equal(a.run('t.maximumSpell.themeColor'),'#FFFFFF');
  assert.equal(a.run('actor.domains.length'),1);
});

test('buffs temporizados expiram no avanço da rodada e consumíveis renovam a duração configurada',()=>{
  const a=app();
  a.run(`
    const actor=fresh(),buff={id:'barreira',name:'Barreira curta',effects:[{t:'pemax',v:3}],rounds:2};
    actor.buffs=[buff,{id:'manual',name:'Manual',active:true,effects:[{t:'defense',v:1}]}];
    state={sheets:[actor],active:actor.id};setBuff(actor,buff,true);tab='Buffs';render();
  `);
  assert.equal(a.run('buff.roundsLeft'),2);
  assert.match(a.node('#main').innerHTML,/2 rodadas restantes/);
  a.click('buffround');
  assert.match(a.node('#main').innerHTML,/1 rodada restante/);
  assert.equal(a.run('liveResources(actor).pe'),7);
  a.click('buffround');
  assert.equal(a.run('liveResources(actor).pe'),4);
  assert.equal(a.run('actor.buffs[1].active'),true);
  assert.equal(a.run('actor.resourceJournal[0].label'),'Avanço de rodada');
  assert.doesNotMatch(a.node('#main').innerHTML,/data-act="buffround"/);
  a.run(`
    const item={id:'pocao',name:'Poção',qty:2,type:'consumivel',consumable:{rounds:3,effects:[{t:'defense',v:2}]}};
    actor.gear=[item];useConsumable(actor,item);advanceBuffRound(actor);useConsumable(actor,item);
  `);
  assert.equal(a.run("actor.buffs.find(b=>b.itemId==='pocao').roundsLeft"),3);
  const payload=a.run('({sheet:actor,summary:summary(actor),revision:null})');
  assert.equal(validSheet(payload),true);
  assert.equal(validSheet({...payload,sheet:{...payload.sheet,buffs:[{rounds:2,roundsLeft:3,active:true}]}}),false);
});

test('contadores gastam e devolvem usos e respeitam a recarga parcial e os núcleos',()=>{
  const a=app();
  a.run(`
    const actor=fresh();actor.origin=mutantOrigin;actor.abilities=['guarda'];
    actor.custom=[{id:'guarda',name:'Guarda com usos',category:'Personalizada'}];
    state={sheets:[actor],active:actor.id};render();
  `);
  a.click('abilityuseconfig','guarda');
  assert.match(a.node('#dialogbody').innerHTML,/Usos recuperados no curto/);
  a.submit({id:'abilityuseform',data:{},dataset:{sheet:a.run('actor.id'),core:'primary',key:'guarda'},
    elements:{max:{value:'3'},rest:{value:'short'},shortGain:{value:'1'}}});
  a.click('abilityuse','guarda');a.click('abilityuse','guarda');a.click('abilityuse','guarda');a.click('abilityuse','guarda');
  assert.equal(a.run('actor.abilityUses[0].spent'),3);
  assert.match(a.node('#main').innerHTML,/0\/3 usos/);
  a.click('abilityreturn','guarda');
  assert.equal(a.run('actor.abilityUses[0].spent'),2);
  a.run(`
    const other={...fresh(),className:'Suporte',abilityUses:[{key:'mitigar',max:2,spent:2,rest:'long'},
      {key:'manual',max:2,spent:1,rest:'manual'}]};
    activateCore(actor,'second',other);shortRest(actor,{});
  `);
  assert.equal(a.run('actor.cores.primary.abilityUses[0].spent'),1);
  assert.equal(a.run('actor.abilityUses[0].spent'),2);
  a.run('longRest(actor)');
  assert.equal(a.run('actor.cores.primary.abilityUses[0].spent'),0);
  assert.equal(a.run('actor.abilityUses[0].spent'),0);
  assert.equal(a.run('actor.abilityUses[1].spent'),1);
  const payload=a.run('({sheet:actor,summary:summary(actor),revision:null})');
  assert.equal(validSheet(payload),true);
  assert.equal(validSheet({...payload,sheet:{...payload.sheet,abilityUses:[{key:'x',max:2,spent:3,rest:'short'}]}}),false);
});

test('histórico permite devolver PV e temporários do ajuste manual mais recente com proteção contra estado antigo',()=>{
  const a=app();
  a.run(`
    const actor=fresh();actor.tempPV=3;
    state={sheets:[actor],active:actor.id};render();
    const preview=resPreview(actor,'pv','sub','5',false);
  `);
  assert.equal(a.run('actor.resourceJournal'),undefined);
  a.run("adjustResource(actor,'pv','sub',5)");
  assert.equal(a.run('actor.damage'),2);
  assert.equal(a.run('actor.tempPV'),0);
  a.click('resourcejournal');
  assert.match(a.node('#dialogbody').innerHTML,/temporários 3 → 0/);
  assert.match(a.node('#dialogbody').innerHTML,/Desfazer último ajuste/);
  a.click('resourceundo',a.run('actor.resourceJournal[0].id'));
  assert.equal(a.run('actor.damage'),0);
  assert.equal(a.run('actor.tempPV'),3);
  assert.match(a.node('#dialogbody').innerHTML,/Desfeito · Ajuste de PV/);
  a.run("adjustResource(actor,'pe','sub',1);actor.peAdjust=3");
  assert.equal(a.run('undoResource(actor,actor.resourceJournal[0].id)'),false);
  a.run(`
    adjustResource(actor,'soul','sub',3);
    trackResources(actor,'Cura da cena',()=>applyRes(actor,'pv','set',0));
  `);
  assert.equal(a.run('actor.resourceJournal[0].label'),'Cura da cena');
  assert.equal(a.run('undoResource(actor,actor.resourceJournal[0].id)'),false);
  const payload=a.run('({sheet:actor,summary:summary(actor),revision:null})');
  assert.equal(validSheet(payload),true);
  assert.equal(validSheet({...payload,sheet:{...payload.sheet,resourceJournal:[{...payload.sheet.resourceJournal[0],at:Infinity}]}}),false);
});

test('Escudo agrupa ações secundárias, mantém os recursos e escapa nomes no card e no combate',()=>{
  const a=app();
  const html=a.run(`
    gmData.mesas={tables:[{id:'mesa',name:'Mesa antiga',house:{lockedSoul:true,stamina:true,relationships:true}}],
      assign:{'escudo/jogador/ficha':'mesa'}};
    const box={value:35,max:60,temp:3};
    gmCard({key:'escudo/jogador/ficha',name:'<b>Adrian</b>',account:'jogador',level:20,ca:36,
      pv:box,pe:box,stamina:box,soul:box,soulDamage:20,soulMaxLoss:10,history:[{name:'Ataque',expr:'1d20',total:10}]});
  `);
  assert.match(html,/data-disclosure="character"><summary[^>]*>[\s\S]*data-act="gmopen"[\s\S]*data-gmmesa=/);
  assert.match(html,/&lt;b&gt;Adrian&lt;\/b&gt;/);
  assert.match(html,/class="gm-resource stamina"/);
  assert.match(html,/70 <small>\/ 90/);
  assert.match(html,/data-disclosure="options"><summary>Opções<\/summary>.*data-act="gmrelations".*data-act="gmsoulmax".*data-act="gmdelete"/);
  assert.match(html,/data-disclosure="rolls"><summary[^>]*>Últimas rolagens <small>1<\/small>/);
  const combat=a.run(`gmCombatPanel({loaded:true,combat:{phase:'initiative',ready:1,total:1,
    entries:[{id:'p',name:'<img src=x>',roll:{total:18,dex:2}}]}})`);
  assert.match(combat,/&lt;img src=x&gt;/);
  assert.match(combat,/1\/1 iniciativas registradas/);
  assert.match(combat,/Começar rodada 1/);
});

test('iniciativa muda em linha no card, restaura o modificador e mantém o turno no Combate',()=>{
  const a=app();
  const row=a.node('#combat-initiative'),notice=row.querySelector('.initiative-label'),roll=row.querySelector('button');
  const modifier=roll.querySelector('.initiative-modifier'),action=roll.querySelector('.initiative-action');
  roll.querySelector('.initiative-value').textContent='+5';
  a.run(`
    const actor=fresh();actor.attrs.DES=20;
    state={sheets:[actor],active:actor.id};
    authenticated=true;account='teste';characterCampaigns.set(actor.id,{id:'mesa',house:{}});
    playerEncounter={sheet:actor.id,owner:account,table:'mesa',combat:null,loading:true};render();
  `);
  assert.match(a.node('#main').innerHTML,/id="combat-initiative".*>\+5<.*class="initiative-action" hidden/);
  assert.equal(notice.textContent,'Iniciativa');
  a.run("playerEncounter.combat={phase:'initiative',mine:{id:'me'}};paintPlayerEncounter()");
  assert.equal(notice.textContent,'O mestre pediu sua iniciativa.');
  assert.equal(row.classList.contains('is-requested'),true);
  assert.equal(a.node('#playercombat').hidden,true);
  assert.equal(modifier.hidden,true);
  assert.equal(action.hidden,false);
  assert.equal(roll.getAttribute('aria-label'),'Rolar iniciativa');
  a.run('playerEncounter.sending=true;paintPlayerEncounter()');
  assert.equal(roll.getAttribute('aria-disabled'),'true');
  a.run("playerEncounter.sending=false;playerEncounter.combat.mine.roll={total:11};paintPlayerEncounter()");
  assert.equal(notice.textContent,'Iniciativa registrada · 11');
  assert.equal(roll.getAttribute('aria-label'),'Rolar iniciativa +5');
  assert.equal(roll.getAttribute('aria-disabled'),undefined);
  assert.equal(modifier.hidden,false);
  assert.equal(action.hidden,true);
  for(const page of ['equipamentos','tecnica','registro','marcial']){
    a.run(`location.hash='#${page}/'+actor.id;render()`);
    assert.equal(a.node('#playercombat').hidden,true,page);
  }
  a.run("playerEncounter.combat.mine.roll=null;paintPlayerEncounter()");
  assert.equal(a.node('#playercombat').hidden,false);
  assert.match(a.node('#playercombat').innerHTML,/O mestre pediu sua iniciativa\./);
  a.run("location.hash='#ficha';playerEncounter.combat.mine.roll={total:11};render()");
  a.run("Object.assign(playerEncounter.combat,{phase:'active',round:1,current:{id:'me'}});paintPlayerEncounter()");
  assert.equal(a.node('#combat-turn').textContent,'Rodada 1 · Sua vez');
  assert.equal(a.node('#playercombat').hidden,true);
  a.run('playerEncounter.combat=null;paintPlayerEncounter()');
  assert.equal(notice.textContent,'Iniciativa');
  assert.equal(a.node('#combat-turn').hidden,true);
});

test('ajuste rápido do Escudo aplica RD antes dos temporários e usa a revisão atual sem repetir conflito',async()=>{
  const {run,node}=app(),form=node('#quick-test');
  form.dataset.gmQuick='escudo/jogador/ficha';form.elements={amount:{value:'10'},applyRd:{checked:true}};
  run(`const keyForTest='escudo/jogador/ficha',actor={...fresh(),id:'ficha',tempPV:4,ext:{rd:3}};
    const mesa={id:'mesa',house:{lockedSoul:true,stamina:true}};
    gmView=true;permitted=true;gmPaint=()=>{};refreshGM=()=>{};
    actor[campaignOverride]=mesa;
    gmData.sheets=[{...summary(actor),key:keyForTest,revision:'r0'}];
    const sent=[];let revision='r1',saved=actor,conflict=false;
    apiFetch=async (_path,options)=>{
      if(options.method!=='PUT')return {ok:true,json:async()=>({sheet:structuredClone(saved),campaign:mesa,revision})};
      const body=JSON.parse(options.body);sent.push(body);
      if(conflict)return {ok:false,status:409};
      saved=body.sheet;revision='r'+(sent.length+1);return {ok:true,json:async()=>({revision})};
    }`);
  await run('gmSubmitQuick($("#quick-test"),"pv:sub")');
  assert.equal(run('sent[0].revision'),'r1');
  assert.equal(run('sent[0].sheet.tempPV'),0);
  assert.equal(run('sent[0].sheet.damage'),3);
  assert.equal(run('gmData.sheets[0].revision'),'r2');
  assert.match(run('sent[0].sheet.resourceJournal[0].label'),/Ajuste de PV/);
  assert.match(node('#quick-test output').textContent,/Ajuste salvo/);
  form.elements.amount.value='1';
  await run('gmSubmitQuick($("#quick-test"),"pv:sub")');
  assert.equal(run('sent.length'),1);
  run('conflict=true');
  await run('gmSubmitQuick($("#quick-test"),"soul:sub")');
  assert.equal(run('sent.length'),2);
  assert.equal(run('sent[1].revision'),'r2');
  assert.equal(run('gmData.sheets[0].soul.value'),100);
  assert.match(node('#quick-test output').textContent,/ficha mudou durante o ajuste/);
  run('let queued=0;gmQueue=()=>{queued++};gmEdit={key:keyForTest,campaign:mesa};state={sheets:[saved],active:saved.id}');
  await run('gmSubmitQuick($("#quick-test"),"soul:sub")');
  assert.equal(run('queued'),1);
  assert.equal(run('sent.length'),2);
  assert.equal(run('c().soulDamage'),1);
});

test('Relações fica disponível somente nas campanhas que habilitam a regra e os dados guardados reaparecem',()=>{
  const a=app();
  a.run(`
    const actor=fresh(),camp={id:'mesa',house:{}};
    actor.relationships=[{id:'aliado',name:'Aliado salvo',kind:'npc',personal:true}];
    state={sheets:[actor],active:actor.id};characterCampaigns.set(actor.id,camp);
    tab='Relações';render();
  `);
  assert.doesNotMatch(a.node('#main').innerHTML,/data-v="Relações"|Aliado salvo/);
  assert.equal(a.run('tab'),'Habilidades');
  assert.equal(a.run('actor.relationships.length'),1);
  a.run("camp.house={relationships:true};tab='Relações';render()");
  assert.match(a.node('#main').innerHTML,/Aliado salvo/);
});

test('PV negativos aparecem com DT de Medicina, salvam no histórico e voltam a 1 com cura suficiente',()=>{
  const a=app();
  a.run(`const actor=fresh();actor.pvAdjust=28;actor.tempPV=3;
    state={sheets:[actor],active:actor.id};adjustResource(actor,'pv','sub',60);render();`);
  assert.equal(a.run("resCurrent(actor,'pv')"),-17);
  const html=a.node('#main').innerHTML;
  assert.match(html,/class="number">-17<\/span>/);
  assert.match(html,/class="death-combat".*DT 18.*data-act="deathroll"/);
  assert.equal(html.match(/class="death-dot"/g).length,3);
  assert.deepEqual([0,-1,-4,-5,-9,-10].map(value=>a.run(`deathDC(${value})`)),[15,15,15,16,16,17]);
  assert.equal(a.run('actor.resourceJournal[0].changes[0].after.current'),-17);
  assert.equal(validSheet(a.run('({sheet:actor,summary:summary(actor),revision:null})')),true);
  a.run(`adjustResource(actor,'pv','sub',4)`);
  assert.equal(a.run('deathProgress(actor).failures'),1);
  assert.equal(a.run('undoResource(actor,actor.resourceJournal[0].id)'),true);
  assert.equal(a.run('deathProgress(actor).failures'),0);
  assert.equal(a.run("resCurrent(actor,'pv')"),-17);
  a.run(`applyRes(actor,'pv','add',16)`);
  assert.equal(a.run("resCurrent(actor,'pv')"),-1);
  a.run(`applyRes(actor,'pv','add',1);render()`);
  assert.equal(a.run("resCurrent(actor,'pv')"),1);
  assert.doesNotMatch(a.node('#main').innerHTML,/data-act="deathroll"/);
  assert.match(a.run(`resPreview(actor,'pv','set','-10')`),/→ -10 \/ 40.*DT 17/);
});

test('testes de morte contam naturais, guardam falhas e bloqueiam novo teste após morrer',()=>{
  const a=app();
  a.run(`const actor=fresh();actor.pvAdjust=28;state={sheets:[actor],active:actor.id};
    applyRes(actor,'pv','sub',48);
    advMode='vantagem';
    const faces=[1,20,10,9];rnd=sides=>{if(sides!==20)throw Error();return faces.shift()};
  `);
  a.click('deathroll');
  assert.equal(a.run('actor.deathSaves.failures'),2);
  assert.equal(a.run('lastRoll.total'),1);
  a.click('deathroll');
  assert.equal(a.run('actor.deathSaves.successes'),2);
  assert.equal(a.node('#main').innerHTML.match(/class="death-dot success failure"/g).length,2);
  a.click('deathroll');
  assert.equal(a.run("resCurrent(actor,'pv')"),1);
  assert.equal(a.run('actor.deathSaves.failures'),2);
  assert.match(a.run('lastRoll.expr'),/próxima rodada/);
  a.run(`applyRes(actor,'pv','sub',1)`);
  a.click('deathroll');
  assert.equal(a.run('actor.deathSaves.dead'),'failures');
  assert.doesNotMatch(a.node('#main').innerHTML,/data-act="deathroll"/);
  a.run(`applyRes(actor,'pv','add',40);longRest(actor);`);
  assert.equal(a.run('lifeState(actor).key'),'morto');
  a.run(`applyRes(actor,'pv','set',40);applyRes(actor,'pv','sub',81)`);
  assert.equal(a.run('actor.deathSaves.dead'),'damage');
});

test('Medicina usa a DT atual e o Escudo limita o teste a uma vez por rodada sincronizada',()=>{
  const a=app();
  a.run(`const actor=fresh();actor.pvAdjust=28;state={sheets:[actor],active:actor.id};applyRes(actor,'pv','set',-15);
    account='teste';authenticated=true;characterCampaigns.set(actor.id,{id:'mesa',house:{}});
    playerEncounter={sheet:actor.id,owner:account,table:'mesa',loading:true,combat:{id:'combate',phase:'active',round:1,mine:{id:'me'}}};
    makeDeathSave(actor,()=>9);
  `);
  assert.throws(()=>a.run('makeDeathSave(actor,()=>20)'),/desta rodada já foi registrado/);
  a.run('playerEncounter.combat.round++;makeDeathSave(actor,()=>10)');
  a.click('deathmedicine');
  assert.match(a.node('#dialogbody').innerHTML,/DT <b>18<\/b>/);
  const id=a.run('actor.id'),alert={};
  const form={id:'deathmedicine',dataset:{sheet:id},data:{total:17},elements:{total:{value:'17'}},querySelector:()=>alert};
  a.submit(form);
  assert.match(alert.textContent,/DT 18/);
  assert.equal(a.run("resCurrent(actor,'pv')"),-15);
  form.elements.total.value='18';a.submit(form);
  assert.equal(a.run("resCurrent(actor,'pv')"),1);
  assert.equal(a.run('deathProgress(actor).failures'),1);
  a.run('longRest(actor)');
  assert.equal(a.run('deathProgress(actor).failures'),0);
});

test('invocações acompanham o nível e a promoção atualiza modelos sem sobrescrever campos personalizados',()=>{
  const a=app();
  a.run(`
    const actor=fresh();actor.className='Controlador';actor.level=1;
    state={sheets:[actor],active:actor.id};
    const wolf={...summonDraftFrom(actor),id:'lobo',name:'<Lobo>'};
    wolf.items[0].name='Golpe personalizado';
    wolf.items.push({id:'custom',type:'caract',name:'Casco',roll:'rd',damageType:'Impacto',value:4},
      {id:'old',type:'caract',name:'Carapaça antiga',roll:'rd',value:2});
    const old=summonStats(actor,wolf);
    actor.level=5;
    const atFive=summonStats(actor,wolf),next=evolveSummon(wolf,1),promoted=summonStats(actor,next);
    const html=summonCard(actor,wolf);
  `);
  assert.equal(a.run('atFive.pv-old.pv'),4);
  assert.equal(a.run('atFive.def-old.def'),1);
  assert.equal(a.run('summonMaxGrade(actor)'),1);
  assert.equal(a.run('next.items[0].name'),'Golpe personalizado');
  assert.notEqual(a.run('next.items[0].expr'),a.run('wolf.items[0].expr'));
  assert.equal(a.run('next.items.find(i=>i.id===\'old\').value'),2);
  assert.ok(a.run('promoted.pv>atFive.pv'));
  assert.match(a.run('html'),/&lt;Lobo&gt;.*Invocar.*Ações complexas.*Características.*Atributos e testes/);
  assert.match(a.run('html'),/Impacto.*tipo a definir/);
  assert.equal(validSheet(a.run('({sheet:{...actor,summons:[next]},summary:summary(actor),revision:null})')),true);
  assert.equal(validSheet(a.run(`({sheet:{...actor,summons:[{...next,presence:'invalida'}]},summary:summary(actor),revision:null})`)),false);
});

test('invocar desconta PE temporários primeiro, reativação repete o custo só depois da queda e descanso recupera a invocação',()=>{
  const a=app();
  a.run(`
    const actor=fresh();actor.level=8;actor.className='Controlador';actor.tempPE=1;
    state={sheets:[actor],active:actor.id};
    const summon={id:'lobo',name:'Lobo',grade:0,attrs:{CON:10},items:[]};
    actor.summons=[summon];
    const initial=resCurrent(actor,'pe'),full=summonStats(actor,summon).pv;
    deploySummon(actor,summon);
  `);
  assert.equal(a.run('summon.presence'),'field');
  assert.equal(a.run('tempOf(actor,\'pe\')'),0);
  assert.equal(a.run('resCurrent(actor,\'pe\')'),a.run('initial-1'));
  assert.equal(a.run('actor.resourceJournal[0].label'),'Invocar · Lobo');
  assert.equal(a.run('deploySummon(actor,summon)'),false);
  a.run(`summonLife(actor,summon,{op:'sub',amount:5});dismissSummon(summon);deploySummon(actor,summon)`);
  assert.equal(a.run('summon.damage'),5);
  assert.equal(a.run('actor.resourceJournal.length'),1);
  a.run(`summonLife(actor,summon,{op:'sub',amount:full-5});deploySummon(actor,summon)`);
  assert.equal(a.run('summon.damage'),a.run('Math.ceil(full/2)'));
  assert.equal(a.run('actor.resourceJournal.length'),2);
  a.run('longRest(actor)');
  assert.equal(a.run('summon.damage'),0);
  a.run("applyRes(actor,'pe','set',0);summonLife(actor,summon,{op:'sub',amount:full});");
  assert.throws(()=>a.run('deploySummon(actor,summon)'),/Saldo disponível: 0 PE/);
  assert.equal(a.run('summon.presence'),'down');
  a.run('restSummons(actor);summonLife(actor,summon,{op:\'sub\',amount:2*full+1})');
  assert.equal(a.run('summon.presence'),'lost');
  assert.equal(a.run('actor.summons.length'),1);
  assert.throws(()=>a.run('deploySummon(actor,summon)'),/foi perdida/);
});

test('uma ação com custo por rodada, dano de ataque separado e características aplicadas sem acúmulo',()=>{
  const a=app();
  a.run(`
    const actor=fresh();actor.level=6;actor.className='Controlador';
    const summon={id:'lobo',name:'Lobo',grade:0,attrs:{FOR:12,SAB:12},skills:['Percepção'],attackType:'cac',items:[
      {type:'caract',roll:'teste',target:'Percepção',value:2},{type:'caract',roll:'teste',target:'Percepção',value:4},
      {type:'caract',roll:'def',value:2},{type:'caract',roll:'def',value:5}]};
    state={sheets:[actor],active:actor.id};actor.summons=[summon];account='teste';authenticated=true;
    characterCampaigns.set(actor.id,{id:'mesa',house:{}});
    playerEncounter={sheet:actor.id,owner:account,table:'mesa',loading:true,combat:{id:'combate',phase:'active',round:1,mine:{id:'me'}}};
    const it={type:'complexa',id:'golpe',name:'Golpe',roll:'ataque',attr:'FOR',range:'cac',expr:'1d6',peCost:2};
    const heal={type:'complexa',name:'Cura reversa',roll:'cura',healing:'recover',expr:'1d4'};
    const initial=resCurrent(actor,'pe'),callCost=summonStats(actor,summon).cost;deploySummon(actor,summon);
    executeSummonRoll(actor,summon,it,'atk');executeSummonRoll(actor,summon,it,'dmg');
  `);
  assert.equal(a.run('resCurrent(actor,\'pe\')'),a.run('initial-callCost-2'));
  assert.equal(a.run("summonBonus(actor,summon,'SAB',true,'Percepção')-summonBonus(actor,summon,'SAB',true)"),4);
  assert.equal(a.run('summonStats(actor,summon).def-summonStats(actor,{...summon,items:[]}).def'),5);
  assert.throws(()=>a.run('executeSummonRoll(actor,summon,it,\'atk\')'),/já usou uma ação/);
  assert.throws(()=>a.run('dismissSummon(summon)'),/próxima rodada/);
  a.run('playerEncounter.combat.round++;executeSummonRoll(actor,summon,heal,\'cura\')');
  assert.equal(a.run('resCurrent(actor,\'pe\')'),a.run('initial-callCost-4'));
  assert.match(a.run('actor.history[0].expr'),/Gasto de 2 PE/);
});

test('descansos usam dados por classe, gastam cada dado uma vez e respeitam o dano à alma',()=>{
  const a=app();
  a.run(`
    const actor=fresh();actor.level=5;actor.multi=[{cls:'Suporte',level:2}];actor.attrs.CON=14;
    actor.damage=24;actor.spent=17;actor.staminaSpent=10;actor.soulDamage=7;actor.soulWound=5;actor.soulMaxLoss=1;
    state={sheets:[actor],active:actor.id};characterCampaigns.set(actor.id,{id:'mesa',house:{stamina:true}});
    const before=liveResources(actor);render();
  `);
  assert.match(a.node('#main').innerHTML,/data-act="rest" data-v="short"/);
  a.click('rest','short');
  assert.match(a.node('#dialogbody').innerHTML,/d8 · 2\/2 disponíveis/);
  assert.match(a.node('#dialogbody').innerHTML,/d10 · 3\/3 disponíveis/);
  assert.throws(()=>a.run('shortRest(actor,{8:3},()=>4)'),/até 2 dados/);
  assert.equal(a.run('actor.damage'),24);
  a.run('const result=shortRest(actor,{8:2,10:1},sides=>sides/2)');
  assert.equal(a.run('result.roll.total'),19);
  assert.equal(a.run('actor.damage'),5);
  assert.equal(a.run('actor.spent'),6);
  assert.equal(a.run('actor.staminaSpent'),0);
  assert.equal(a.run('restDice(actor).find(d=>d.sides===8).available'),0);
  assert.equal(validSheet(a.run('({sheet:actor,summary:summary(actor),revision:null})')),true);
  a.click('rest','long');
  assert.match(a.node('#dialogbody').innerHTML,/Confirmar descanso longo/);
  assert.equal(a.run('actor.damage'),5);
  a.submit({id:'restform',data:{},dataset:{sheet:a.run('actor.id'),kind:'long'}});
  assert.equal(a.run('actor.damage'),0);
  assert.equal(a.run('actor.spent'),0);
  assert.equal(a.run('actor.soulWound'),3);
  assert.equal(a.run('actor.soulDamage'),7);
  assert.equal(a.run('actor.soulMaxLoss'),1);
  assert.equal(a.run('restDice(actor).find(d=>d.sides===8).available'),2);
  a.run("actor.origin='Restringido';actor.className='Restringido';actor.level=1;actor.damage=5");
  assert.equal(a.run('shortRest(actor,{12:1},()=>2).roll.total'),5);
});

test('consumíveis curam, recuperam energia, aplicam bônus sem duplicar e permanecem no inventário vazios',()=>{
  const a=app();
  a.run(`
    const actor=fresh(),item={id:'pocao',type:'consumivel',name:'<b>Poção</b>',qty:2,slots:0.5,carried:true,
      consumable:{recovery:{pv:'1d6 + 2',pe:'2'},effects:[{t:'defense',v:2},{t:'rd',v:1}],duration:'Fim da cena'}};
    actor.gear=[item];actor.damage=10;actor.spent=4;
    state={sheets:[actor],active:actor.id};const before=liveResources(actor);
  `);
  assert.match(a.run('gearRow(actor,item)'),/Recupera <b>1d6 \+ 2 PV/);
  assert.match(a.run('gearRow(actor,item)'),/&lt;b&gt;Poção&lt;\/b&gt;/);
  assert.match(a.run('gearRow(actor,item)'),/data-act="consumeitem" data-v="pocao"/);
  const saved=a.run('({sheet:actor,summary:summary(actor),revision:null})');
  assert.equal(validSheet(saved),true);
  assert.equal(validSheet({...saved,sheet:{...saved.sheet,gear:[{...saved.sheet.gear[0],qty:-1}]}}),false);
  a.click('consumeitem','pocao');
  assert.match(a.node('#dialogbody').innerHTML,/Usar 1 unidade/);
  assert.equal(a.run('item.qty'),2);
  a.run('const first=useConsumable(actor,item,()=>4)');
  assert.equal(a.run('first.roll.total'),8);
  assert.equal(a.run('actor.damage'),4);
  assert.equal(a.run('actor.spent'),2);
  assert.equal(a.run('liveResources(actor).defense-before.defense'),2);
  assert.equal(a.run('liveResources(actor).rd'),1);
  a.run('useConsumable(actor,item,()=>4)');
  assert.equal(a.run('actor.buffs.length'),1);
  assert.equal(a.run('actor.damage'),0);
  assert.equal(a.run('actor.spent'),0);
  assert.equal(a.run('item.qty'),0);
  assert.equal(a.run('inventory(actor).used'),0);
  assert.doesNotMatch(a.run('gearRow(actor,item)'),/data-act="consumeitem"/);
  assert.throws(()=>a.run('useConsumable(actor,item)'),/não está disponível/);
});

test('lista automática apresenta jogadores neutros, respeita vínculos editados e não reaplica os removidos',()=>{
  const a=app();
  a.run(`
    const actor=fresh(),first='a'.repeat(64),second='b'.repeat(64),third='c'.repeat(64);
    state={sheets:[actor],active:actor.id};tab='Relações';
    actor.relationships=[
      {id:'editado',kind:'player',target:second,name:'Yumi',nickname:'Aliada',points:['positive','neutral','neutral']},
      {id:'oculto',kind:'player',target:third,name:'Sirius',hidden:true,points:['neutral','neutral','neutral']}
    ];
    const peers=[{target:first,name:'Maki'},{target:second,name:'Yumi',bond:{level:2,points:2,proposal:{incoming:true,level:3}}},
      {target:third,name:'Sirius'}];
    relationshipView={a:actor,account,gmEdit,thumbs:new Map(),pending:new Set(),
      players:new Map(peers.map(peer=>[peer.target,peer])),directory:{assigned:true,players:peers}};
    render();
  `);
  const html=a.node('#main').innerHTML;
  assert.equal((html.match(/class="relationship-entry"/g)||[]).length,2);
  assert.match(html,/>Maki<\/button>/);
  assert.match(html,/>Aliada<\/button>/);
  assert.doesNotMatch(html,/>Sirius<\/button>/);
  assert.equal(a.run('actor.relationships.length'),2);
  assert.match(html,/Nível 2 positivo/);
  assert.doesNotMatch(html,/\b(Colega|Amigo|Irmão|Estranho|Rival|Inimigo)\b/);
  assert.match(html,/Proposta recebida/);
  assert.equal(a.run("relationshipGame(actor,visibleRelationships(actor).find(entry=>entry.target===first)).points"),0);
  assert.equal(a.run("relationshipGame(actor,visibleRelationships(actor).find(entry=>entry.target===second)).points"),2);
  const options=a.run("peers[0].bond={level:0,points:3};relationshipActions(actor,visibleRelationships(actor).find(entry=>entry.target===first),'1')");
  assert.match(options,/<select name="playerRank">/);
  assert.match(options,/<option value="1" selected>Nível 1 positivo/);
  assert.match(options,/<option value="-1">Nível 1 negativo/);
  assert.match(options,/data-act="relationshiplevel" data-v="[a-f0-9]{64}">Propor nível/);
  const locked=a.run("peers[0].bond.points=2;relationshipActions(actor,visibleRelationships(actor).find(entry=>entry.target===first),'1')");
  assert.match(locked,/data-act="relationshiplevel" data-v="[a-f0-9]{64}" disabled>Propor nível/);
  assert.equal(validSheet(a.run('({sheet:actor,summary:summary(actor),revision:null})')),true);
});

test('a quinta técnica e as seguintes mantêm as anteriores e a progressão de feitiços',()=>{
  const a=app();
  a.run(`const actor=fresh();actor.techniques=[{id:'original',name:'Primeira',spells:[{id:'antigo',name:'Antigo',level:1}]}];
    state={sheets:[actor],active:actor.id};const slots=spellsExpected(actor).n;`);
  for(let i=2;i<=12;i++){
    a.click('technew');
    assert.match(a.node('#dialogbody').innerHTML,/id="techform"/);
    a.submit({id:'techform',dataset:{id:''},data:{name:'Técnica '+i,attr:'SAB'}});
    assert.equal(a.run('techActive(actor).name'),'Técnica '+i);
  }
  assert.match(a.run('techTabs(actor,false)'),/Nova técnica/);
  assert.equal(a.run('actor.techniques.length'),12);
  assert.equal(a.run('spellsExpected(actor).n===slots'),true);
  assert.equal(a.run("findSpell(actor,'antigo').name"),'Antigo');
  assert.equal(validSheet(a.run('({sheet:actor,summary:summary(actor),revision:null})')),true);
});

test('feitiço de cura temporária é editável, aparece em Ataques e concede somente PV temporários',()=>{
  const a=app();
  a.run(`const actor=fresh();actor.level=10;actor.techniques=[{id:'t',name:'Vento',spells:[]}];
    actor.attrs.SAB=16;actor.damage=12;actor.tempPV=3;actor.tempPE=1;
    state={sheets:[actor],active:actor.id};tab='Ataques';rnd=()=>4;showRoll=()=>{};`);
  a.click('spellnew');
  assert.match(a.node('#dialogbody').innerHTML,/name="enableTempHeal"/);
  const data={name:'Véu',level:'2',enableTempHeal:'on',healingPool:'1d6 + 1',attr:'SAB'};
  const form={id:'spellform',dataset:{id:'',technique:'t',kind:'active'},elements:{},data};
  const error={};
  for(const healingPool of ['','inválida','1d6'+' + 1'.repeat(40)]){
    a.submit({...form,data:{...data,healingPool},querySelector:()=>error});
    assert.ok(error.textContent);
    assert.equal(a.run('actor.techniques[0].spells.length'),0);
  }
  a.submit(form);
  const id=a.run('actor.techniques[0].spells[0].id');
  assert.match(a.node('#main').innerHTML,/Rolar PV temporários · 5 PE/);
  assert.equal(a.run("sheetEntryIndex(actor).get('spell:'+actor.techniques[0].spells[0].id).roll[0]"),'spelltempheal');
  a.click('spelledit',id);
  assert.match(a.node('#dialogbody').innerHTML,/name="enableTempHeal" checked/);
  assert.match(a.node('#dialogbody').innerHTML,/name="healingPool" value="1d6 \+ 1"/);
  a.click('close');
  a.click('spelltempheal',id);
  assert.equal(a.run('actor.damage'),12);
  assert.equal(a.run('actor.tempPV'),8);
  assert.equal(a.run('actor.tempPE'),0);
  assert.equal(a.run('actor.spent'),4);
  assert.equal(a.run('actor.resourceJournal.length'),1);
  assert.match(a.run('lastRoll.expr'),/Gasto de 5 PE · 5 PV temporários ganhos/);
  assert.equal(validSheet(a.run('({sheet:actor,summary:summary(actor),revision:null})')),true);
  a.run('actor.spent=liveResources(actor).pe;actor.tempPV=0');
  a.click('spelltempheal',id);
  assert.equal(a.run('actor.tempPV'),0);
  assert.equal(a.run('actor.history.length'),1);
  assert.match(a.node('#toast').textContent,/Saldo insuficiente/);
  a.submit({...form,dataset:{...form.dataset,id},data:{name:'Véu',level:'2'}});
  assert.equal(a.run('actor.techniques[0].spells[0].tempHeal'),null);
  assert.doesNotMatch(a.run('attacksBody(actor)'),/spelltempheal/);
});

test('cura temporária de variante usa preço atual e o validador rejeita passivos e configurações inválidas',()=>{
  const {run,click}=app();
  run(`const actor=fresh();actor.level=10;actor.origin='Inato';actor.peAdjust=20;
    const base={id:'base',name:'Barreira',level:0,signature:true,tempHeal:{formula:'4',attr:''},
      variants:[{id:'var',name:'Barreira II',level:2,cost:99,tempHeal:{formula:'6',attr:''}}]};
    actor.techniques=[{id:'t',name:'Vento',spells:[base],maximumSpell:{id:'max',name:'Máxima',tempHeal:{formula:'10',attr:''}}}];
    state={sheets:[actor],active:actor.id};showRoll=()=>{};`);
  click('spelltempheal','base');
  assert.equal(run('actor.spent'),0);
  assert.equal(run('actor.tempPV'),4);
  click('spelltempheal','var');
  assert.equal(run('actor.spent'),4);
  assert.equal(run('actor.tempPV'),6);
  click('spelltempheal','max');
  assert.equal(run('actor.history.length'),2);
  const valid=()=>validSheet(run('({sheet:actor,summary:summary(actor),revision:null})'));
  assert.equal(valid(),true);
  run("base.tempHeal.attr='invalido'");
  assert.equal(valid(),false);
  run("base.tempHeal.attr='';base.tempHeal.formula=''");
  assert.equal(valid(),false);
  run("base.tempHeal.formula='4';delete base.variants;base.kind='passive'");
  assert.equal(valid(),false);
  click('spelltempheal','base');
  assert.equal(run('actor.history.length'),2);
});

test('cura exclusivamente temporária respeita o teto, mantém o maior valor e não estabiliza um personagem morrendo',()=>{
  const a=app();
  a.run(`const actor=fresh();actor.damage=liveResources(actor).pv+3;actor.deathSaves={successes:1,failures:1};
    state={sheets:[actor],active:actor.id};showRoll=()=>{};`);
  const form={id:'healingform',dataset:{id:''},data:{name:'Proteção',temporary:'on',healingPool:'1000',peCost:'0'}};
  a.submit(form);
  const id=a.run('actor.heals[0].id');
  a.click('healingroll',id);
  const limit=a.run('Math.floor(liveResources(actor).pv/2)');
  assert.equal(a.run('actor.tempPV'),limit);
  assert.equal(a.run("resCurrent(actor,'pv')"),-3);
  assert.equal(a.run('actor.deathSaves.successes'),1);
  a.submit({...form,dataset:{id},data:{...form.data,healingPool:'1'}});
  a.click('healingroll',id);
  assert.equal(a.run('actor.tempPV'),limit);
  assert.match(a.run('lastRoll.expr'),/0 PV temporários ganhos/);
  assert.equal(validSheet(a.run('({sheet:actor,summary:summary(actor),revision:null})')),true);
  a.submit({...form,dataset:{id},data:{...form.data,temporary:'',healingPool:'6'}});
  a.click('healingroll',id);
  assert.equal(a.run("resCurrent(actor,'pv')"),3);
  assert.equal(a.run('actor.tempPV'),limit);
});

test('editar feitiço sem ataque mantém ID, alcance e técnica de origem',()=>{
  const a=app();
  a.run(`
    const actor=fresh();
    actor.techniques=[
      {id:'primeira', name:'Primeira', spells:[]},
      {id:'segunda', name:'Segunda', spells:[{id:'feitiço',name:'Original',level:1,range:'Toque',attack:null}]}
    ];
    state={sheets:[actor],active:actor.id};techTab='primeira';
  `);
  a.click('spelledit','feitiço');
  assert.match(a.node('#dialogbody').innerHTML,/data-technique="segunda"/);
  assert.match(a.node('#dialogbody').innerHTML,/value="Original"/);
  assert.match(a.node('#dialogbody').innerHTML,/value="Toque"/);
  a.submit({id:'spellform',dataset:{id:'feitiço',technique:'segunda'},
    elements:{enableAttack:{checked:false}},data:{name:'Editado',level:'2',range:'9 m',action:'Comum',description:'Texto'}});
  assert.equal(a.run('actor.techniques[0].spells.length'),0);
  assert.equal(a.run('actor.techniques[1].spells.length'),1);
  assert.equal(a.run("findSpell(actor,'feitiço').name"),'Editado');
  assert.equal(a.run("findSpell(actor,'feitiço').range"),'9 m');
  assert.equal(a.run("findSpell(actor,'feitiço').attack"),null);
});

test('editor de feitiços usa o custo da tabela ao abrir, trocar de nível e salvar',()=>{
  const a=app();
  a.run(`
    const actor=fresh();actor.level=17;
    actor.techniques=[{id:'t',name:'Técnica',spells:[{id:'legado',name:'Feitiço antigo',cost:0}]}];
    state={sheets:[actor],active:actor.id};
  `);
  a.click('spelledit','legado');
  assert.match(a.node('#dialogbody').innerHTML,/value="1" selected>Nível 1/);
  assert.match(a.node('#dialogbody').innerHTML,/name="cost" value="2"/);
  assert.match(a.run("spellRow(actor,findSpell(actor,'legado'),{cost:0})"),/Custo <b>2 PE/);
  const hint={};
  const form={id:'spellform',dataset:{id:'legado',technique:'t'},querySelector:()=>hint,
    elements:{level:{value:'0'},cost:{},signature:{checked:false},enableAttack:{checked:false}}};
  for(const [level,cost] of [0,2,5,8,12,20].entries()){
    form.elements.level.value=String(level);
    a.change(form,'level');
    assert.equal(form.elements.cost.value,cost);
  }
  form.elements.signature.checked=true;
  a.change(form,'signature');
  assert.equal(form.elements.cost.value,19);
  assert.match(hint.textContent,/20 PE.*Marca Registrada/);
  form.data={name:'Feitiço antigo',level:'5',cost:'999'};
  a.submit(form);
  assert.equal(a.run("findSpell(actor,'legado').cost"),19);
  assert.match(a.run("spellRow(actor,findSpell(actor,'legado'),{cost:0})"),/Custo <b>19 PE/);
});

test('variante herda a técnica e a Marca Registrada, exige nível maior e não gasta espaço',()=>{
  const a=app();
  a.run(`
    const actor=fresh();actor.level=13;
    const base={id:'original',name:'Corte',level:1,signature:true};
    actor.techniques=[{id:'t',name:'Vento',spells:[base,{id:'final',name:'Final',level:5}]}];
    state={sheets:[actor],active:actor.id};location.hash='#tecnica';
    render();
  `);
  assert.match(a.node('#main').innerHTML,/data-act="spellvariant" data-v="original"/);
  assert.doesNotMatch(a.node('#main').innerHTML,/data-act="spellvariant" data-v="final"/);
  a.click('spellvariant','original');
  const html=a.node('#dialogbody').innerHTML;
  assert.match(html,/data-kind="variant" data-base="original"/);
  assert.match(html,/value="2" selected>Nível 2/);
  assert.doesNotMatch(html.match(/name="level">([\s\S]*?)<\/select>/)[1],/option value="1"/);
  assert.doesNotMatch(html,/name="signature"/);
  const error={};
  const form={id:'spellform',dataset:{technique:'t',kind:'variant',base:'original'},
    elements:{},querySelector:()=>error,data:{name:'Corte em área',level:'1'}};
  a.submit(form);
  assert.match(error.textContent,/nível superior/);
  form.data.level='2';
  a.submit(form);
  assert.equal(a.run('base.variants[0].cost'),4);
  assert.equal(a.run('actor.techniques[0].spells.length'),2);
  assert.equal(a.run('allSpells(actor).length'),3);
  assert.match(a.node('#main').innerHTML,/data-book-branch="original"[\s\S]*Variante de Corte/);
  assert.match(a.node('#main').innerHTML,/aria-valuetext="2 de \d+ utilizados"/);
  a.submit({...form,dataset:{technique:'t',id:'original'},data:{name:'Corte',level:'2'}});
  assert.match(error.textContent,/Ajuste as variantes/);
  a.click('spellremove','original');
  assert.match(a.node('#dialogbody').innerHTML,/variantes vinculadas/);
  const id=a.run('base.variants[0].id');
  a.click('spelledit',id);
  assert.match(a.node('#dialogbody').innerHTML,/value="Corte em área"/);
  a.click('spellconfirm',id);
  assert.equal(a.run('base.variants.length'),0);
});

test('feitiços passivos reduzem o PE máximo pela tabela e retornam ao remover',()=>{
  const a=app();
  a.run(`
    const actor=fresh();actor.level=14;
    actor.techniques=[{id:'t',name:'Rocha',spells:[]}];
    state={sheets:[actor],active:actor.id};location.hash='#tecnica';
    const maximum=liveResources(actor).pe;
  `);
  assert.equal(a.run("spellLevels.map(passiveSpellCost).join(',')"),'0,2,4,6,8,10');
  a.click('spellpassive');
  assert.match(a.node('#dialogbody').innerHTML,/Redução de PE máximo/);
  assert.doesNotMatch(a.node('#dialogbody').innerHTML,/Configurar acerto e dano/);
  a.submit({id:'spellform',dataset:{technique:'t',kind:'passive'},elements:{},data:{name:'Pele de Rocha',level:'4'}});
  assert.equal(a.run('liveResources(actor).pe'),a.run('maximum-8'));
  assert.equal(a.run('actor.techniques[0].spells[0].kind'),'passive');
  assert.match(a.node('#main').innerHTML,/PE máximo <b>−8 PE/);
  assert.doesNotMatch(a.node('#main').innerHTML,/data-act="spellvariant"/);
  const id=a.run('actor.techniques[0].spells[0].id');
  a.click('spellconfirm',id);
  assert.equal(a.run('liveResources(actor).pe'),a.run('maximum'));
});

test('Técnica Máxima pela regra opcional exige nível 18 no cadastro e na rolagem e preserva o registro quando perde acesso',()=>{
  const a=app();
  a.run(`
    const actor=fresh();actor.level=17;actor.house={noAptLevels:true};actor.trained['Feitiçaria']=2;
    actor.techniques=[{id:'t',name:'Vento',spells:[]}];
    state={sheets:[actor],active:actor.id};location.hash='#tecnica';
    render();
  `);
  assert.match(a.node('#main').innerHTML,/a partir do nível 18/);
  assert.doesNotMatch(a.node('#main').innerHTML,/data-act="spellmaximum"/);
  const error={};
  const form={id:'spellform',dataset:{technique:'t',kind:'maximum'},elements:{},querySelector:()=>error,
    data:{name:'Vendaval',description:'Vento de leste.'}};
  a.submit(form);
  assert.match(error.textContent,/nível 18/);
  assert.equal(a.run('actor.techniques[0].maximumSpell'),undefined);
  a.run("actor.level='18';actor.trained['Feitiçaria']=1;render()");
  assert.match(a.node('#main').innerHTML,/maestria em Feitiçaria/);
  assert.doesNotMatch(a.node('#main').innerHTML,/data-act="spellmaximum"/);
  a.run("actor.trained['Feitiçaria']=2;render()");
  a.click('spellmaximum');
  assert.match(a.node('#dialogbody').innerHTML,/name="cost" value="25"/);
  assert.match(a.node('#dialogbody').innerHTML,/Recarga de 3 rodadas/);
  a.submit(form);
  assert.equal(a.run('actor.techniques[0].maximumSpell.cost'),25);
  assert.equal(a.run('actor.techniques[0].spells.length'),0);
  assert.match(a.node('#main').innerHTML,/maximum-card entryrow[\s\S]*Vendaval/);
  a.run("const spell=actor.techniques[0].maximumSpell;spell.attack={damage:'1d6'};actor.level=17;render()");
  const id=a.run('spell.id');
  assert.match(a.node('#main').innerHTML,/Vendaval/);
  assert.doesNotMatch(a.node('#main').innerHTML,/data-act="spellmaximum"/);
  assert.doesNotMatch(a.run('attacksBody(actor)'),/Vendaval/);
  a.click('damage','s:'+id);
  assert.equal(a.run('actor.history.length'),0);
  a.submit({...form,dataset:{technique:'t',id},data:{name:'Outro nome'}});
  assert.match(error.textContent,/nível 18/);
  assert.equal(a.run('spell.name'),'Vendaval');
  a.run('actor.level=18;rnd=()=>2;render()');
  assert.match(a.run('attacksBody(actor)'),/Vendaval/);
  a.click('damage','s:'+id);
  assert.equal(a.run('actor.history[0].total'),2);
  a.click('spelledit',id);
  assert.match(a.node('#dialogbody').innerHTML,/value="Vendaval"/);
});

test('o Worker aceita variantes, passivos e Técnica Máxima com a estrutura de cada tipo',()=>{
  const sheet={id:'nova-ficha',name:'Ficha',attrs:{},history:[],abilities:[],custom:[],techniques:[{id:'tec',spells:[
    {id:'ativo',level:'1',variants:[{id:'var',level:2}]},
    {id:'passivo',level:0,kind:'passive'}
  ],maximumSpell:{id:'max',cost:25}}]};
  const packet={sheet,summary:{id:sheet.id},revision:null};
  assert.equal(validSheet(packet),true);
  sheet.techniques[0].spells[0].variants[0].level=1;
  assert.equal(validSheet(packet),false);
  sheet.techniques[0].spells[0].variants[0].level=2;
  sheet.techniques[0].spells[1].attack={damage:'1d6'};
  assert.equal(validSheet(packet),false);
});

test('multiclasse só libera o TR mestre da especialização inicial no nível 9 dela',()=>{
  const a=app();
  a.run(`
    const actor=fresh();actor.level=18;actor.multi=[{cls:'Especialista em Técnica',level:10}];
    state={sheets:[actor],active:actor.id};
    actor.saves={'Astúcia':2,'Reflexos':2,'Fortitude':2};
  `);
  assert.equal(a.run('saveProgress(actor).masterNeed'),0);
  assert.equal(a.run("saveRank(actor,'Reflexos')"),1);
  assert.equal(a.run('known(actor).filter(x=>x.primaryOnly).length'),0);
  a.run('actor.level=20');
  assert.equal(a.run('saveProgress(actor).masterNeed'),1);
  assert.equal(a.run('saveProgress(actor).master'),1);
  assert.equal(a.run("known(actor).filter(x=>x.primaryOnly).map(x=>x.className).join(',')"),'Lutador');
  assert.doesNotMatch(a.run("levelGrants(actor,19).join(' ')"),/Teste de Resistência Mestre/);
  assert.equal(a.run("saveRank(actor,'Reflexos')"),2);
  assert.equal(a.run("saveRank(actor,'Fortitude')"),1);
  assert.equal(a.run("saveRank(actor,'Astúcia')"),1);
  assert.equal(a.run("saveParts(actor,'Astúcia').some(([,label])=>label==='maestria')"),false);
  assert.equal(a.run("actor.saves['Astúcia']"),2);

  a.run('actor.saves={Fortitude:1,Reflexos:1};tab="Perícias"');
  a.click('trainings');
  a.click('saverank','Fortitude',{rank:'2'});
  a.click('saverank','Reflexos',{rank:'2'});
  a.click('saverank','Astúcia',{rank:'2'});
  assert.equal(a.run("saveRank(actor,'Fortitude')"),2);
  assert.equal(a.run("saveRank(actor,'Reflexos')"),1);
  assert.equal(a.run("saveRank(actor,'Astúcia')"),0);
  a.click('saverank','Fortitude',{rank:'1'});
  a.click('saverank','Reflexos',{rank:'2'});
  assert.equal(a.run("saveRank(actor,'Reflexos')"),2);
});

test('maestrias de talentos e do Restringido continuam independentes do limite da multiclasse',()=>{
  const {run}=app();
  run(`
    const actor=fresh();actor.level=20;actor.multi=[{cls:'Especialista em Técnica',level:10}];
    actor.saves={Fortitude:2,'Vontade':1};
    actor.abilities=['resiliencia-melhorada'];
    actor.choices={'resiliencia-melhorada':['Vontade']};
  `);
  assert.equal(run("saveRank(actor,'Fortitude')"),2);
  assert.equal(run("saveRank(actor,'Vontade')"),2);
  assert.equal(run('saveProgress(actor).master'),1);
  run("actor.className='Restringido';actor.saves={Fortitude:2,Reflexos:2}");
  assert.equal(run("saveRank(actor,'Reflexos')"),2);
  assert.equal(run('saveProgress(actor).masterNeed'),2);
});

test('crítico duplica somente dados-base no ataque novo e preserva fórmulas legadas',()=>{
  const {run}=app();
  run(`
    const actor=fresh();actor.attrs.FOR=16;
    actor.buffs=[{active:true,name:'Bônus',effects:[{t:'damage',v:'1d4 + 2'}]}];
    const attack={name:'Golpe',attack:{baseDice:'2d6 + 1d8',damageMods:'3 - 1',extraDice:'1d10',damageAttr:'FOR',effectDice:'1d4 + 1'}};
    const normal=attackRoll(actor,attack,false,true,()=>2);
    const critical=attackRoll(actor,attack,false,true,()=>2,true);
    const old=attackRoll(actor,{name:'Legado',attack:{damage:'2d6 + 3 - 1d4'}},false,true,()=>2,true);
  `);
  assert.equal(run('critical.total-normal.total'),6);
  assert.match(run('critical.expr'),/4d6 .*\+ 2d8 .*\+ 3 − 1 \+ 1d10/);
  assert.match(run('critical.expr'),/Habilidade.*1d4/);
  assert.match(run('critical.expr'),/Bônus.*1d4/);
  assert.match(run('old.expr'),/4d6 .*\+ 3 − 1d4/);
});

test('vantagem é local ao acerto, usa a maior face e mantém os custos, dano e histórico',()=>{
  const {run,click,node}=app();
  run(`const actor=fresh();actor.level=10;actor.attrs.FOR=14;
    actor.attacks=[{id:'normal',name:'Soco',attack:{attr:'FOR',baseDice:'1d6',hit:'1d4 + 1',peCost:2}}];
    actor.gear=[{id:'arma',type:'arma',name:'Arma',damage:'1d8',crit:18,slots:1,qty:1}];
    actor.techniques=[{id:'t',name:'Vento',spells:[{id:'s',name:'Rajada',level:1,attack:{attr:'INT',damage:'1d4'}}]}];
    actor.martialStyles=[{id:'e',name:'Estilo',techniques:[{id:'m',name:'Golpe',kind:'ataque',level:1,attack:{attr:'FOR',baseDice:'1d6'}}]}];
    state={sheets:[actor],active:actor.id};tab='Ataques';render();
    const faces=[2,17,3];rnd=()=>faces.shift();showRoll=()=>{};`);
  assert.match(node('#main').innerHTML,/Vantagem no acerto de Soco/);
  assert.match(node('#main').innerHTML,/Vantagem no acerto de Arma/);
  assert.match(node('#main').innerHTML,/Vantagem no acerto de Rajada/);
  click('strike','a:normal',{},{checked:true});
  assert.equal(run('lastRoll.total'),17+2+5+3+1);
  assert.equal(run('lastRoll.face'),17);
  assert.equal(run('rollBreakdown(lastRoll).dice[0].selected'),17);
  assert.equal(run('actor.spent'),2);
  assert.equal(run('advMode'),'normal');
  for(const [act,id] of [['wstrike','arma'],['mstrike','m'],['strike','s:s']]){
    run('faces.push(19,1)');
    click(act,id,{},{checked:true});
    assert.equal(run('lastRoll.face'),19,act);
    assert.match(run('lastRoll.expr'),/2d20 com vantagem \[19, 1\]/);
    assert.equal(run('faces.length'),0);
  }
  run('faces.push(4,6)');
  click('damage','a:normal',{},{checked:true});
  assert.equal(run('lastRoll.total'),4);
  assert.equal(run('actor.spent'),2);
  click('wstrike','arma');
  assert.match(run('lastRoll.expr'),/^1d20 \[6\]/);
});

test('vantagem de acerto respeita Alma crítica, o rolador e a confirmação única do Kokusen',()=>{
  const {run,click}=app();
  run(`const actor=fresh();actor.level=10;actor.house={kokusen:true};
    actor.attacks=[{id:'a',name:'Espada',attack:{attr:'FOR',baseDice:'1d6'}}];
    state={sheets:[actor],active:actor.id};actor.soulDamage=liveResources(actor).soul-1;
    const faces=[9,8,20,1];rnd=()=>faces.shift();showRoll=()=>{};`);
  click('strike','a:a',{},{checked:true});
  assert.match(run('lastRoll.expr'),/1d20 \[9\] .*se anulam.*alma/);
  run("actor.soulDamage=0;advMode='vantagem'");
  assert.match(run('rollControls(actor.attacks[0],false)'),/ checked>/);
  click('strike','a:a',{},{checked:true});
  assert.equal(run('lastRoll.face'),20);
  assert.equal(run('lastRoll.kokusen'),true);
  assert.equal(run('faces.length'),0);
  run('faces.push(5)');
  click('strike','a:a',{},{checked:false});
  assert.match(run('lastRoll.expr'),/^1d20 \[5\]/);
  assert.equal(run('advMode'),'vantagem');
});

test('vantagem manual afeta somente o d20 inicial e exige seleção explícita',()=>{
  const {run,click}=app();
  run(`const actor=fresh();actor.soulDamage=liveResources(actor).soul-1;advMode='vantagem';
    actor.attacks=[{id:'a',name:'Teste',attack:{manual:true,manualHit:'1d20 + 1d4 - 2',baseDice:'1d6'}}];
    state={sheets:[actor],active:actor.id};const faces=[2,16,3,7,1];rnd=()=>faces.shift();showRoll=()=>{};`);
  assert.doesNotMatch(run('rollControls(actor.attacks[0],false)'),/ checked>/);
  click('strike','a:a',{},{checked:true});
  assert.equal(run('lastRoll.total'),17);
  assert.equal(run('lastRoll.face'),16);
  click('strike','a:a');
  assert.equal(run('lastRoll.total'),6);
  run("actor.attacks[0].attack.manualHit='2d20 + 3';faces.push(6,12)");
  assert.doesNotMatch(run('rollControls(actor.attacks[0],false)'),/Vantagem/);
  click('strike','a:a',{},{checked:true});
  assert.equal(run('lastRoll.total'),21);
});

test('modo manual usa as fórmulas fornecidas sem atributos, treinamento, alma ou buffs',()=>{
  const {run}=app();
  run(`
    const actor=fresh();actor.level=15;actor.attrs.FOR=18;actor.soulDamage=liveResources(actor).soul-1;
    actor.buffs=[{active:true,name:'Bônus',effects:[{t:'damage',v:4},{t:'hit',v:5}]}];advMode='vantagem';
    const attack={name:'Manual',attack:{manual:true,manualHit:'1d20 + 3',baseDice:'1d6',damageMods:'2',extraDice:'1d4',
      manualCrit:'3d12 + 5',attr:'FOR',damageAttr:'FOR',trained:true,hit:'7',effectDice:'1d4'}};
  `);
  assert.equal(run('attackRoll(actor,attack,false,false,()=>20).total'),23);
  assert.equal(run('attackRoll(actor,attack,false,false,()=>20).face'),20);
  assert.equal(run('attackRoll(actor,attack,false,true,()=>2).total'),8);
  assert.equal(run('attackRoll(actor,attack,false,true,()=>2,true).total'),11);
});

test('Kokusen exige 20 natural e confirmação menor que treinamento, com d12 no nível 15 e d10 no 16',()=>{
  const {run}=app();
  run("const actor=fresh();actor.level=15;actor.house={kokusen:true};const training=Rules.training(15);");
  assert.equal(run('kokusenCheck(actor,19,6,()=>1)'),null);
  assert.equal(run('kokusenCheck(actor,20,6,()=>training).success'),false);
  assert.equal(run('kokusenCheck(actor,20,6,n=>n).checkDie'),12);
  run('actor.level=16;');
  assert.equal(run('kokusenCheck(actor,20,6,n=>n).checkDie'),10);
  run('actor.house.kokusen=false;');
  assert.equal(run('kokusenCheck(actor,20,6,()=>1)'),null);
});

test('Kokusen afeta uma vez o dano do mesmo ataque e usa o primeiro tamanho original',()=>{
  const {run}=app();
  run(`
    const actor=fresh();actor.house={kokusen:true};
    const attack={name:'Misto',attack:{baseDice:'1d6 + 1d8',damageMods:'5',extraDice:'1d12'}};
    const hit=combatHit(actor,'a:misto',{face:20,total:24,expr:'1d20 [20]'},attackPools(attack.attack).base[0].sides,()=>1);
    const damage=ref=>combatDamage(actor,ref,false,(crit,kokusen)=>attackRoll(actor,attack,false,true,()=>2,crit,kokusen));
  `);
  assert.equal(run('hit.kokusen'),true);
  assert.match(run('hit.kokusenCue.id'),/^[a-f0-9-]{36}$/);
  assert.ok(Number.isSafeInteger(run('hit.kokusenCue.at')));
  assert.equal(run('rollTone(hit)'),'kokusen');
  assert.equal(run("damage('a:outro').kokusen"),undefined);
  run("const result=damage('a:misto');");
  assert.match(run('result.expr'),/Kokusen: 2d6/);
  assert.equal(run('result.kokusenCue'),undefined);
  assert.equal(run('result.total'),19);
  assert.equal(run("damage('a:misto').kokusen"),undefined);
});

test('criticar arma mantém o dado adicional de Potente sem duplicar e feitiços não ganham botão de crítico',()=>{
  const {run}=app();
  run(`
    const actor=fresh();state={sheets:[actor],active:actor.id};
    const weapon={name:'Arma',damage:'1d8 + 3',enchant:['Potente']};
    const critical=weaponDamage(actor,weapon,true,()=>2);
  `);
  assert.match(run('critical.expr'),/3d8 .*\+ 3/);
  assert.equal(run('critical.total'),9);
  assert.doesNotMatch(run("rollControls({id:'x'},true)"),/attackcrit/);
  assert.match(run("rollControls({id:'x'},false)"),/Dano crítico/);
});

test('primeiro login e remoção da última ficha deixam a conta vazia, com criação e dados livres',async()=>{
  const a=app();
  await a.run('startAccount()');
  assert.equal(a.run('state.sheets.length'),0);
  assert.equal(a.run('state.active'),null);
  assert.equal(a.run('drafts.size'),0);
  assert.match(a.node('#main').innerHTML,/Nova ficha/);
  assert.match(a.node('#main').innerHTML,/Rolador de dados/);
  a.click('roll');
  assert.equal(a.run('lastRoll.free'),true);
  assert.equal(a.run('state.sheets.length'),0);
  a.click('new');
  assert.match(a.node('#dialogbody').innerHTML,/name="name" value="Novo personagem"/);
  a.run("const saved=fresh();install(saved,null);state.active=saved.id;dropSheet(saved.id);");
  assert.equal(a.run('state.sheets.length'),0);
  assert.equal(a.run('state.active'),null);
  assert.ok(a.requests.every(r=>r.options.method===undefined));
});

test('criação oferece os três métodos e preserva o formulário contra clique fora e Esc',()=>{
  const a=app(),dialog=a.node('#modal');
  a.click('new');
  const html=a.node('#dialogbody').innerHTML;
  assert.match(html,/value="fixed" checked/);
  assert.match(html,/Point buy/);
  assert.match(html,/Rolar 7 × 5d6kh3/);
  assert.match(html,/creation-rolls[^>]+hidden/);
  a.elementEvent('#modal','click',{clientX:0,clientY:0});
  assert.equal(dialog.open,true);
  let prevented=false;
  a.elementEvent('#modal','cancel',{preventDefault(){prevented=true}});
  assert.equal(prevented,true);
  assert.equal(a.node('#dialogbody').innerHTML,html);
  a.click('close');
  assert.equal(dialog.open,false);
  a.click('sheets');
  a.elementEvent('#modal','click',{clientX:0,clientY:0});
  assert.equal(dialog.open,false);
});

test('point buy aplica custos do livro, aceita pontos sobrando e bloqueia valores inválidos',()=>{
  const {run}=app();
  run(`
    const form={dataset:{new:'true'}}, keys=Object.keys(Rules.attrs);
    const values=(method,values)=>({attributeMethod:method,...Object.fromEntries(keys.map((key,i)=>[key,values[i]]))});
  `);
  assert.equal(run("Object.values(editorAttributes(form,values('fixed',[18,17,16,15,14,13])).attrs).join(',')"),'10,10,10,10,10,10');
  assert.equal(run("Object.values(editorAttributes(form,values('buy',[15,15,14,8,10,10])).attrs).join(',')"),'15,15,14,8,10,10');
  assert.equal(run("editorAttributes(form,values('buy',[11,10,10,10,10,10])).attrs.FOR"),11);
  assert.match(run("editorAttributes(form,values('buy',[15,15,14,9,10,10])).error"),/orçamento/);
  assert.match(run("editorAttributes(form,values('buy',[10.5,10,10,10,10,10])).error"),/8 a 15/);
  assert.match(run("editorAttributes(form,values('buy',[16,10,10,10,10,10])).error"),/8 a 15/);
  assert.equal(run("editorAttributes({dataset:{new:'false'}},values('buy',[22,18,20,19,10,10])).attrs.FOR"),22);
});

test('5d6kh3 usa 35 dados, conserva os três maiores e permite distribuir os seis melhores resultados',()=>{
  const {run}=app();
  run(`
    const faces=[1,6,2,6,6, 1,1,1,1,1, 1,5,2,5,6, 1,5,2,5,6, 1,2,5,4,3, 1,2,3,4,4, 1,2,2,2,3];
    let index=0;
    const rolls=rollCreationAttributes(sides=>{if(sides!==6)throw new Error('Dado incorreto');return faces[index++]});
    const form={dataset:{new:'true'}}, keys=Object.keys(Rules.attrs);
    const assignment=ids=>({attributeMethod:'rolled',...Object.fromEntries(keys.map((k,i)=>[k,ids[i]]))});
  `);
  assert.equal(run('index'),35);
  assert.equal(run("rolls.map(x=>x.value).join(',')"),'18,16,16,12,11,7,3');
  assert.equal(run("rolls[0].dice.join(',')"),'6,6,6,2,1');
  assert.match(run('editorAttributes(form,assignment([])).error'),/Role os dados/);
  run('creationRolls.set(form,rolls)');
  assert.equal(run("Object.values(editorAttributes(form,assignment(['4','1','3','7','6','5'])).attrs).join(',')"),'16,18,16,7,11,12');
  assert.match(run("editorAttributes(form,assignment(['4','1','3','7','6','2'])).error"),/cada um uma vez/);
  assert.match(run("editorAttributes(form,assignment(['4','1','4','7','6','5'])).error"),/cada um uma vez/);
});

test('o Worker aceita o ataque estruturado e os dados antigos continuam válidos',()=>{
  const sheet={id:'ficha',name:'Ficha',attrs:{},history:[],abilities:[],custom:[],
    attacks:[{id:'a',name:'Antigo',attack:{damage:'1d6 + 2'}},
      {id:'b',name:'Manual',attack:{baseDice:'2d6',damageMods:'1',extraDice:'1d8',manual:true,manualHit:'1d20',manualCrit:''}}]};
  assert.equal(validSheet({sheet,summary:{id:sheet.id},revision:null}),true);
});

test('Kokusen identifica só o dado de ativação, anima uma vez e mantém o histórico estático',()=>{
  const {run,node}=app();
  run("const hit={name:'Golpe',face:20,sides:20,total:23,expr:'2d20 com vantagem [1, 20] · +3 FOR · Kokusen: d12 [2] < 4',kokusen:true,kokusenCue:{id:'pulso',at:1}}");
  run('showRoll(null,hit)');
  assert.match(node('#rollcard').className,/roll-kokusen.*roll-live/);
  assert.match(node('#rollcard').innerHTML,/<div class="rolltag">KOKUSEN<\/div>/);
  assert.match(node('#rollcard').innerHTML,/class="die-reading"[^>]*>2<\/text>/);
  const history=run("rollCardHtml(hit,'exemplo','Feiticeira')");
  assert.equal((history.match(/class="roll-chip roll-kokusen"/g)||[]).length,1);
  assert.match(history,/class="roll-chip discarded"[^>]*>1<\/span>/);
  assert.match(history,/Teste de Kokusen/);
  assert.doesNotMatch(history,/roll-live/);
  run('showRoll(null,hit)');
  assert.equal(node('#rollcard').className,'roll-kokusen');
  assert.equal(run("rollTone({kokusen:true,expr:'Kokusen: 2d6 [4, 5]',total:9})"),'');
  assert.match(read('roll-history.css'),/prefers-reduced-motion:reduce[\s\S]*#rollcard\s*\*[\s\S]*animation:none/);
});

test('margem crítica de arma reaproveita o dado dourado e mantém o rótulo próprio',()=>{
  const {run,node}=app();
  run("const hit={name:'Acerto · Espada',face:18,sides:20,total:23,critFrom:18,expr:'2d20 com vantagem [6, 18] · +5 DES'}");
  run('showRoll(null,hit)');
  assert.equal(node('#rollcard').className,'roll-crit roll-live');
  assert.match(node('#rollcard').innerHTML,/stop-color="#FFE5A0"/);
  assert.match(node('#rollcard').innerHTML,/<div class="rolltag">Margem de crítico<\/div>/);
  const card=run("rollCardHtml(hit,'ataque','Feiticeira')");
  assert.match(card,/class="roll-entry roll-crit"/);
  assert.match(card,/class="roll-chip roll-crit">18<\/span>/);
  assert.match(card,/class="roll-chip discarded"[^>]*>6<\/span>/);
  assert.doesNotMatch(card,/roll-live/);
  assert.doesNotMatch(run("rollCardHtml({...hit,critFrom:19},'ataque','Feiticeira')"),/roll-crit|#FFE5A0/);
});

test('histórico é compacto e mantém rerrolagens, explosões, ajustes e custos do registro',()=>{
  const {run}=app();
  assert.equal(run("compactRollText(rollBreakdown({expr:'1d20 [12] + 20',face:12,sides:20}))"),'1d20 + 20');
  const result=JSON.parse(run(`JSON.stringify(rollBreakdown({
    expr:'2d6 [1→6, 5] + explosão [4] · 1d6 [3] · 1d8 [5] · +3 DES · +2 nível · −1 alma · Gasto de 2 PE',
    origins:['Dados-base','Dados-base','Dados adicionais']
  }))`));
  assert.equal(result.dice.length,2);
  assert.equal(result.dice[0].origin,'Dados-base');
  assert.equal(result.dice[0].subtotal,18);
  assert.deepEqual(result.dice[0].faces[0],{value:6,from:1});
  assert.deepEqual(result.dice[0].extra,[{value:4,from:null}]);
  assert.deepEqual(result.mods,[{value:3,label:'DES'},{value:2,label:'nível'},{value:-1,label:'alma'}]);
  assert.deepEqual(result.costs,[{amount:2,unit:'PE'}]);
  assert.equal(run("rollTone({face:20,sides:100,total:20})"),'');
  assert.equal(run("rollTone({face:1,sides:6,total:1})"),'');
  assert.equal(run("rollTone({face:20,expr:'registro antigo',total:20})"),'');
  assert.equal(run("rollTone({face:19,sides:20,critFrom:18,total:40})"),'critrange');
  assert.equal(run("rollTone({face:20,sides:20,total:45})"),'crit');
  assert.equal(run("rollTone({face:1,sides:20,total:22})"),'fumble');
  assert.equal(run("rollBreakdown({expr:'2d6 [3,'}).notes[0]"),'2d6 [3,');
});

test('resumo do ataque separa positivos e negativos sem repetir sinais',()=>{
  const {run}=app();
  assert.equal(run("damagePreview({baseDice:'3d12',damageMods:' +40',extraDice:'-1d8',effectDice:'+ 1d4',damageAttr:'DES'})"),
    '3d12 + 40 − 1d8 + DES + 1d4');
  assert.equal(run("damagePreview({damage:'-2',effectDice:'+3',manual:true,damageAttr:'FOR'})"),'−2 + 3');
});

test('regra sem níveis remove pendências exclusivas de aptidão, mantendo escolhas de outras categorias',()=>{
  const {run}=app();
  run(`
    const actor=fresh();
    actor.level=22;actor.legendary=true;actor.origin='Derivado';
    actor.custom=[{id:'aptidao-da-mesa',name:'Aptidão da mesa',category:'Aptidão'}];
    actor.abilities=['favorecido-pela-energia','canalizar-em-golpe','aptidao-da-mesa'];
    const normal=abilityProgress(actor);
    actor.house={noAptLevels:true};
    const homebrew=abilityProgress(actor);
  `);
  assert.ok(run("normal.rows.some(row=>row.kind==='Aptidão') && normal.aptLevels && normal.pending>homebrew.pending"));
  assert.ok(run("homebrew.rows.every(row=>row.kind!=='Aptidão') && homebrew.aptLevels===null"));
  assert.ok(run("homebrew.rows.some(row=>row.kind==='Especialização' && row.need>0)"));
  assert.ok(run("![1,2,22].flatMap(l=>levelGrants(actor,l)).some(text=>/aptidão/i.test(text))"));
  assert.equal(run('homebrew.over'),0);
  assert.ok(run("actor.abilities.includes('aptidao-da-mesa')"));
});

test('painel de escolhas some ao concluir todas as pendências e mantém o histórico de níveis',()=>{
  const {run,node}=app();
  run(`
    const actor=fresh();
    state={sheets:[actor],active:actor.id};
    const talent=Rules.abilities.find(x=>x.category==='Talento'&&!ChoiceRules[x.id]&&Rules.eligible(actor,x));
    actor.abilities=[talent.id];
    actor.choices={'lutador-empolgacao':['Ajuste']};
    render();
  `);
  assert.equal(run('pendingChoices(actor)'),1);
  assert.match(node('#main').innerHTML,/aria-label="Escolhas por nível"/);
  run("actor.choices['lutador-empolgacao'].push('Comando');render()");
  assert.equal(run('pendingChoices(actor)'),0);
  assert.doesNotMatch(node('#main').innerHTML,/aria-label="Escolhas por nível"|Tudo escolhido|tabbadge pending-choices/);
  assert.match(node('#main').innerHTML,/O que cada nível concedeu/);
  assert.match(node('#main').innerHTML,/<details class="levels">[\s\S]*Habilidade base da especialização/);
  run("actor.choices['lutador-empolgacao'].pop();render()");
  assert.match(node('#main').innerHTML,/aria-label="Escolhas por nível"/);
});

test('retratos de estado são opcionais e voltam ao retrato original ao recuperar vida e alma',async()=>{
  const a=app();
  a.run(`
    const actor=fresh();state={sheets:[actor],active:actor.id};
    portraitCache.set(actor.id,'data:image/webp;base64,QQ==');
    shrinkPortrait=async file=>file;
  `);
  assert.match(a.run('profile(actor)'),/base64,QQ==/);
  a.click('portraitsettings');
  const settings=a.node('#dialogbody').innerHTML;
  assert.equal((settings.match(/class="portrait-change"/g)||[]).length,3);
  for(const slot of ['normal','machucado','almaCritica'])assert.match(settings,new RegExp('data-portrait-slot="'+slot+'"'));
  await a.run("setPortraitSlot(actor,'machucado','data:image/webp;base64,Qg==')");
  await a.run("setPortraitSlot(actor,'almaCritica','data:image/webp;base64,Qw==')");
  a.run('actor.damage=Math.ceil(liveResources(actor).pv/2);');
  assert.match(a.run('profile(actor)'),/base64,Qg==/);
  assert.match(a.run('profile(actor)'),/data-condition="hurt"/);
  a.run('actor.soulDamage=liveResources(actor).soul-1;');
  assert.match(a.run('profile(actor)'),/base64,Qw==/);
  assert.match(a.run('profile(actor)'),/data-condition="soul-critica"/);
  assert.match(a.run('portraitArt(actor,true)'),/base64,QQ==/);
  a.run("writePortraitVariant(actor,'almaCritica',null)");
  assert.match(a.run('profile(actor)'),/base64,Qg==/);
  a.run('actor.damage=0;actor.soulDamage=0;');
  assert.match(a.run('profile(actor)'),/base64,QQ==/);
  assert.match(a.run('profile(actor)'),/data-condition="stable"/);
  const data=JSON.parse(a.run('payload(actor)'));
  assert.equal(data.sheet.statePortraits.machucado,'data:image/webp;base64,Qg==');
  assert.equal(data.portrait,'data:image/webp;base64,QQ==');
  assert.equal(validSheet({...data,summary:{id:data.sheet.id},revision:null}),true);
  data.sheet.statePortraits.almaCritica='https://invalid.test/portrait.webp';
  assert.equal(validSheet({...data,summary:{id:data.sheet.id},revision:null}),false);
});

test('indicador exibe lado a lado os estados físicos e da alma quando coexistem',()=>{
  const {run}=app();
  run(`
    const actor=fresh();state={sheets:[actor],active:actor.id};
    const physical=(cur,max=100)=>({cur,max,key:lifeKey(cur,max)});
    const bar=(pv,alma=100)=>profileCondition(physical(pv),soulStatus(alma,100));
  `);
  assert.match(run('bar(51)'),/data-condition="stable"[\s\S]*Estável/);
  assert.match(run('bar(50)'),/data-condition="hurt"[\s\S]*Machucado/);
  assert.match(run('bar(11)'),/data-condition="hurt"/);
  assert.match(run('bar(10)'),/data-condition="danger"[\s\S]*Perigo/);
  assert.ok(run("bar(11).includes(icon('skull'))"));
  assert.ok(run("bar(10).includes(icon('skull-cracked'))"));
  assert.match(run('bar(0)'),/data-condition="danger"/);
  assert.ok(run("bar(10,75).includes(icon('heart-fissure'))"));
  assert.match(run('bar(0,40)'),/data-condition="soul-instavel"/);
  assert.ok(run("bar(0,40).includes(icon('heartcrack'))"));
  assert.match(run('bar(5,24)'),/data-condition="soul-critica"[\s\S]*Alma crítica/);
  assert.ok(run("bar(5,24).includes(icon('heart-split'))"));
  assert.match(run('bar(5,24)'),/class="profile-conditions dual"[\s\S]*data-condition="soul-critica"[\s\S]*data-condition="danger"/);
  assert.match(run('bar(50,75)'),/data-condition="soul-danificada"[\s\S]*data-condition="hurt"/);
  assert.match(run('bar(90,0)'),/data-condition="soul-destruida"/);
  assert.doesNotMatch(run('bar(90,0)'),/data-condition="stable"/);
  assert.ok(run("bar(90,0).includes(icon('heart-shattered'))"));
  assert.equal(run("new Set(Object.values(conditionIcons).map(icon)).size"),7);
  assert.doesNotMatch(run('bar(5,24)'),/<progress/);
  run('actor.damage=liveResources(actor).pv;actor.tempPV=1000;actor.soulDamage=liveResources(actor).soul-1');
  assert.match(run('profile(actor)'),/<h1 id="character-name"><button[^>]+data-v="name"/);
  assert.match(run('profile(actor)'),/data-condition="soul-critica"/);
  run('actor.soulDamage=0');
  assert.match(run('profile(actor)'),/data-condition="danger"/);
});

test('estilo legado continua disponível e um novo estilo recebe técnicas no seu próprio repertório',()=>{
  const a=app();
  a.run(`
    const actor=fresh();actor.level=8;actor.className='Restringido';
    actor.martial={name:'Estilo antigo',basics:'Fundamento antigo',techniques:[{id:'antiga',name:'Passiva antiga',kind:'passiva',level:1}]};
    state={sheets:[actor],active:actor.id};location.hash='#marcial';render();
    const before=liveResources(actor).pe;
  `);
  assert.match(a.node('#main').innerHTML,/Estilo antigo/);
  assert.equal(a.run('actor.martialStyles'),undefined);
  a.click('mstylenew');
  assert.equal(a.run('actor.martialStyles'),undefined);
  a.submit({id:'martialstyleform',dataset:{id:''},data:{name:'Novo estilo'}});
  const second=a.run('martialActive(actor).id');
  a.click('mstyletab','estilo-legado');
  a.submit({
    id:'martialform',dataset:{id:'',style:second},elements:{enableAttack:{checked:false}},
    data:{name:'Passiva nova',kind:'passiva',level:'2'},querySelectorAll:()=>[]
  });
  assert.equal(a.run('actor.martialStyles.length'),2);
  assert.equal(a.run('actor.martialStyles[0].techniques[0].id'),'antiga');
  assert.equal(a.run('actor.martialStyles[1].techniques[0].name'),'Passiva nova');
  assert.equal(validSheet(a.run('({sheet:actor,summary:summary(actor),revision:null})')),true);
  assert.equal(a.run('liveResources(actor).pe'),a.run('before-4'));
  assert.doesNotMatch(a.node('#main').innerHTML,/Passiva nova/);
  a.click('mstyletab',second);
  assert.match(a.node('#main').innerHTML,/Passiva nova/);
  a.click('mstyleconfirm',second);
  assert.equal(a.run('liveResources(actor).pe'),a.run('before'));
  assert.equal(a.run('actor.martialStyles[0].name'),'Estilo antigo');
});

test('armadura converte toda a Defesa do uniforme em RD com o mesmo revestimento e encantamentos',()=>{
  const a=app();
  a.run(`
    const actor=fresh();
    const uniform={id:'uniforme',name:'Uniforme',type:'armadura',mod:'medio',equipped:true,enchant:['Blindado'],carried:true};
    const armor={...uniform,id:'armadura',name:'Armadura',protection:'rd',equipped:false};
    actor.gear=[uniform,armor];state={sheets:[actor],active:actor.id};
    const base=Rules.resources(actor).defense;
  `);
  assert.equal(a.run('liveResources(actor).defense'),a.run('base+6'));
  assert.equal(a.run('liveResources(actor).rd'),0);
  assert.match(a.run("gearFields(actor,'armadura',armor)"),/Armadura \(RD\)/);
  a.click('gearequip','armadura');
  assert.equal(a.run('uniform.equipped'),false);
  assert.equal(a.run('liveResources(actor).defense'),a.run('base'));
  assert.equal(a.run('liveResources(actor).rd'),6);
  assert.match(a.run('gearDetail(actor,armor)'),/\+2 na RD da armadura/);
  a.run("actor.soulDamage=liveResources(actor).soul-1");
  assert.equal(a.run('liveResources(actor).armorRd'),0);
});

test('efeitos configurados usam gatilhos, custos, limites e dados com transformação única',()=>{
  const {run}=app();
  run(`
    const actor=fresh();actor.level=12;state={sheets:[actor],active:actor.id};
    actor[campaignOverride]={mechanics:{enabled:{effects:true,defenses:true},types:[]}};
    const x={id:'homebrew',name:'Homebrew',custom:true,category:'Personalizada',level:1,description:'Narrativa',
      mechanicalEffects:[{id:'maximo',name:'Dados',trigger:'damage',op:'maximize',value:1,conditionType:'Impacto',confirm:false,cost:1,uses:1,rest:'long',description:''}]};
    actor.custom=[x];actor.abilities=[x.id];
    const plan=availableMechanicalEffects(actor,['damage'],['Impacto']),start=resCurrent(actor,'pe');
  `);
  assert.equal(run('availableMechanicalEffects(actor,["damage"],["Cortante"]).length'),0);
  assert.equal(run('availableMechanicalEffects(actor,["attack"],["Impacto"]).length'),0);
  assert.equal(run('resolvePool(readTerms("1d6"),1,false,()=>1,mechanicalDicePlan(plan)).total'),6);
  assert.match(run('resolvePool(readTerms("1d6"),1,false,()=>1,mechanicalDicePlan(plan)).parts[0]'),/1→6/);
  run('spendMechanicalEffects(actor,mechanicalPlan(actor,plan));');
  assert.equal(run("resCurrent(actor,'pe')"),run('start-1'));
  assert.equal(run('availableMechanicalEffects(actor,["damage"],["Impacto"]).length'),0);
  run("rechargeAbilityUses(actor,'long')");
  assert.equal(run('availableMechanicalEffects(actor,["damage"],["Impacto"]).length'),1);
  assert.throws(()=>run('mechanicalPlan(actor,[...plan,...plan])'),/apenas um/);
  assert.equal(validSheet(run('({sheet:actor,summary:summary(actor),revision:null})')),true);
  run("x.mechanicalEffects[0].op='script'");
  assert.equal(validSheet(run('({sheet:actor,summary:summary(actor),revision:null})')),false);
});

test('explosões oficiais usam só os máximos do dano do feitiço e mantêm a rolagem original',()=>{
  const {run}=app();
  run(`
    const actor=fresh();actor.className='Especialista em Técnica';actor.level=12;
    actor.abilities=['especialista-em-tecnica-explosao-encadeada','especialista-em-tecnica-explosao-maxima'];
    state={sheets:[actor],active:actor.id};
    const x={name:'Feitiço',attack:{damage:'2d6 + 1d8 + 2',effectDice:'1d4',reroll:1,explode:true}};
    const access=spellExplosionAccess(actor),faces=[1,6,4,8,4];const original=attackRoll(actor,x,true,true,()=>faces.shift(),false,null,access);
    const final=finishSpellExplosion(original,original.spellExplosion.maxima,true,sides=>sides);
  `);
  assert.equal(run('access.maximum'),true);
  assert.equal(run('original.total'),24);
  assert.match(run('original.expr'),/1→6/);
  assert.equal(run('original.spellExplosion.maxima.join()'),'6,8');
  assert.equal(run('final.total'),46);
  assert.equal(run('final.burst.extra.length'),2);
  assert.equal(run('final.burst.bonus'),8);
  assert.match(run('rollCardHtml(final,"teste","")'),/Explosão Máxima/);
  run('actor.level=9');
  assert.equal(run('spellExplosionAccess(actor).maximum'),false);
});

test('cura excedente converte PV sem acumular temporários existentes e conserva a cura comum',()=>{
  const {run}=app();
  run(`
    const actor=fresh();actor.pvAdjust=100-liveResources(actor).pv;
    actor.damage=25;actor.tempPV=12;state={sheets:[actor],active:actor.id};
    const first=applyHealing(actor,50,{percent:100});
  `);
  assert.equal(run('resCurrent(actor,"pv")'),100);
  assert.equal(run('actor.tempPV'),25);
  assert.deepEqual(JSON.parse(run('JSON.stringify(first)')),{recovered:25,excess:25,converted:13});
  assert.equal(run('applyHealing(actor,50,{percent:50,cap:4,round:"down"}).converted'),0);
  run('actor.tempPV=0;actor.damage=5;applyHealing(actor,7,null)');
  assert.equal(run('actor.tempPV'),0);
  assert.equal(run('applyHealing(actor,9,{percent:50,round:"up"}).converted'),5);
  assert.equal(run('applyHealing(actor,500,{percent:100}).converted'),45);
  assert.equal(run('summary(actor).pv.temp'),50);
});

test('progressão de Concentrar soma bônus e herda custos e ação no nível correto',()=>{
  const {run}=app();
  run(`
    const rd=[1,1,1,2,1,1,1,2,2,3],damage=[1,1,1,2,1,1,1,2,2,5];
    const mods=(r,d)=>[{t:'rd',v:r,op:'default'},{t:'damage',v:d,op:'default'}];
    const levels=rd.map((n,i)=>({modifiers:mods(n,damage[i])}));
    Object.assign(levels[0],{description:'Aura',action:'Movimento ou Bônus',maintenance:1,outsideLimit:true});
    Object.assign(levels[3],{action:'Movimento ou Reação',maintenance:2});
    Object.assign(levels[7],{action:'Ação Livre',maintenance:3});
    const p={rank:10,max:10,mode:'add',levels,intensify:{mode:'extra',limit:3,modifiers:mods(2,2)}};
  `);
  assert.deepEqual(JSON.parse(run('JSON.stringify(aptitudeBenefits(p,10))')),{
    rank:10,extra:0,effective:10,info:{maintenance:3,outsideLimit:true,action:'Ação Livre'},
    text:[{level:1,description:'Aura'}],effects:[{t:'rd',v:15},{t:'damage',v:17}]
  });
  assert.equal(run("aptitudeBenefits(p,6).info.action"),'Movimento ou Reação');
  assert.equal(run("aptitudeBenefits(p,6).info.maintenance"),2);
  assert.equal(run("aptitudeBenefits(p,10,2).effects[0].v"),19);
  assert.equal(run("aptitudeBenefits(p,10,2).effects[1].v"),21);
  assert.equal(run("aptitudeBenefits(p,10,2).effective"),12);
  assert.equal(run('p.rank'),10);
  assert.equal(run("aptitudeBenefits({...p,intensify:{mode:'levels'}},8,30).effective"),10);
});

test('aptidão substitutiva mantém campos omitidos, permite somar e aceita custo e bônus zerados',()=>{
  const {run}=app();
  run(`
    const p={rank:3,max:4,mode:'replace',levels:[
      {maintenance:2,activation:1,outsideLimit:true,action:'Comum',modifiers:[{t:'rd',v:3,op:'default'},{t:'hit',v:1,op:'default'}]},
      {maintenance:0,outsideLimit:false,modifiers:[{t:'rd',v:2,op:'add'}]},
      {action:'Livre',modifiers:[{t:'rd',v:0,op:'replace'},{t:'damage',v:'1d6',op:'default'}]},
      {}
    ]};
  `);
  assert.equal(run("JSON.stringify(aptitudeBenefits(p,2).effects)"),'[{"t":"rd","v":5}]');
  assert.equal(run("JSON.stringify(aptitudeBenefits(p,4).effects)"),'[{"t":"damage","v":"1d6"}]');
  assert.deepEqual(JSON.parse(run("JSON.stringify(aptitudeBenefits(p,4).info)")),{maintenance:0,activation:1,outsideLimit:false,action:'Livre'});
});

test('buffs por nível da mesma aptidão são alternativos e respeitam aquisição e expiração',()=>{
  const {run,click}=app();
  run(`
    const actor=fresh();actor.level=15;state={sheets:[actor],active:actor.id};
    const x={id:'minha-aptidao',name:'Proteção',description:'Descrição',category:'Aptidão',level:1,
      progression:{rank:2,max:2,mode:'add',levels:[{},{}]}};
    actor.custom=[x];actor.abilities=[x.id];
    const first={id:'primeiro',name:'Proteção I',effects:[{t:'rd',v:2}],active:false,aptitude:aptitudeBuffLink(actor,x,1,0)};
    const second={id:'segundo',name:'Proteção II',rounds:1,effects:[{t:'rd',v:5}],active:false,aptitude:aptitudeBuffLink(actor,x,2,0)};
    actor.buffs=[first,second];const grants=abilityProgress(actor).rows.find(r=>r.kind==='Aptidão').have;
  `);
  assert.equal(run("buffSum(actor,'rd')"),0);
  run('setBuff(actor,first,true);setBuff(actor,second,true)');
  assert.equal(run('first.active'),false);
  assert.equal(run("buffSum(actor,'rd')"),5);
  assert.equal(run('grants'),1);
  run('advanceBuffRound(actor)');
  assert.equal(run("buffSum(actor,'rd')"),0);
  run('setBuff(actor,second,true);x.progression.rank=1;reconcile(actor)');
  assert.equal(run('second.active'),false);
  assert.equal(run('aptitudeBuffAvailable(actor,second.aptitude)'),false);
  assert.match(run('setBuff(actor,second,true)'),/Adquira/);
  run('setBuff(actor,first,true)');
  click('buffconfirm','primeiro');
  assert.equal(run("buffSum(actor,'rd')"),0);
  assert.equal(run('actor.buffs.length'),1);
  assert.equal(validSheet(run('({sheet:actor,summary:summary(actor),revision:null})')),true);
  run('actor.className="Restringido"');
  assert.equal(run('aptitudeBuffAvailable(actor,first.aptitude)'),false);
  run('x.progression.rank=9');
  assert.equal(validSheet(run('({sheet:actor,summary:summary(actor),revision:null})')),false);
});

test('carga oficial usa as tabelas de armas e a regra de uniformes e escudos da página 129',()=>{
  const {run}=app();
  assert.equal(run("catalogGearSlots({type:'arma',base:'Manoplas'})"),1);
  assert.equal(run("catalogGearSlots({type:'arma',base:'Espada Colossal'})"),4);
  assert.equal(run("catalogGearSlots({type:'arma',base:'Arma autoral'})"),undefined);
  assert.equal(run("Object.keys(Equip.uniforms).map(mod=>catalogGearSlots({type:'armadura',mod})).join()"),'0,0,2,4,0');
  assert.equal(run("Object.keys(Equip.shields).map(shield=>catalogGearSlots({type:'escudo',shield})).join()"),'2,2,2,2');
  assert.equal(run("catalogGearSlots({type:'artifact'})"),undefined);
});

test('prévia de carga respeita quantidade, zero personalizado e registros legados',()=>{
  const {run}=app();
  run(`
    const actor=fresh(),legacy={id:'antiga',type:'arma',base:'Adaga',slots:'2.5',qty:3};
    actor.gear=[legacy,{id:'escudo',type:'escudo',shield:'leve',qty:1}];
    state={sheets:[actor],active:actor.id};
    const parts={'#gear-slot-mode':{},'[data-act="gearslotsreset"]':{},'[data-gear-load-preview]':{dataset:{}}};
    const form={dataset:{id:legacy.id,type:'arma',slotsCustom:'1'},querySelector:key=>parts[key],elements:{
      slots:{value:'2.5',validity:{valid:true}},qty:{value:'3',validity:{valid:true}},base:{value:'Espada Colossal'},carried:{checked:true}
    }};
  `);
  assert.equal(run('inventory(actor).used'),8.5);
  assert.equal(run('inventory(actor).overloaded'),true);
  assert.equal(run('gearSlotsCustom(legacy)'),true);
  assert.equal(run('gearSlotsCustom(actor.gear[1])'),true);
  assert.match(run("gearSlotsField(actor.gear[1],2)"),/name="slots" value="1"/);
  run('gearLoadPreview(form,true)');
  assert.equal(run('form.elements.slots.value'),'2.5');
  assert.match(run("parts['[data-gear-load-preview]'].textContent"),/8,5 \/ 8.*Sobrecarregado/);
  run("form.elements.slots.value='0';gearLoadPreview(form)");
  assert.match(run("parts['[data-gear-load-preview]'].textContent"),/1 \/ 8.*Dentro do limite/);
  assert.equal(run('gearSlotsCustom({...legacy,slots:1,slotsCustom:true})'),true);
  run("form.dataset.slotsCustom='';gearLoadPreview(form,true)");
  assert.equal(run('form.elements.slots.value'),4);
  assert.match(run("parts['[data-gear-load-preview]'].textContent"),/13 \/ 8.*Sobrecarregado/);
  run("form.elements.qty.value='4';gearLoadPreview(form)");
  assert.match(run("parts['[data-gear-load-preview]'].textContent"),/17 \/ 8.*Acima do máximo/);
  assert.equal(run('legacy.slots'),'2.5');
  assert.equal(validSheet(run('({sheet:actor,summary:summary(actor),revision:null})')),true);
});

test('artefatos suportam registros livres, bônus condicionais e cinco excessos sem alterar a carga',()=>{
  const a=app();
  a.run(`
    const actor=fresh();actor.level=10;state={sheets:[actor],active:actor.id};
    const caos={id:'caos',type:'artifact',qty:1,slots:1,name:'Invólucro do Caos',artifact:{supernatural:'Cria e movimenta barreiras.'}};
    const midas={id:'midas',type:'artifact',qty:1,slots:2,name:'Toque de Midas',gearColor:'#D9B66E',gearHistory:'Registro do cajado',
      gearMods:[{t:'skill',k:'Ocultismo',v:5,when:'held'},{t:'skill',k:'Feitiçaria',v:5,when:'held'},{t:'spellhit',v:10,when:'held'}],
      artifact:{subcategory:'Canalizador',properties:[{name:'Purificação',value:'3 rodadas'}],cracks:0,usage:{mode:'manual',limit:3,count:0,reset:'long',overcrack:true},
        counters:[{id:'selos',name:'Selos',value:1,min:0,max:4,display:'segments',reset:'short'}]}};
    actor.gear=[caos,midas];const before=skillTotal(actor,'Feitiçaria'),hit=techNumbers(actor,{attr:'INT'}).hit;
  `);
  assert.match(a.run('artifactDetails(actor,caos)'),/Cria e movimenta barreiras/);
  assert.doesNotMatch(a.run('artifactDetails(actor,caos)'),/Utilizações|rachaduras/);
  assert.equal(a.run('inventory(actor).used'),3);
  a.run('midas.gearModes={held:true,manual:true}');
  assert.equal(a.run("skillTotal(actor,'Feitiçaria')-before"),5);
  assert.equal(a.run("techNumbers(actor,{attr:'INT'}).hit-hit"),10);
  assert.equal(a.run("buffSum(actor,'hit')"),0);
  assert.equal(a.run("(() => {const states=[];for(let i=0;i<8;i++){completeArtifactUse(actor,midas);states.push(midas.artifact.cracks)}return states.join(',')})()"),'0,0,0,1,2,3,4,5');
  assert.equal(a.run('midas.artifact.usage.count'),8);
  assert.equal(a.run('midas.artifact.destruction.use'),8);
  assert.throws(()=>a.run('completeArtifactUse(actor,midas)'),/não pode ser utilizado/i);
  assert.equal(a.run("skillTotal(actor,'Feitiçaria')-before"),0);
  assert.equal(a.run("techNumbers(actor,{attr:'INT'}).hit-hit"),0);
  assert.equal(a.run('inventory(actor).used'),3);
  assert.equal(a.run('midas.gearHistory'),'Registro do cajado');
  assert.equal(validSheet(a.run('({sheet:actor,summary:summary(actor),revision:null})')),true);
});

test('descansos reiniciam recursos configurados e preservam as rachaduras e o registro da destruição',()=>{
  const a=app();
  a.run(`
    const actor=fresh();state={sheets:[actor],active:actor.id};
    const uses={count:7,limit:3,mode:'fixed',reset:'long',overcrack:true};
    const counter={id:'selos',name:'Selos',min:0,max:4,value:1,display:'segments',reset:'short'};
    const intact={type:'artifact',artifact:{cracks:4,usage:{...uses},counters:[{...counter}]}};
    const destroyed={type:'artifact',artifact:{cracks:5,usage:{...uses,count:8},counters:[{...counter}],destruction:{source:'overuse',use:8,at:Date.now()}}};
    actor.gear=[intact,destroyed];shortRest(actor,{});
  `);
  assert.equal(a.run('intact.artifact.counters[0].value'),4);
  assert.equal(a.run('intact.artifact.usage.count'),7);
  a.run('longRest(actor)');
  assert.equal(a.run('intact.artifact.usage.count'),0);
  assert.equal(a.run('intact.artifact.cracks'),4);
  assert.equal(a.run('destroyed.artifact.usage.count'),8);
  assert.equal(a.run('destroyed.artifact.counters[0].value'),1);
  assert.equal(a.run('destroyed.artifact.destruction.use'),8);
});

test('expansão pela regra opcional exige técnica e nível 8, aceita efeitos opcionais e conserva registros anteriores',()=>{
  const a=app();
  a.run("const actor=fresh();actor.level=7;actor.house={noAptLevels:true};state={sheets:[actor],active:actor.id};location.hash='#tecnica';render()");
  assert.doesNotMatch(a.node('#main').innerHTML,/Adicionar expansão/);
  const form={id:'domainform',data:{name:'Expansão inicial',cost:'15',area:'9 m'}};
  a.submit(form);
  assert.equal(a.run('actor.domains'),undefined);
  a.run('actor.level=8;render()');
  assert.doesNotMatch(a.node('#main').innerHTML,/Adicionar expansão/);
  a.submit(form);
  assert.equal(a.run('actor.domains'),undefined);
  a.run("actor.techniques=[{id:'tec',name:'Técnica',spells:[]}];render()");
  assert.match(a.node('#main').innerHTML,/Adicionar expansão/);
  assert.match(a.node('#main').innerHTML,/Nova técnica[\s\S]*class="add domain-add"[^>]*data-act="domainedit"/);
  a.click('domainedit');
  assert.match(a.node('#dialogbody').innerHTML,/id="domainform"/);
  a.submit(form);
  assert.match(a.node('#main').innerHTML,/Expansão inicial/);
  assert.match(a.node('#main').innerHTML,/id="tech-domain-tab"[^>]*aria-selected="true"/);
  assert.match(a.node('#main').innerHTML,/Técnica de referência[\s\S]*CD da técnica/);
  assert.doesNotMatch(a.node('#main').innerHTML,/Funcionamento básico|id="techbasics"/);
  a.click('techtab','tec');
  assert.match(a.node('#main').innerHTML,/Funcionamento básico/);
  assert.doesNotMatch(a.node('#main').innerHTML,/class="panel domain-card"/);
  a.click('techdomain');
  assert.match(a.node('#main').innerHTML,/class="panel domain-card"/);
  a.run("const domainId=actor.domains[0].id;actor.domains.push({id:'arquivada',name:'Registro anterior'});actor.level=7;render()");
  assert.match(a.node('#main').innerHTML,/Expansão inicial/);
  assert.doesNotMatch(a.node('#main').innerHTML,/Adicionar expansão|data-act="domainedit"/);
  a.run('actor.level=8;render()');
  a.submit({...form,data:{...form.data,name:'Nome editado',effect0Name:'Travessia',effect0Description:'Tubos de vento',
    effect2Name:'Eco',effect2Description:'Segundo impacto',guaranteedName:'Lâminas',guaranteedDescription:'Chuva de lâminas'}});
  assert.equal(a.run('actor.domains[0].id'),a.run('domainId'));
  assert.equal(a.run('actor.domains[1].id'),'arquivada');
  assert.match(a.node('#main').innerHTML,/Nome editado/);
  assert.match(a.node('#main').innerHTML,/Travessia/);
  assert.match(a.node('#main').innerHTML,/Lâminas/);
  assert.equal(a.run('actor.domains[0].effects.filter(x=>x.name).length'),2);
  assert.equal(validSheet(a.run('({sheet:actor,summary:summary(actor),revision:null})')),true);
  a.run("actor.domains[0]={id:'antiga',name:'Legada',effect:'Texto antigo do acerto',description:'Domínio antigo'};render()");
  assert.match(a.node('#main').innerHTML,/Texto antigo do acerto/);
  a.click('domainedit');
  assert.match(a.node('#dialogbody').innerHTML,/name="guaranteedDescription"[^>]*>Texto antigo do acerto/);
});

test('aba da expansão fica depois das técnicas e mostra os números da técnica escolhida',()=>{
  const a=app();
  a.run(`
    const actor=fresh();actor.level=10;
    actor.techniques=[{id:'ar',name:'Ventos do Norte',spells:[]},{id:'terra',name:'Rocha Viva',spells:[]}];
    actor.domains=[{name:'Catedral do Vendaval',cost:'25 PE'}];
    state={sheets:[actor],active:actor.id};location.hash='#tecnica';render();
  `);
  const nav=a.node('#main').innerHTML;
  assert.match(nav,/Ventos do Norte[\s\S]*Rocha Viva[\s\S]*id="tech-domain-tab"/);
  assert.doesNotMatch(nav,/class="add domain-add"/);
  a.click('techtab','terra');
  a.click('techdomain');
  assert.match(a.node('#main').innerHTML,/Técnica de referência[\s\S]*?Rocha Viva[\s\S]*?CD da técnica/);
  assert.match(a.node('#main').innerHTML,/class="domain-metrics"[\s\S]*25 PE/);
  a.run("actor.techniques.push({id:'mar',name:'Maré',spells:[]});render()");
  assert.match(a.node('#main').innerHTML,/Maré[\s\S]*id="tech-domain-tab"[^>]*aria-selected="true"/);
});

test('aba Ataques permite cadastrar, rolar, editar e remover uma cura',()=>{
  const a=app();
  a.run("const actor=fresh();actor.attrs.SAB=16;actor.damage=6;actor.tempPV=4;actor.peAdjust=10;actor.tempPE=1;state={sheets:[actor],active:actor.id};tab='Ataques';render()");
  assert.match(a.node('#main').innerHTML,/Adicionar cura/);
  a.click('healingnew');
  assert.match(a.node('#dialogbody').innerHTML,/Fórmula de cura/);
  const form={id:'healingform',dataset:{id:''},data:{name:'Toque curativo',healingPool:'2d6 + 1',attr:'SAB',description:'Toque',peCost:'3'}};
  a.submit(form);
  assert.match(a.node('#main').innerHTML,/Rolar cura · 3 PE/);
  assert.equal(validSheet(a.run('({sheet:actor,summary:summary(actor),revision:null})')),true);
  const id=a.run('actor.heals[0].id');
  assert.equal(a.run('healingRoll(actor,actor.heals[0],()=>2).total'),8);
  a.click('healingroll',id);
  assert.match(a.run('actor.history[0].name'),/^Cura · Toque curativo/);
  assert.equal(a.run('actor.damage'),0);
  assert.equal(a.run('actor.tempPV'),4);
  assert.equal(a.run('actor.tempPE'),0);
  assert.equal(a.run('actor.spent'),2);
  assert.match(a.run('actor.history[0].expr'),/Gasto de 3 PE · 6 PV recuperados/);
  a.run('actor.spent=liveResources(actor).pe;actor.damage=6');
  a.click('healingroll',id);
  assert.equal(a.run('actor.damage'),6);
  assert.equal(a.run('actor.history.length'),1);
  assert.match(a.node('#toast').textContent,/Saldo insuficiente/);
  a.click('healingedit',id);
  assert.match(a.node('#dialogbody').innerHTML,/value="2d6 \+ 1"/);
  assert.match(a.node('#dialogbody').innerHTML,/name="peCost" value="3"/);
  a.submit({...form,dataset:{id},data:{...form.data,name:'Cura editada'}});
  assert.equal(a.run('actor.heals.length'),1);
  assert.equal(a.run('actor.heals[0].name'),'Cura editada');
  a.submit({...form,dataset:{id},data:{...form.data,name:'Cura editada',healingPool:'-20',peCost:'0'}});
  a.click('healingroll',id);
  assert.equal(a.run('actor.damage'),6);
  assert.match(a.run('actor.history[0].expr'),/0 PV recuperados/);
  a.click('healingconfirm',id);
  assert.equal(a.run('actor.heals.length'),0);
});

test('regras por campanha prevalecem sobre preferências antigas e integram PE e alma',()=>{
  const a=app();
  a.run(`
    const actor=fresh(),other=fresh();
    actor.house={kokusen:true};actor.level=1;actor.peAdjust=3;actor.soulAdjust=12;
    actor.soulDamage=20;actor.soulWound=4;
    state={sheets:[actor,other],active:actor.id};
    const before=liveResources(actor);
    characterCampaigns.set(actor.id,{id:'mesa',name:'Campanha',house:{
      doublePE:true,lockedSoul:true,noAptLevels:true,martialAll:true,legendary:true
    }});
  `);
  assert.equal(a.run('before.pe'),7);
  assert.equal(a.run('liveResources(actor).pe'),11);
  assert.equal(a.run('liveResources(other).pe'),4);
  assert.equal(a.run('maxLevel(actor)'),30);
  assert.equal(a.run("house(actor,'kokusen')"),false);
  assert.equal(a.run('martialAllowed(actor)'),true);
  assert.equal(a.run("Rules.requirements(actor,{aptReq:{CL:3}}).length"),0);
  assert.equal(a.run('soulState(actor).max'),100);
  assert.equal(a.run('soulState(actor).cur'),80);
  assert.equal(a.run('liveResources(actor).pv'),a.run('before.pv'));
  a.run("applyRes(actor,'soul','sub',15)");
  assert.equal(a.run('actor.soulDamage'),35);
  assert.equal(a.run('soulState(actor).cur'),65);
  assert.equal(a.run('soulState(actor).key'),'danificada');
  a.run("applyRes(actor,'soul','add',15)");
  assert.equal(a.run('soulState(actor).cur'),80);
  a.run('actor.soulMaxLoss=10');
  assert.equal(a.run('soulState(actor).max'),90);
  assert.equal(a.run('soulState(actor).cur'),70);
  a.run("resEditing='soul';tab='Buffs';render()");
  assert.match(a.node('#main').innerHTML,/data-v="soul:-1"/);
  assert.match(a.node('#main').innerHTML,/id="resform" data-type="soul"/);
  assert.match(a.node('#main').innerHTML,/data-pct="77\.78"/);
  assert.doesNotMatch(a.node('#main').innerHTML,/data-v="ext:soulmax"|data-act="gmsoulmax"/);
  a.click('resource','soul:-1');
  assert.equal(a.run('soulState(actor).cur'),69);
  a.run("applyRes(actor,'soul','set',200)");
  assert.equal(a.run('soulState(actor).cur'),90);
  a.run("actor.soulDamage=120;actor.soulWound=5;applyRes(actor,'soul','add',1)");
  assert.equal(a.run('soulState(actor).cur'),1);
  assert.equal(a.run('actor.soulWound'),4);
  a.run("actor.className='Restringido'");
  assert.equal(a.run('liveResources(actor).pe'),15);
  a.run("characterCampaigns.set(actor.id,{id:'mesa',house:{}});actor.level=25");
  assert.equal(a.run('maxLevel(actor)'),25);
  assert.ok(a.run('soulState(actor).cur < soulState(actor).max'));
  assert.equal(a.run('actor.soulMaxLoss'),10);
});

test('a regra de alma mantém 100 de base, aplica a habilidade lendária e deixa o jogador ajustar a integridade atual',()=>{
  const a=app();
  a.run(`
    const actor=fresh(),awakening='consciencia-absoluta-da-alma';
    const mesa={id:'mesa',house:{lockedSoul:true,legendary:true}};
    state={sheets:[actor],active:actor.id};characterCampaigns.set(actor.id,mesa);
    actor.level=21;actor.abilities=[awakening,awakening];actor.soulAdjust=99;
  `);
  assert.equal(a.run('liveResources(actor).soul'),100);
  a.run('actor.level=22;render()');
  assert.equal(a.run('liveResources(actor).soul'),125);
  assert.match(a.node('#main').innerHTML,/Consciência Absoluta da Alma \+25/);
  a.click('resource','soul:-1');
  assert.equal(a.run('resCurrent(actor,"soul")'),124);
  a.run("actor.soulMaxLoss=10;applyRes(actor,'soul','set',80);render()");
  assert.equal(a.run('resCurrent(actor,"soul")'),80);
  assert.equal(a.run('liveResources(actor).soul'),115);
  assert.match(a.node('#main').innerHTML,/data-pct="69\.57"/);
  const card=a.run(`gmData.mesas={tables:[mesa],assign:{chave:'mesa'}};
    gmCard({...summary(actor),key:'chave',soulDamage:35,soulMaxLoss:10})`);
  assert.match(card,/>80 <small>\/ 115<\/small>/);
  a.run("actor.abilities.push('melhoria-de-alma');changeGmSoulMax(actor,'increase',5)");
  assert.equal(a.run('soulState(actor).max'),135);
  assert.equal(a.run('soulState(actor).cur'),95);
});

test('o Escudo reduz, devolve e aumenta a alma máxima sem curar a alma atual',async()=>{
  const {run,click,node}=app();
  const key='escudo/jogador/ficha';
  run([
    "const actor={...fresh(),id:'ficha',soulDamage:10}",
    "const campaign={id:'mesa',house:{lockedSoul:true,legendary:true}}",
    "const sheetKey='escudo/jogador/ficha';let savedSheet=actor,revision='r1';const adjustments=[]",
    "gmView=true;permitted=true;gmPaint=()=>{}",
    "gmData.mesas={tables:[campaign],assign:{[sheetKey]:'mesa'}}",
    "gmData.sheets=[{key:sheetKey,name:'Alma',soul:{value:90,max:100},soulDamage:10}]",
    "apiFetch=async (path,options)=>{if(options?.method==='PUT'){const body=JSON.parse(options.body);adjustments.push(body);savedSheet=body.sheet;revision='r'+(adjustments.length+1);return {ok:true,json:async()=>({revision})}}return {ok:true,json:async()=>({sheet:structuredClone(savedSheet),campaign,revision})}}"
  ].join(';\n'));
  const apply=async (operation,amount)=>{
    click('gmsoulmax',key);
    assert.match(node('#dialogbody').innerHTML,/Devolver pontos retirados.*Aumentar máximo/);
    const form=node('#gmsoulmaxform');
    form.dataset.key=key;
    form.elements={operation:{value:operation},amount:{value:String(amount)}};
    await run('gmSubmitSoulMax($("#gmsoulmaxform"))');
    return JSON.parse(run('JSON.stringify(adjustments.at(-1))'));
  };
  const reduced=await apply('reduce',30);
  assert.deepEqual(reduced.summary.soul,{value:70,max:70});
  assert.equal(reduced.sheet.soulMaxLoss,30);
  const restored=await apply('restore',40);
  assert.deepEqual(restored.summary.soul,{value:70,max:100});
  assert.equal(restored.sheet.soulMaxLoss,0);
  const increased=await apply('increase',20);
  assert.deepEqual(increased.summary.soul,{value:70,max:120});
  assert.equal(increased.revision,'r3');
  assert.equal(increased.sheet.soulMaxBonus,20);
  assert.match(increased.sheet.resourceJournal[0].label,/aumentada pelo mestre/);
  const zero=await apply('reduce',120);
  assert.deepEqual(zero.summary.soul,{value:0,max:0});
  assert.match(run('gmCard(gmData.sheets[0])'),/data-act="gmsoulmax"/);
  assert.deepEqual((await apply('restore',5)).summary.soul,{value:0,max:5});
});

test('Estamina segue a especialização de cada nível e os marcos de crescimento lendário',()=>{
  const a=app();
  a.run(`
    const actor=fresh();
    const camp={id:'mesa',house:{stamina:true,legendary:true,doublePE:true}};
    characterCampaigns.set(actor.id,camp);
  `);
  for(const [cls,stamina] of Object.entries({Lutador:5,'Especialista em Combate':5,'Especialista em Técnica':3,Controlador:4,Suporte:3})){
    a.run('actor.className='+JSON.stringify(cls));
    assert.equal(a.run('liveResources(actor).stamina'),stamina,cls);
    assert.ok(a.run('liveResources(actor).pe')>0,cls);
  }
  a.run("actor.className='Especialista em Combate';actor.multi=[{cls:'Suporte',level:5}]");
  for(const [level,max] of [[20,90],[21,90],[22,95],[23,95],[30,115]]){
    a.run('actor.level='+level);
    assert.equal(a.run('liveResources(actor).stamina'),max);
  }
  a.run("actor.className='Restringido';actor.origin='Restringido'");
  assert.equal(a.run('liveResources(actor).stamina'),null);
  assert.equal(a.run('liveResources(actor).pe'),25*12);
  a.run('characterCampaigns.delete(actor.id)');
  assert.equal(a.run('liveResources(actor).pe'),25*12);
  a.run('camp.house={stamina:false};characterCampaigns.set(actor.id,camp)');
  assert.equal(a.run('liveResources(actor).pe'),25*12);
  assert.equal(a.run("house(actor,'stamina')"),true);
});

test('barra verde de Estamina salva seu próprio saldo e sobrevive ao desligamento da regra e à troca de núcleo',()=>{
  const a=app();
  a.run(`
    const actor=fresh();actor.origin=mutantOrigin;actor.className='Controlador';actor.level=5;actor.spent=1;
    const camp={id:'mesa',house:{stamina:true}};
    characterCampaigns.set(actor.id,camp);state={sheets:[actor],active:actor.id};render();
  `);
  assert.match(a.node('#main').innerHTML,/class="resource stamina" data-res="stamina"/);
  assert.match(a.node('#main').innerHTML,/class="resource energy" data-res="pe"/);
  a.click('resource','stamina:-1');
  a.run("applyRes(actor,'stamina','temp',3);applyRes(actor,'stamina','sub',1)");
  assert.equal(a.run('actor.spent'),1);
  assert.equal(a.run('actor.staminaSpent'),1);
  assert.equal(a.run('actor.tempStamina'),2);
  a.run("activateCore(actor,'second',{...fresh(),className:'Suporte'})");
  assert.equal(a.run("resCurrent(actor,'stamina')"),19);
  assert.equal(a.run("tempOf(actor,'stamina')"),2);
  assert.equal(a.run('actor.cores.primary.staminaSpent'),undefined);
  const payload=a.run('({sheet:actor,summary:summary(actor),revision:null})');
  assert.equal(validSheet(payload),true);
  assert.equal(validSheet({...payload,sheet:{...payload.sheet,staminaSpent:-1}}),false);
  assert.equal(validSheet({...payload,sheet:{...payload.sheet,tempStamina:'2'}}),false);
  assert.equal(payload.summary.stamina.value,19);
  assert.equal(payload.summary.stamina.max,20);
  assert.equal(payload.summary.stamina.temp,2);
  a.run("camp.house={};reconcile(actor);render()");
  assert.doesNotMatch(a.node('#main').innerHTML,/data-res="stamina"/);
  assert.equal(a.run('summary(actor).stamina'),undefined);
  a.run("camp.house={stamina:true};render()");
  assert.equal(a.run("resCurrent(actor,'stamina')"),19);
  assert.equal(a.run("tempOf(actor,'stamina')"),2);
});

test('Restringido mantém um único saldo de Estamina e usa a barra verde para gastos automáticos',()=>{
  const a=app();
  a.run(`
    const actor=fresh();actor.origin='Restringido';actor.className='Restringido';actor.spent=1;actor.tempPE=1;
    actor.attacks=[{id:'golpe',name:'Golpe',attack:{attr:'FOR',baseDice:'1d6',peCost:2}}];
    characterCampaigns.set(actor.id,{id:'mesa',house:{stamina:false,doublePE:true}});
    state={sheets:[actor],active:actor.id};tab='Ataques';render();
  `);
  assert.match(a.node('#main').innerHTML,/class="resource stamina" data-res="pe"/);
  assert.doesNotMatch(a.node('#main').innerHTML,/Energia amaldiçoada|data-res="stamina"/);
  a.click('strike','a:golpe');
  assert.equal(a.run('actor.spent'),2);
  assert.equal(a.run('actor.tempPE'),0);
  assert.match(a.run('lastRoll.expr'),/Gasto de 2 de estamina/);
  const gm=a.run(`gmCard({key:'escudo/jogador/ficha',name:'Lutadora',cls:'Restringido',level:1,pe:{value:10,max:12}})`);
  assert.match(gm,/class="gm-resource stamina".*>Estamina<.*10 <small>\/ 12/);
});

test('ataques normais, armas e técnicas marciais gastam o custo configurado somente no acerto',()=>{
  const a=app();
  a.run(`
    const actor=fresh();actor.peAdjust=20;actor.tempPE=2;actor.house={martialAll:true};
    const attack={attr:'FOR',baseDice:'1d6',peCost:3};
    actor.attacks=[{id:'golpe',name:'Golpe',attack},{id:'antigo',name:'Legado',attack:{attr:'FOR',damage:'1d6'}}];
    actor.gear=[{id:'arma',type:'arma',name:'Arma',damage:'1d8',peCost:4,slots:1,qty:1}];
    actor.martialStyles=[{id:'estilo',name:'Estilo',techniques:[{id:'marcial',name:'Técnica',kind:'ataque',level:1,attack:{...attack,peCost:5}}]}];
    state={sheets:[actor],active:actor.id};tab='Ataques';render();
  `);
  assert.match(a.node('#main').innerHTML,/Rolar acerto · 3 PE/);
  a.click('attackedit','golpe');
  assert.match(a.node('#dialogbody').innerHTML,/name="peCost" value="3"/);
  a.click('close');
  assert.equal(validSheet(a.run('({sheet:actor,summary:summary(actor),revision:null})')),true);
  const validCost=a.run('({sheet:actor,summary:summary(actor),revision:null})');
  assert.equal(validSheet({...validCost,sheet:{...validCost.sheet,heals:[{name:'Cura',formula:'1d6',peCost:1.5}]}}),false);

  a.click('damage','a:golpe');
  a.click('attackcrit','a:golpe');
  assert.equal(a.run('actor.spent'),0);
  assert.equal(a.run('actor.tempPE'),2);
  a.click('strike','a:golpe');
  assert.equal(a.run('actor.spent'),1);
  assert.equal(a.run('actor.tempPE'),0);
  assert.match(a.run('lastRoll.expr'),/Gasto de 3 PE/);
  a.click('strike','a:antigo');
  assert.equal(a.run('actor.spent'),1);

  a.click('wstrike','arma');
  a.click('wdamage','arma');
  a.click('wcrit','arma');
  assert.equal(a.run('actor.spent'),5);
  a.click('mstrike','marcial');
  a.click('mdamage','marcial');
  a.click('mcrit','marcial');
  assert.equal(a.run('actor.spent'),10);

  a.run('actor.spent=liveResources(actor).pe;const before=actor.history.length');
  a.click('strike','a:golpe');
  assert.equal(a.run('actor.history.length'),a.run('before'));
  assert.match(a.node('#toast').textContent,/Saldo insuficiente/);
});

test('Combate exibe Atenção baseada em Percepção e o deslocamento com sobrecarga',()=>{
  const a=app();
  a.run(`
    const actor=fresh();actor.attrs.SAB=16;actor.trained['Percepção']=1;
    actor.gear=[{name:'Carga',slots:9,qty:1}];
    actor.ext={attention:2};state={sheets:[actor],active:actor.id};render();
  `);
  assert.equal(a.run("liveResources(actor).attention"),a.run("10+skillTotal(actor,'Percepção')+2"));
  assert.match(a.node('#main').innerHTML,new RegExp('Atenção</span><b>'+a.run('liveResources(actor).attention')+'</b>'));
  assert.match(a.node('#main').innerHTML,/data-v="movement"[^>]*>4,5 m/);
  a.run("inlineKey='movement';render()");
  assert.match(a.node('#main').innerHTML,/data-inline="movement" type="text" inputmode="decimal"/);
  const edit=value=>a.run(`commitInline({dataset:{inline:'movement'},value:${JSON.stringify(value)}},false)`);
  edit('1,5');
  assert.equal(a.run('liveResources(actor).movement'),1.5);
  a.run("extSet(actor,'movement',-9)");
  assert.equal(a.run('liveResources(actor).movement'),0);
  edit('12');
  assert.equal(a.run('liveResources(actor).movement'),12);
  assert.equal(a.run("extGet(actor,'movement')"),7.5);
});

test('ficha de sessão mostra identidade e rolagens, com treinos e ajustes em seus modos de edição',()=>{
  const a=app();
  a.run(`
    const actor=fresh();actor.name='Sirius';actor.level=30;actor.legendary=true;
    actor.className='Especialista em Combate';actor.multi=[{cls:'Especialista em Técnica',level:10}];
    actor.saves={Fortitude:2,Reflexos:1};actor.ext={initiative:2};
    actor.tempPV=3;state={sheets:[actor],active:actor.id};tab='Perícias';render();
  `);
  const session=a.node('#main').innerHTML;
  assert.equal((session.match(/class="name-value">Sirius</g)||[]).length,1);
  assert.match(session,/Especialista em Combate <b>20/);
  assert.match(session,/aria-label="Treinamentos" aria-valuetext="2 de 2"/);
  assert.match(session,/aria-label="Maestrias" aria-valuetext="1 de 1"/);
  assert.match(session,/3 temporários/);
  assert.match(session,/data-act="initiative"/);
  assert.match(session,/data-act="portraitsettings"/);
  assert.match(session,/data-act="inline" data-v="name"/);
  assert.doesNotMatch(session,/data-act="portrait"|data-act="legendary"|data-act="saverank"|\+0<\/button>/);
  assert.doesNotMatch(session,/data-v="(?:skilladj|saveadj):/);
  a.run("inlineKey='name';render()");
  assert.match(a.node('#main').innerHTML,/data-inline="name"[^>]*value="Sirius"/);
  a.run("commitInline({dataset:{inline:'name'},value:'Sirius do Norte'},false);render()");
  assert.equal(a.run('actor.name'),'Sirius do Norte');
  a.click('trainings');
  assert.match(a.node('#main').innerHTML,/data-act="saverank"/);
  assert.match(a.node('#main').innerHTML,/data-v="skilladj:Acrobacia"/);
  assert.match(a.node('#main').innerHTML,/data-v="saveadj:Fortitude"/);
  a.click('edit');
  assert.doesNotMatch(a.node('#dialogbody').innerHTML,/name="legendary"|name="house:/);
  assert.match(a.node('#dialogbody').innerHTML,/name="level" value="30" required min="1" max="30"/);
  assert.doesNotMatch(a.node('#dialogbody').innerHTML,/name="ext:initiative"|name="saveAdjust:Fortitude"/);
  assert.match(a.node('#dialogbody').innerHTML,/id="portraitfile"/);
});

test('vantagem local nas perícias preserva o treino, os bônus e o modo geral e anula a desvantagem da Alma',()=>{
  const {run,click,node}=app();
  run(`const actor=fresh();actor.level=8;actor.trained.Atletismo=1;actor.skillFavorites=['Atletismo'];
    state={sheets:[actor],active:actor.id};tab='Perícias';render();showRoll=()=>{};
    const faces=[1,17,8,9];rnd=()=>faces.shift();`);
  assert.match(node('#main').innerHTML,/id="skill-advantage"/);
  node('#skill-advantage').checked=true;
  click('skill','Medicina');
  assert.equal(run('actor.history.length'),0);
  click('skill','Atletismo');
  assert.equal(run('lastRoll.face'),17);
  assert.equal(run('lastRoll.total'),run("17+skillTotal(actor,'Atletismo')"));
  assert.equal(run('advMode'),'normal');
  assert.doesNotMatch(node('#main').innerHTML,/id="skill-advantage" checked/);
  assert.equal(run("testRollResult(actor,'Iniciativa',0).face"),8);
  run('actor.soulDamage=liveResources(actor).soul-1');
  node('#skill-advantage').checked=true;
  click('skill','Atletismo');
  assert.match(run('lastRoll.expr'),/1d20 \[9\].*se anulam.*−8 alma/);
  assert.equal(run('faces.length'),0);
});

test('perícias usam a associação atual, colação pt-BR e bloqueiam rolagem sem treino',()=>{
  const a=app();
  a.run(`const actor=fresh();actor.oficios=['Cerâmica','Relojoaria'];
    state={sheets:[actor],active:actor.id};
    Rules.skills.push({name:'Análise do solo',attr:'CON'});`);
  const html=a.run('skillRows(actor)');
  assert.deepEqual([...html.matchAll(/data-skill-section="([A-Z]+)"/g)].map(x=>x[1]),['FOR','DES','CON','INT','SAB','PRE']);
  assert.match(html,/data-skill-section="CON"[\s\S]*Análise do solo/);
  assert.match(html,/data-skill-section="INT"[\s\S]*Ofício \(Cerâmica\)[\s\S]*Ofício \(Relojoaria\)/);
  a.run("search='con'");
  assert.deepEqual([...a.run('skillRows(actor)').matchAll(/data-skill-section="([A-Z]+)"/g)].map(x=>x[1]),['CON']);
  a.click('skill','Medicina');
  assert.equal(a.run('actor.history.length'),0);
});

test('distribuição preserva graus concedidos, aplica os limites e cobra treino por maestria extra',()=>{
  const {run,click}=app();
  run(`const actor=fresh();actor.origin='Herdado';actor.clan='Kamo';actor.originSkills=['Atletismo'];
    state={sheets:[actor],active:actor.id};tab='Perícias';`);
  click('trainings');
  click('rank','Atletismo',{rank:'0'});
  assert.equal(run("skillRank(actor,'Atletismo')"),1);
  click('rank','Acrobacia',{rank:'2'});
  assert.equal(run("skillRank(actor,'Acrobacia')"),2);
  assert.equal(run('skillProgress(actor).used'),2);
  for(const name of ['Intuição','Direção','Furtividade','Medicina'])click('rank',name,{rank:'1'});
  assert.equal(run('skillProgress(actor).left'),0);
  assert.equal(run("skillRank(actor,'Medicina')"),0);
  click('rank','Acrobacia',{rank:'1'});
  click('rank','Medicina',{rank:'1'});
  assert.equal(run("skillRank(actor,'Medicina')"),1);
  assert.equal(run('skillProgress(actor).left'),0);
  click('saverank','Fortitude',{rank:'1'});
  click('saverank','Fortitude',{rank:'2'});
  click('saverank','Reflexos',{rank:'1'});
  assert.equal(run("saveRank(actor,'Fortitude')"),1);
  assert.equal(run("saveRank(actor,'Reflexos')"),0);
});

test('cartão da ficha permite aumentar o nível e distribuir ou reunir os níveis da especialização',()=>{
  const a=app();
  a.run(`
    const actor=fresh();actor.attrs.DES=16;
    state={sheets:[actor],active:actor.id};render();
  `);
  assert.match(a.node('#main').innerHTML,/data-act="inline" data-v="level"[^>]*>Nível 1/);
  assert.match(a.node('#main').innerHTML,/data-act="classedit" data-v="Lutador"/);
  a.run("inlineKey='level';render()");
  assert.match(a.node('#main').innerHTML,/data-inline="level" type="number"[^>]*max="20"/);
  a.run("commitInline({dataset:{inline:'level'},value:'5'},false);render()");
  assert.match(a.node('#main').innerHTML,/data-v="level"[^>]*>Nível 5/);

  a.click('classedit','Lutador');
  assert.equal(a.node('#dialogtitle').textContent,'Especializações');
  const formFor=rows=>({
    id:'classinline',data:{},elements:{className:{value:'Lutador'}},
    querySelectorAll:()=>rows.map(([cls,level])=>({querySelector:selector=>({value:selector==='[name=mcls]'?cls:level})}))
  });
  a.submit(formFor([['Especialista em Combate',2]]));
  assert.equal(a.run("Rules.classLevels(actor)['Lutador']"),3);
  assert.equal(a.run("Rules.classLevels(actor)['Especialista em Combate']"),2);
  assert.equal(a.node('#modal').open,false);
  a.click('classedit','Especialista em Combate');
  assert.match(a.node('#dialogbody').innerHTML,/Manter só a principal/);
  a.submit(formFor([]));
  assert.equal(a.run('actor.multi.length'),0);
  assert.equal(a.run("Rules.classLevels(actor)['Lutador']"),5);
});

test('Buffs mostra os ajustes gerais após Criar buff e Deslocamento aceita valor decimal',()=>{
  const a=app();
  a.run(`
    const actor=fresh();
    state={sheets:[actor],active:actor.id};
    const base=liveResources(actor).movement;
    tab='Buffs';render();
  `);
  const html=a.node('#main').innerHTML;
  assert.match(html,/Criar buff[\s\S]*Bônus e ajustes/);
  for(const key of ['defense','initiative','movement','attention','skills','saves'])
    assert.match(html,new RegExp('data-v="ext:'+key+'"'));
  assert.doesNotMatch(html,/data-v="(?:skilladj|saveadj):/);
  a.run("inlineKey='ext:movement';render()");
  assert.match(a.node('#main').innerHTML,/data-inline="ext:movement" type="text" inputmode="decimal"/);
  a.run("commitInline({dataset:{inline:'ext:movement'},value:'+4,5'},false);render()");
  assert.equal(a.run('actor.ext.movement'),4.5);
  assert.equal(a.run('liveResources(actor).movement'),a.run('base+4.5'));
  assert.match(a.node('#main').innerHTML,/data-v="movement"[^>]*>13,5 m/);
  a.run("commitInline({dataset:{inline:'ext:movement'},value:'0'},false)");
  assert.equal(a.run('actor.ext.movement'),undefined);
  assert.equal(a.run('liveResources(actor).movement'),a.run('base'));
});

test('origem Restringido força a especialização ao trocar origem e impede escolher outra',()=>{
  const a=app();
  a.run("const actor=fresh();actor.multi=[{cls:'Suporte',level:1}];state={sheets:[actor],active:actor.id};");
  a.submit({id:'origininline',data:{origin:'Restringido'}});
  assert.equal(a.run('actor.className'),'Restringido');
  assert.equal(a.run('actor.multi.length'),0);
  a.click('edit');
  const fields=a.node('#dialogbody').innerHTML.match(/name="className">([\s\S]+?)<\/select>/)[1];
  assert.match(fields,/value="Restringido"/);
  assert.doesNotMatch(fields,/value="Lutador"/);
  a.submit({id:'classinline',elements:{className:{value:'Lutador'}},data:{className:'Lutador'}});
  assert.equal(a.run('actor.className'),'Restringido');
});

test('o Restringido registra o estilo marcial e oculta os feitiços guardados da ficha e da busca',()=>{
  const a=app();
  a.run(`
    const actor=fresh();actor.level=8;
    actor.techniques=[{id:'antiga',name:'Técnica guardada',spells:[{id:'mana',name:'Feitiço guardado',level:1}]}];
    state={sheets:[actor],active:actor.id};
    actor.origin='Restringido';actor.className='Restringido';
    const form={id:'editor',dataset:{new:'false'}};
    const data={...actor.attrs,name:actor.name,kind:actor.kind,origin:actor.origin,className:actor.className,level:'8',oficio0:'',oficio1:'',
      technique:'Cópia indevida',martialName:'Estilo da Montanha'};
  `);
  a.click('edit');
  const html=a.node('#dialogbody').innerHTML;
  assert.match(html,/data-technique-for="martial"><label>Nome da técnica marcial/);
  assert.match(html,/data-technique-for="cursed" hidden><label>Técnica principal/);
  assert.match(a.run('pageLinks(actor)'),/href="#marcial\//);
  assert.doesNotMatch(a.run('pageLinks(actor)'),/href="#tecnica\//);
  assert.equal(a.run("sheetEntryIndex(actor).has('spell:mana')"),false);
  assert.equal(a.run('domainAllowed(actor)'),false);
  a.run(`form.querySelectorAll=()=>[];submitCharacterEditor(form,data);location.hash='#tecnica/'+actor.id;render()`);
  assert.match(a.node('#main').innerHTML,/<h1>Artes marciais<\/h1>.*Estilo da Montanha/);
  assert.equal(a.run("actor.techniques[0].name"),'Técnica guardada');
  a.run(`location.hash='#registro/'+actor.id;render()`);
  assert.match(a.node('#main').innerHTML,/<dt>Técnica marcial<\/dt><dd>Estilo da Montanha<\/dd>/);
  a.run(`actor.origin='Inato';actor.className='Lutador';location.hash='#tecnica/'+actor.id;render()`);
  assert.equal(a.run("sheetEntryIndex(actor).has('spell:mana')"),true);
  assert.match(a.node('#main').innerHTML,/<h1>Técnica<\/h1>.*Técnica guardada/);
});

test('núcleos alternam fichas distintas preservando identificação, inventário e recursos do núcleo primário',()=>{
  const a=app();
  a.run(`
    const actor=fresh();actor.name='Mutante';actor.origin=mutantOrigin;actor.level=9;actor.attrs.CON=16;
    actor.notes='Notas primárias';actor.damage=6;actor.spent=3;
    actor.gear=[{id:'mochila',name:'Mochila',slots:2}];
    actor.techniques=[{id:'original',name:'Técnica primária',spells:[]}];
    state={sheets:[actor],active:actor.id};
    const existingId=actor.id,original=summary(actor);render();
  `);
  assert.match(a.node('#main').innerHTML,/data-act="cores"/);
  a.click('cores');
  assert.match(a.node('#dialogbody').innerHTML,/Núcleo primário/);
  a.click('corenew','second');
  assert.match(a.node('#dialogbody').innerHTML,/Configurar|Nome do núcleo/);
  a.submit({id:'coreform',dataset:{core:'second'},data:{coreName:'Guardião',className:'Suporte'}});
  assert.equal(a.run('actor.className'),'Suporte');
  assert.equal(a.run('actor.id===existingId && state.sheets.length===1'),true);
  assert.equal(a.run('actor.gear[0].id'),'mochila');
  assert.equal(a.run('actor.notes'),'');
  assert.equal(a.run('techList(actor).length'),0);
  a.run("actor.attrs.CON=8;actor.notes='Notas do Guardião';actor.damage+=2;actor.gear[0].slots+=1");
  assert.equal(a.run('summary(actor).pv.max'),a.run('original.pv.max'));
  assert.equal(a.run('summary(actor).pv.value'),a.run('original.pv.value-2'));
  assert.equal(a.run('summary(actor).pe.max'),a.run('original.pe.max'));
  assert.equal(validSheet(a.run('({sheet:actor,summary:summary(actor),revision:null})')),true);
  a.click('coreswitch','primary');
  assert.equal(a.run('actor.className'),'Lutador');
  assert.equal(a.run('actor.notes'),'Notas primárias');
  assert.equal(a.run('actor.damage'),8);
  assert.equal(a.run('actor.gear[0].slots'),3);
  assert.equal(a.run('actor.techniques[0].id'),'original');
  a.click('coreswitch','second');
  assert.equal(a.run('actor.notes'),'Notas do Guardião');
  assert.equal(a.run("activateCore(actor,'third',{className:'Lutador'})"),false);
  a.submit({id:'coreform',dataset:{core:'third'},data:{coreName:'Vigia',className:'Controlador'}});
  assert.equal(a.run('actor.className'),'Controlador');
  assert.equal(a.run('Object.keys(actor.cores).length'),2);
  assert.equal(validSheet(a.run('({sheet:actor,summary:summary(actor),revision:null})')),true);
  a.run("actor.origin='Inato';render()");
  assert.doesNotMatch(a.node('#main').innerHTML,/data-act="cores"/);
});

test('buff por fórmula acompanha nível e treino, aceita deslocamento fracionário e preserva temporários',()=>{
  const {run,submit}=app();
  run("const actor=fresh();actor.level=4;state={sheets:[actor],active:actor.id}");
  const rows=[['rd','Nível'],['movement','BT * 1,5'],['movement','-4,5'],['temppv','NIVEL + 1'],['damage','1d6'],['damage','BT']];
  submit({id:'buffform',dataset:{},elements:{name:{value:'Guarda das Sombras'},source:{value:''},note:{value:''},active:{checked:true}},
    querySelectorAll:()=>rows.map(([t,v])=>({querySelector:key=>({value:({'[name=t]':t,'[name=v]':v})[key]||''})}))});
  assert.equal(run('liveResources(actor).rd'),4);
  assert.equal(run('liveResources(actor).movement'),7.5);
  assert.equal(run('actor.tempPV'),5);
  assert.equal(run('actor.buffs[0].effects[0].v'),undefined);
  run('actor.level=5;reconcile(actor)');
  assert.equal(run('liveResources(actor).rd'),5);
  assert.equal(run('liveResources(actor).movement'),9);
  assert.equal(run('actor.tempPV'),5);
  assert.equal(run('buffDamage(actor).map(e=>e.expr).join("|")'),'1d6|3');
  assert.match(run('buffInlineForm(actor,actor.buffs[0])'),/Agora · \+5/);
  assert.equal(validSheet(run('({sheet:actor,summary:summary(actor),revision:null})')),true);
  run('setBuff(actor,actor.buffs[0],false)');
  assert.equal(run('liveResources(actor).rd'),0);
  assert.equal(run('buffDamage(actor).length'),0);
  run('setBuff(actor,actor.buffs[0],true);actor.soulDamage=liveResources(actor).soul-1');
  assert.equal(run('liveResources(actor).rd'),0);
});

test('fórmulas isolam a base fixa, validam a sintaxe e não executam código',()=>{
  const {run}=app();
  run(`const actor=fresh();actor.level=7;actor.attrs.CON=14;state={sheets:[actor],active:actor.id};
    actor.buffs=[{name:'Base',active:true,effects:[{t:'attr',k:'CON',v:2},{t:'pvmax',v:8}]}];
    const before=liveResources(actor).pv;
    const calc=formula=>formulaValue({t:'rd',formula},formulaContext(actor));
    const dynamic={id:'din',active:true,name:'Teste',effects:[{t:'pvmax',formula:'PV_MAX / 10'},{t:'attr',k:'CON',formula:'MOD_CON'}]};
    actor.buffs.push(dynamic)`);
  assert.equal(run('calc("PV_MAX")'),run('before'));
  assert.equal(run('calc("MOD_CON + BT")'),6);
  assert.equal(run('calc("NIVEL / 2")'),3);
  assert.equal(run('calc("TETO(NIVEL / 2)")'),4);
  assert.equal(run('calc("MIN(MAX(2; NIVEL) * BT; DESLOCAMENTO_BASE)")'),9);
  assert.equal(run('calc("ABS(-2) + ARRED(1,6) + PISO(1.8)")'),5);
  assert.equal(run('actor.buffs.reverse();calc("PV_MAX")'),run('before'));
  assert.throws(()=>run('calc("NIVEL / (BT-3)")'),/zero/);
  assert.throws(()=>run('calc("NIVEL * 9999")'),/limite/);
  const payload=run('({sheet:actor,summary:summary(actor),revision:null})');
  for(const formula of ['globalThis.x=1','<script>','BT +','BT ** 2','constructor','NIVEL'.repeat(20)]){
    assert.throws(()=>run('calc('+JSON.stringify(formula)+')'));
    payload.sheet.buffs[0].effects[0].formula=formula;
    assert.equal(validSheet(payload),false);
  }
  assert.equal(run('globalThis.x'),undefined);
});

test('fórmulas em consumível, aptidão, equipamento e habilidade ativada usam a mesma base',()=>{
  const {run}=app();
  run(`const actor=fresh();actor.level=4;state={sheets:[actor],active:actor.id};
    actor[campaignOverride]={mechanics:{enabled:{effects:true},types:[]}};
    const effect={id:'guarda',name:'Guarda',trigger:'activate',op:'modifier',stat:'rd',formula:'NIVEL',confirm:false,cost:0,description:''};
    const x={id:'poder',name:'Poder',category:'Personalizada',custom:true,level:1,mechanicalEffects:[effect]};
    actor.custom=[x];actor.abilities=[x.id];
    const mods=readAptitudeModifiers([{t:'movement',op:'add',v:'BT / 2'}]);
    const effects=aptitudeBenefits({mode:'add',levels:[{modifiers:mods},{modifiers:[{t:'movement',v:1.5,op:'add'}]}]},2).effects;
    const item={id:'pocao',name:'Poção',type:'consumivel',qty:1,consumable:{effects}};
    actor.gear=[item,{id:'luva',name:'Luva',type:'acessorio',equipped:true,gearMods:[{t:'rd',formula:'BT',when:'equipped'}]}];
    useConsumable(actor,item);activateMechanical(actor,x,effect)`);
  assert.equal(run('liveResources(actor).rd'),6);
  assert.equal(run('liveResources(actor).movement'),11.5);
  run('actor.level=5');
  assert.equal(run('liveResources(actor).rd'),8);
  assert.equal(run('liveResources(actor).movement'),12);
  assert.equal(validSheet(run('({sheet:actor,summary:summary(actor),revision:null})')),true);
  run('actor.gear[1].gearMods[0].formula="bad()"');
  assert.equal(validSheet(run('({sheet:actor,summary:summary(actor),revision:null})')),false);
});

test('segundo uniforme é opcional, preserva a primeira peça e respeita benefícios, vínculo e limite',()=>{
  const {run,click,submit}=app();
  run(`const actor=fresh();state={sheets:[actor],active:actor.id};
    const one={id:'um',name:'Primeira',type:'armadura',mod:'leve',equipped:true};
    const two={...one,id:'dois',name:'Segunda',mod:'medio',equipped:false,protection:'rd',enchant:['Blindado','Propulsor'],gearMods:[{t:'movement',formula:'BT',when:'equipped'}]};
    const third={...one,id:'tres',equipped:false};actor.gear=[two,one,third];
    const base=liveResources(actor).defense;
    const spec={source:'gear:dois',when:'source'};actor.abilities=['liberar']`);
  const configure=(enabled,opts={})=>submit({id:'uniformoptions',elements:{enabled:{checked:enabled},piece:{value:opts.piece||''},ability:{value:'liberar'},
    ...Object.fromEntries(['ca','rd','skills','enchant','mods','defenses'].map(key=>[key,{checked:opts[key]??true}]))}});
  configure(true);
  click('gearequip','dois');
  assert.equal(run('wornGear(actor).uniform.id'),'um');
  assert.equal(run('liveResources(actor).defense'),run('base'));
  assert.equal(run('liveResources(actor).armorRd'),6);
  assert.equal(run('liveResources(actor).movement'),14);
  assert.equal(run('defenseSourceState(actor,spec)'),true);
  assert.equal(run('gearSkillParts(actor,{attr:"DES"}).reduce((s,p)=>s+p[0],0)'),-2);
  assert.equal(validSheet(run('({sheet:actor,summary:summary(actor),revision:null})')),true);
  click('gearequip','tres');
  assert.equal(run('third.equipped'),false);
  configure(true,{piece:'dois',enchant:false,mods:false,defenses:false});
  assert.equal(run('liveResources(actor).movement'),9);
  assert.equal(run('liveResources(actor).armorRd'),4);
  assert.equal(run('defenseSourceState(actor,spec)'),false);
  run('actor.abilities=[]');
  assert.equal(run('liveResources(actor).armorRd'),0);
  run('actor.abilities=["liberar"]');
  configure(true,{piece:'um',ca:false});
  assert.equal(run('liveResources(actor).defense'),run('base-2'));
  configure(false);
  assert.equal(run('one.equipped'),false);
  assert.equal(run('two.equipped'),true);
  assert.equal(run('actor.gear.length'),3);
  click('gearequip','um');
  assert.equal(run('two.equipped'),false);
  configure(true);
  click('gearequip','dois');click('gearequip','um');
  assert.equal(run('wornGear(actor).uniform.id'),'dois');
  assert.equal(run('actor.secondUniform.id'),'');
});

test('fórmulas de valor zero e divisão indisponível voltam a funcionar sem regravar o buff',()=>{
  const {run}=app();
  run(`const actor=fresh();actor.level=4;state={sheets:[actor],active:actor.id};
    const effects=[{t:'rd',...modifierInput('rd','BT - 2',actor)},
      {t:'movement',...modifierInput('movement','3 / (5 - NIVEL)',actor)}];
    actor.buffs=[{id:'din',name:'Dinâmico',active:true,effects}];
    const before=JSON.stringify(actor.buffs);
    actor.gear=[{id:'peso',name:'Carga',slots:9,qty:1,carried:true}]`);
  assert.equal(run('liveResources(actor).movement'),7.5);
  assert.equal(run('liveResources(actor).rd'),0);
  run('actor.level=5');
  assert.equal(run('liveResources(actor).movement'),4.5);
  assert.equal(run('liveResources(actor).rd'),1);
  assert.match(run('effectLabel(actor,effects[1])'),/indisponível/);
  run('actor.level=6');
  assert.equal(run('liveResources(actor).movement'),1.5);
  assert.equal(run('JSON.stringify(actor.buffs)===before'),true);
});
