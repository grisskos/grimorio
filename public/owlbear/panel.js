import { OBR, auth, linkKey, listSheets, isLegacyBar, isPart, legacyRef } from './core.js';

const el = id => document.getElementById(id);
let sheets = new Map();
let working = false;

async function selected() {
  if (!await OBR.scene.isReady()) return;
  const ids = await OBR.player.getSelection();
  if (ids?.length !== 1) return;
  const [token] = await OBR.scene.items.getItems(ids);
  if (token?.type === 'IMAGE' && token.layer === 'CHARACTER') return token;
}

async function selection() {
  const token = await selected();
  const ref=token?.metadata[linkKey];
  const ambiguous=legacyRef(ref)&&[...sheets.keys()].filter(key=>key.split('/')[2]===ref).length>1;
  el('selection').textContent = token ? 'Token selecionado · '+token.name+(ambiguous?' · escolha a ficha para refazer o vínculo.':'') : 'Selecione um único token na camada Personagem.';
  el('bind').disabled = !token || !el('sheets').value;
  el('remove').disabled = !token;
}

async function load() {
  el('controls').hidden = true;
  const service = await auth();
  const {data: {session}} = await service.getSession();
  el('logout').hidden = !session;
  el('login').hidden = !!session;
  if (!session) { el('status').textContent = ''; return; }
  sheets = await listSheets(session,el('instances')?.checked===true);
  const choices = [...sheets.values()].filter(Boolean).sort((a,b) => a.name.localeCompare(b.name, 'pt-BR'));
  const previous = el('sheets').value;
  const names=new Map();
  for(const sheet of choices)names.set(sheet.name,(names.get(sheet.name)||0)+1);
  el('sheets').replaceChildren(...choices.map(sheet=>{
    const owner=names.get(sheet.name)>1?' · '+sheet.key.split('/')[1].slice(0,8):'';
    return new Option(sheet.name+owner+' · '+sheet.pv.value+'/'+sheet.pv.max,sheet.key);
  }));
  if (sheets.get(previous)) el('sheets').value = previous;
  el('controls').hidden = false;
  await selection();
  el('status').textContent = choices.length ? '' : 'Nenhuma ficha disponível. Salve uma ficha na conta do Grimório.';
}

async function change(remove) {
  const token = await selected();
  if (!token || await OBR.player.getRole() !== 'GM') throw Error('Selecione um token como mestre.');
  const sheet=sheets.get(el('sheets').value);
  if(!remove&&!sheet)throw Error('Escolha uma ficha disponível.');
  const attachments=await OBR.scene.items.getItems(item=>item.attachedTo===token.id&&(isPart(item)||isLegacyBar(item)));
  const legacy=attachments.filter(isLegacyBar);
  if(legacy.length)await OBR.scene.items.deleteItems(legacy.map(item=>item.id));
  await OBR.scene.items.updateItems([token.id],items=>{
    for(const item of items){
      if(remove)delete item.metadata[linkKey];
      else item.metadata[linkKey]=sheet.key;
    }
  });
  const parts=attachments.filter(isPart);
  if(remove&&parts.length)await OBR.scene.items.deleteItems(parts.map(item=>item.id));
  el('status').textContent=remove?'Vínculo removido.':token.name+' vinculado a '+sheet.name+'.';
}

async function run(task) {
  if (working) return;
  working = true;
  try { await task(); }
  catch (error) { el('status').textContent = error.message || 'Falha de conexão. Reabra o painel.'; }
  finally { working = false; }
}
const readyTimer=setTimeout(()=>{
  el('status').textContent='A sala ainda não respondeu. Recarregue a página da sala e abra Vida no mapa.';
},12000);
OBR.onReady(() => run(async () => {
  clearTimeout(readyTimer);
  el('status').textContent='Verificando acesso do mestre…';
  if (await OBR.player.getRole() !== 'GM') {
    el('status').textContent = 'O mestre vincula as fichas. Você pode acompanhar os PV no mapa.';
    return;
  }
  el('login').onsubmit = event => {
    event.preventDefault();
    run(async () => {
      const form = event.target;
      const {error} = await (await auth()).signInWithPassword({email: form.email.value.trim(), password: form.password.value});
      form.password.value = '';
      if (error) throw Error('Confira seu e-mail e senha do Grimório.');
      await load();
    });
  };
  el('logout').onclick = () => run(async () => { await (await auth()).signOut({scope:'local'}); await load(); });
  el('bind').onclick = () => run(() => change(false));
  el('remove').onclick = () => run(() => change(true));
  el('refresh').onclick = () => run(load);
  if(el('instances'))el('instances').onchange=()=>run(load);
  const showSelection = () => selection().catch(() => { el('selection').textContent = 'Abra uma cena para escolher o token.'; });
  OBR.player.onChange(showSelection);
  OBR.scene.onReadyChange(showSelection);
  await load();
}));
