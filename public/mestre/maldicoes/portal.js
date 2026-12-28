const $=s=>document.querySelector(s),masterPage=true;
let account='',authenticated=false;
async function startAccount(){
  const r=await apiFetch('/api/session');
  if(r.status===401)return loginForm();
  if(!r.ok)throw Error();
  const session=await r.json();
  if(session.gm!==true){location.replace('/');return}
  account=session.account;
  authenticated=true;
  document.body.classList.remove('loading-account');
  $('#accountbar').innerHTML='<span>Conta do mestre</span><button id="logout">Sair da conta</button>';
  $('#logout').onclick=async()=>{if(!(await authClient.auth.signOut({scope:'local'})).error)location.replace('/')};
  $('#livro').hidden=false;
  try{await (await import('./livro.mjs')).abrir()}
  catch{ $('#livro').textContent='Não foi possível abrir a biblioteca. Recarregue a página para tentar novamente.' }
}
initAuth();
