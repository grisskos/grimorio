const $=s=>document.querySelector(s),masterPage=true;
const gmView=true,gmEncounter=null;
let account='',authenticated=false,permitted=false;
// Adaptadores mínimos dos componentes clássicos da ficha.
function button(action,label,style='',value='',title=''){
  return '<button type="button" class="'+style+'" data-act="'+action+'" title="'+esc(title)+'">'+label+'</button>';
}
function damageBadge(mark){return '<span class="damage-label">'+esc(mark.name)+'</span>'}
$('#rollcard').onclick=event=>{
  if(event.target.closest('[data-act="dismissroll"]'))$('#rollcard').hidden=true;
};
async function startAccount(){
  const r=await apiFetch('/api/session');
  if(r.status===401)return loginForm();
  if(!r.ok)throw Error();
  const session=await r.json();
  if(session.gm!==true){location.replace('/');return}
  account=session.account;
  authenticated=permitted=true;
  document.body.classList.remove('loading-account');
  $('#accountbar').innerHTML='<span>Conta do mestre</span><button id="logout">Sair da conta</button>';
  $('#logout').onclick=async()=>{if(!(await authClient.auth.signOut({scope:'local'})).error)location.replace('/')};
  $('#livro').hidden=false;
  try{
    const ui=await import('./ui.mjs');
    Object.assign(globalThis,{esc:ui.esc,notify:ui.notify});
    await (await import('./livro.mjs')).abrir();
  }
  catch{ $('#livro').textContent='Não foi possível abrir a biblioteca. Recarregue a página para tentar novamente.' }
}
initAuth({rollsOnly:true});
