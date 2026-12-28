let authClient;
const pendingReads=new Map();
async function initAuth({rollsOnly=false}={}){
  try{
    const response=await fetch('/api/config');
    if(!response.ok)throw Error();
    const config=await response.json();
    authClient=window.supabase.createClient(config.url,config.key);
    const flags={combat:config.combatRealtime===true,sheets:!rollsOnly&&config.sheetRealtime===true};
    globalThis.combatLive?.enable(flags.combat||flags.sheets?authClient:null,flags);
    authClient.auth.onAuthStateChange((event,session)=>{
      if(authenticated&&(!session||session.user.id!==account)){
        globalThis.combatLive?.enable(null);pendingReads.clear();location.replace('/');
      }
    });
    await startAccount();
  }catch{$('#accountbar').textContent='Confira a configuração do Supabase e recarregue a página.'}
}
async function apiFetch(path,options={}){
  const method=(options.method||'GET').toUpperCase();
  if(method!=='GET'){
    pendingReads.clear();
    try{return await authenticatedFetch(path,options)}finally{pendingReads.clear()}
  }
  if(Object.keys(options).some(key=>!['method','headers','cache'].includes(key)))return authenticatedFetch(path,options);
  const key=JSON.stringify([account,String(path),options.cache,[...new Headers(options.headers)]]);
  let pending=pendingReads.get(key);
  if(!pending){
    pending=authenticatedFetch(path,options).finally(()=>{if(pendingReads.get(key)===pending)pendingReads.delete(key)});
    pendingReads.set(key,pending);
  }
  return (await pending).clone();
}
async function authenticatedFetch(path,options){
  const {data,error}=await authClient.auth.getSession();
  if(error||!data.session)return new Response(null,{status:401});
  const headers=new Headers(options.headers);
  headers.set('Authorization','Bearer '+data.session.access_token);
  return fetch(path,{...options,headers});
}
function loginForm(){
  const title=document.body.dataset.page==='arena'?'Arena':masterPage?'Escudo do mestre':'Minhas fichas';
  $('#accountbar').innerHTML='<section class="panel pad signinpanel"><h1>'+title+'</h1><p>Entre com a conta da sua mesa.</p><form id="playerlogin" class="form"><label>E-mail<input type="email" name="email" autocomplete="username" required></label><label>Senha<input type="password" name="password" autocomplete="current-password" required></label><button type="submit" class="btn">Entrar</button><small role="status"></small></form></section>';
  const form=$('#playerlogin');
  form.onsubmit=async event=>{
    event.preventDefault();
    const btn=form.querySelector('button'),msg=form.querySelector('small');
    btn.disabled=true;msg.textContent='Entrando…';
    try{
      const {error}=await authClient.auth.signInWithPassword({email:form.elements.email.value.trim(),password:form.elements.password.value});
      if(error){msg.textContent='Confira o e-mail e a senha cadastrados para a mesa.';return}
      await startAccount();
    }catch{msg.textContent='Falha de conexão. Tente novamente.'}finally{btn.disabled=false}
  };
}
