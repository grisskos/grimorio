const mutantOrigin='Corpo Amaldiçoado Mutante';
const coreSlots={primary:'Núcleo primário',second:'Segundo núcleo',third:'Terceiro núcleo'};
const sharedCoreFields=new Set([
  'id','name','kind','origin','level','legendary','house','gear','secondUniform','history','buffs','relationships','npcRelationSession','registry','statePortraits','demo',
  'damage','spent','tempPV','tempPE','staminaSpent','tempStamina','restDiceUsed','resourceJournal','deathSaves','soulDamage','soulWound','soulMaxLoss','soulMaxBonus','pvAdjust','peAdjust','soulAdjust','coreId','cores'
]);

const isMutant=a=>a?.origin===mutantOrigin;
const activeCoreId=a=>Object.hasOwn(coreSlots,a.coreId)?a.coreId:'primary';
const coreLabel=(id,sheet)=>sheet.coreName||coreSlots[id];
const coreOptions=a=>Rules.classes.filter(cls=>!Object.values(a?.cores||{}).some(core=>core.className===cls));
const coreFields=a=>Object.fromEntries(Object.entries(a).filter(([key])=>
  !sharedCoreFields.has(key)&&!['__proto__','constructor','prototype'].includes(key)));

function primaryCoreSheet(a){
  if(!isMutant(a)||activeCoreId(a)==='primary'||!a.cores?.primary)return a;
  const shared=Object.fromEntries(Object.entries(a).filter(([key])=>sharedCoreFields.has(key)));
  if(Object.hasOwn(a,campaignOverride))shared[campaignOverride]=a[campaignOverride];
  return {...shared,...coreFields(a.cores.primary)};
}

function resourceClass(a){const primary=primaryCoreSheet(a);return Rules.isRestricted(primary)?'Restringido':primary?.className}

function activateCore(a,id,newCore){
  if(!isMutant(a)||!Object.hasOwn(coreSlots,id)||id===activeCoreId(a))return false;
  const bank={...a.cores},target=newCore||bank[id];
  if(!target)return false;
  if(newCore&&(bank[id]||id==='primary'||!coreOptions(a).includes(target.className)||a.className===target.className))return false;
  const previous=coreFields(a);
  bank[activeCoreId(a)]=previous;
  delete bank[id];
  for(const key of Object.keys(previous))delete a[key];
  Object.assign(a,coreFields(target),{coreId:id,cores:bank});
  return true;
}

function corePicker(a){
  const selected=activeCoreId(a);
  const entries=Object.entries(coreSlots).map(([id,label])=>{
    const core=id===selected?a:a.cores?.[id];
    const text=core?'<span class="sheetinfo"><b>'+esc(coreLabel(id,core))+'</b><small>'+esc(core.className)+
      (id===selected?' · Ativo':'')+'</small></span>':'<span class="sheetinfo"><b>'+esc(label)+'</b><small>Configurar núcleo</small></span>';
    return button(core?'coreswitch':'corenew',icon('layers')+text,'sheetpick',id,core?'Ativar '+coreLabel(id,core):'Configurar '+label);
  }).join('');
  openModal('Núcleos de '+a.name,entries);
}

function coreForm(a,id){
  const classes=coreOptions(a).filter(cls=>cls!==a.className);
  if(!Object.hasOwn(coreSlots,id)||id==='primary'||id===activeCoreId(a)||a.cores?.[id]||!classes.length)return;
  openModal('Configurar núcleo','<form class="form" id="coreform" data-core="'+esc(id)+'">'+
    field('Nome do núcleo','coreName',coreSlots[id],'text','maxlength="60"')+
    select('Especialização','className',classes,classes[0])+
    '<button class="add">Criar e ativar núcleo</button></form>');
}

function showActiveCore(a){
  lastRoll=null;keepOpen=null;inlineKey=null;resEditing=null;buffEditing=null;
  pendingKokusen=null;tab='Habilidades';
  reconcile(a);save();dialog.close();render();
  notify(coreLabel(activeCoreId(a),a)+' ativo');
}

document.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]');if(!b)return;
  const {act,v}=b.dataset;
  if(!['cores','coreswitch','corenew'].includes(act))return;
  const a=c();if(!isMutant(a))return;
  if(act==='cores')corePicker(a);
  if(act==='corenew')coreForm(a,v);
  if(act==='coreswitch'&&activateCore(a,v))showActiveCore(a);
});

document.addEventListener('submit',e=>{
  const f=e.target;if(f.id!=='coreform')return;e.preventDefault();
  const a=c();if(!isMutant(a))return;
  const data=Object.fromEntries(new FormData(f)),core=fresh();
  core.className=data.className;
  core.coreName=String(data.coreName||'').trim().slice(0,60);
  core.attrs={...a.attrs};
  if(!activateCore(a,f.dataset.core,core)){notify('Escolha uma especialização diferente para o núcleo.');return}
  showActiveCore(a);
});
