/* A ficha e o Escudo usam o mesmo histórico e o mesmo canal privado da conta. */
globalThis.tableRollFeed=(()=>{
  let view=null,timer=null,suspended=false;
  const slot=(embedded=false)=>'<section class="'+(embedded?'table-rolls is-embedded':'panel pad table-rolls')+'" id="table-rolls" hidden></section>';
  const visible=()=>!suspended&&!document.hidden&&globalThis.navigator?.onLine!==false;
  const active=()=>!!(view?.open&&visible());
  const context=a=>{
    if(!authenticated)return null;
    const master=gmView&&permitted;
    const table=master?gmData.mesas.tables.find(entry=>entry.id===gmFilter):!gmEdit&&a&&sheetCampaign(a);
    if(!table)return null;
    const params=new URLSearchParams({table:table.id});
    if(!master)params.set('id',a.id);
    return {account,master,table:table.id,name:table.name,url:(master?'/api/master/rolls?':'/api/table-rolls?')+params};
  };
  const same=(a,b)=>a&&b&&a.account===b.account&&a.url===b.url;
  function paint(){
    if(view?.render){view.render(view.rolls,view.error);return}
    const el=$('#table-rolls');
    if(!el)return;
    const rollsPanel=el.closest?.('.rolls-panel');
    if(rollsPanel){
      const shared=Boolean(view?.open);
      el.hidden=!shared;
      rollsPanel.querySelector('#sheet-roll-history').hidden=shared;
      for(const control of rollsPanel.querySelectorAll('[data-act="table-rolls-source"]')){
        const table=control.dataset.v==='table';
        control.disabled=table&&!view;
        control.setAttribute('aria-pressed',String(table===shared));
      }
    }else el.hidden=!view&&!gmView;
    if(!view){
      if(gmView&&!el.querySelector('.gm-roll-empty'))el.innerHTML='<p class="empty gm-roll-empty">Selecione uma mesa para acompanhar suas rolagens.</p>';
      return;
    }
    if(view.host!==el){
      view.host=el;
      el.innerHTML=(view.master||rollsPanel?'':'<button type="button" class="table-rolls-toggle" data-act="table-rolls-toggle" aria-controls="table-rolls-history">'+
        icon('dice')+'Rolagens da mesa</button>')+'<div id="table-rolls-history" hidden><p class="table-rolls-campaign"></p>'+
        '<div class="table-rolls-list roll-history-list" tabindex="0" role="log" aria-label="Histórico de rolagens da mesa" aria-live="off"></div></div>';
    }
    el.querySelector('.table-rolls-toggle')?.setAttribute('aria-expanded',String(view.open));
    el.querySelector('#table-rolls-history').hidden=!view.open;
    if(!view.open)return;
    el.querySelector('.table-rolls-campaign').textContent=view.name;
    const empty=view.error?'<p class="empty">Não foi possível atualizar. '+button('table-rolls-refresh','Tentar novamente','linkbtn')+'</p>':
      '<p class="empty">'+(view.rolls?'Nenhuma rolagem compartilhada.':'Carregando rolagens…')+'</p>';
    paintRollHistory(el.querySelector('.table-rolls-list'),view.rolls||[],'',empty);
  }
  function schedule(delay){
    clearTimeout(timer);timer=null;
    if(!active()||view.loading)return;
    const interval=globalThis.combatLive?.rollsReady?90000:(gmView?gmEncounter:playerEncounter)?.combat?6000:
      view.master&&view.host?.getClientRects?.().length===0?60000:25000;
    timer=setTimeout(read,delay??interval);
  }
  function apply(current,data){
    if(view!==current||!Array.isArray(data?.rolls)||
       (current.rolls?.[0]?.at??0)>(data.rolls[0]?.at??0))return;
    current.rolls=data.rolls;current.revision=data.revision;current.error=false;
    paint();
  }
  async function read(){
    if(!active()||view.loading)return;
    const current=view;
    current.loading=true;current.dirty=false;
    try{
      const response=await apiFetch(current.url,{cache:'no-store'});
      if(!response.ok)throw Error();
      apply(current,await response.json());
    }catch{
      if(view===current&&!current.rolls){current.error=true;paint()}
    }finally{
      current.loading=false;
      if(view===current)schedule(current.dirty?0:undefined);
    }
  }
  function refresh(){
    if(!active())return;
    if(view.loading)view.dirty=true;
    else schedule(0);
  }
  function track(a){
    const next=$('#table-rolls')?context(a):null;
    select(next);
  }
  function select(next){
    if(!view&&!next){paint();return}
    if(!same(view,next)){
      view=next?{...next,open:next.master}:null;
      schedule(next?.master?0:undefined);
      globalThis.combatLive?.sync();
    }else {view.name=next.name;view.render=next.render}
    paint();
  }
  async function send(target,result){
    const rollId=result.combatInitiative?'initiative-'+result.combatInitiative:result.rollId||crypto.randomUUID();
    const body=JSON.stringify({...result,rollId});
    for(let attempt=0;attempt<2;attempt++){
      if(target.account!==account)return false;
      try{
        const response=await apiFetch(target.url,{method:'POST',headers:{
          'Content-Type':'application/json','X-Grimorio-Account':target.account
        },body});
        if(response.ok){const data=await response.json();if(same(view,target))apply(view,data);return true}
        if(response.status<500&&response.status!==409)break;
      }catch{}
      if(globalThis.navigator?.onLine===false)break;
    }
    if(target.account===account)notify('A rolagem ficou no histórico local. O envio à mesa falhou.');
    return false;
  }
  document.addEventListener('click',e=>{
    const control=e.target.closest('[data-act]'),act=control?.dataset.act;
    if(act==='table-rolls-refresh'){refresh();return}
    if(!view||!['table-rolls-toggle','table-rolls-source'].includes(act))return;
    const open=act==='table-rolls-toggle'?!view.open:control.dataset.v==='table';
    if(view.open===open)return;
    view.open=open;paint();globalThis.combatLive?.sync();
    if(view.open)refresh();else schedule();
  });
  function resume(){if(active())refresh();else schedule()}
  window.addEventListener('pagehide',()=>{suspended=true;schedule()});
  window.addEventListener('pageshow',()=>{suspended=false;resume()});
  window.addEventListener('online',resume);
  window.addEventListener('offline',resume);
  document.addEventListener('visibilitychange',resume);
  globalThis.combatLive?.onRolls?.({
    active,ready:refresh,
    changes(changes){
      if(!active())return;
      if(changes.some(change=>change?.kind==='reconcile'||
         change?.kind==='table-rolls'&&change.table===view.table&&change.revision!==view.revision))refresh();
    }
  });
  return {slot,track,
    watchMaster(table,render){
      const next=authenticated&&gmView&&permitted&&table&&render?
        {account,master:true,table:table.id,name:table.name,url:'/api/master/rolls?'+new URLSearchParams({table:table.id}),render}:null;
      select(next);
      if(!next&&render)render([],false);
    },
    shareMaster(tableId,result){
      return authenticated&&gmView&&permitted&&view?.render&&view.table===tableId?
        send(view,result):Promise.resolve(false);
    },
    latestDamage(table){return view?.table===table?view.rolls?.find(roll=>roll.damage&&roll.total>0&&roll.total<=99999):null},
    player(a,result){if(!gmView&&!gmEdit){const target=context(a);if(target)void send(target,result)}},
    master(result){const target=gmView&&context();return target?send(target,result):Promise.resolve(false)}
  };
})();
