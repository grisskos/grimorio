const $=selector=>document.querySelector(selector);
const masterPage=true;
let account='',authenticated=false,arenaFrame=null,savedArena=null;
const arenaKey=()=> 'grimorio-arena-v1:'+account;
const darkTheme=()=>document.documentElement.dataset.theme==='dark';
try{if(!localStorage.getItem('grimorio-tema'))applyTheme(true,false)}catch{}

function openArenaError(){
  const status=$('#arena-status');
  status.hidden=false;
  status.innerHTML='Não foi possível abrir a Arena. <button class="linkbtn" type="button">Tentar novamente</button>';
  status.querySelector('button').onclick=loadArena;
}

function legacyPortraitQuery(raw){
  const query=new URLSearchParams();
  try{
    const fighters=JSON.parse(raw)?.fighters;
    const portraits=new Set([fighters?.A?.img,fighters?.B?.img]);
    for(const img of portraits){
      if(typeof img!=='string')continue;
      const match=/^(nitro|persefone|lucius)(?:\.webp)?$/.exec(img);
      if(match)query.append('legacyPortrait',match[1]);
    }
  }catch{}
  return query.size?'?'+query:'';
}

async function loadArena(){
  const status=$('#arena-status'),owner=account;
  status.textContent='Carregando Arena…';
  status.hidden=false;
  try{savedArena=localStorage.getItem(arenaKey())}catch{savedArena=null}
  try{
    const response=await apiFetch('/api/master/arena'+legacyPortraitQuery(savedArena),{cache:'no-store'});
    if(response.status===403||response.status===401){location.replace('/');return}
    if(!response.ok)throw Error();
    const html=await response.text();
    if(!authenticated||owner!==account)return;
    arenaFrame=document.createElement('iframe');
    arenaFrame.className='arena-frame';
    arenaFrame.title='Simulador de confrontos';
    arenaFrame.setAttribute('sandbox','allow-scripts allow-downloads allow-modals');
    arenaFrame.srcdoc=html;
    status.after(arenaFrame);
  }catch{openArenaError()}
}

async function startAccount(){
  const response=await apiFetch('/api/session',{cache:'no-store'});
  if(response.status===401){loginForm();return}
  if(!response.ok)throw Error();
  const session=await response.json();
  if(session.gm!==true){location.replace('/');return}
  account=session.account;
  authenticated=true;
  document.body.classList.remove('loading-account');
  $('#accountbar').innerHTML='<span>Conta do mestre</span><button type="button" id="logout">Sair da conta</button>';
  $('#logout').onclick=async()=>{
    const {error}=await authClient.auth.signOut({scope:'local'});
    if(error){$('#accountbar span').textContent='Não foi possível sair. Tente novamente.';return}
    location.assign('/');
  };
  await loadArena();
}

window.addEventListener('message',event=>{
  if(!authenticated||!arenaFrame||event.origin!=='null'||event.source!==arenaFrame.contentWindow)return;
  const data=event.data;
  if(data?.type==='grimorio-arena:ready'){
    arenaFrame.contentWindow.postMessage({type:'grimorio-arena:load',state:savedArena,dark:darkTheme()},'*');
  }
  if(data?.type==='grimorio-arena:save'&&typeof data.state==='string'&&data.state.length<=1000000){
    try{localStorage.setItem(arenaKey(),data.state)}catch{
      $('#accountbar span').textContent='O navegador não conseguiu salvar a Arena.';
    }
  }
  if(data?.type==='grimorio-arena:resize'&&Number.isInteger(data.height)&&data.height>0&&data.height<=20000){
    arenaFrame.style.height=(data.height+2)+'px';
    $('#arena-status').hidden=true;
  }
  if(data?.type==='grimorio-arena:report'&&Number.isInteger(data.offset)&&data.offset>=0&&data.offset<=20000){
    const top=window.scrollY+arenaFrame.getBoundingClientRect().top+data.offset-12;
    window.scrollTo({top,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  }
});
document.addEventListener('grimorio-theme-change',()=>{
  arenaFrame?.contentWindow?.postMessage({type:'grimorio-arena:theme',dark:darkTheme()},'*');
});
initAuth();
