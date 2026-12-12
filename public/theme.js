/* Modo escuro: escolha guardada neste aparelho. O <head> aplica o tema antes de desenhar a página. */
const THEME_KEY='grimorio-tema';
function applyTheme(dark,animate){
  const root=document.documentElement;
  if(animate){root.classList.add('themeswap');setTimeout(()=>root.classList.remove('themeswap'),260)}
  if(dark)root.dataset.theme='dark';else delete root.dataset.theme;
  const b=document.querySelector('.themetoggle');
  if(b){const label=dark?'Modo claro':'Modo escuro';b.setAttribute('aria-pressed',String(dark));b.innerHTML=icon(dark?'sun':'moon');b.title=label;b.setAttribute('aria-label',label)}
  document.querySelector('meta[name=theme-color]')?.setAttribute('content',dark?'#0d0f15':'#1b1e2a');
  document.dispatchEvent?.(new Event('grimorio-theme-change'));
}
let initialDark=document.documentElement.dataset.theme==='dark';
if(document.body?.dataset?.page==='master'){
  try{if(!localStorage.getItem(THEME_KEY))initialDark=true}catch{initialDark=true}
}
applyTheme(initialDark,false);
document.addEventListener('click',e=>{
  if(!e.target.closest('[data-act="theme"]'))return;
  const dark=document.documentElement.dataset.theme!=='dark';
  try{localStorage.setItem(THEME_KEY,dark?'escuro':'claro')}catch{}
  applyTheme(dark,true);globalThis.notify?.(dark?'Modo escuro ligado':'Modo claro ligado');
});
window.addEventListener('storage',event=>{if(event.key===THEME_KEY)applyTheme(event.newValue==='escuro',false)});
