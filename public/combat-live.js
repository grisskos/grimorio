/* O canal privado só invalida o combate visível. O estado continua vindo do Worker. */
globalThis.combatLive=(()=>{
  let client=null,subscription=null,transition=null,retry=null,failures=0,ready=false,suspended=false;
  const view=()=>gmView?gmEncounter:playerEncounter;
  const wanted=()=>Boolean(client&&view()&&!document.hidden&&!suspended&&globalThis.navigator?.onLine!==false);

  function close(){
    ready=false;
    if(!subscription)return;
    const {source,channel}=subscription;
    subscription=null;
    const stopped=Promise.resolve().then(()=>source.removeChannel(channel)).catch(()=>{});
    transition=stopped;
    stopped.finally(()=>{if(transition===stopped)transition=null;sync()});
  }
  function retryLater(){
    if(!wanted()||retry!==null)return;
    const delay=Math.min(30000,1000*2**Math.min(5,failures++));
    retry=setTimeout(()=>{retry=null;sync()},delay);
    close();
  }
  function sync(){
    if(!wanted()){
      if(retry!==null)clearTimeout(retry);
      retry=null;close();return;
    }
    if(subscription&&(subscription.owner!==account||subscription.source!==client)){close();return}
    if(subscription||transition||retry!==null)return;
    const source=client,owner=account;
    const connecting=Promise.resolve().then(()=>source.realtime?.setAuth()).then(()=>{
      if(!wanted()||client!==source||account!==owner)return;
      const channel=source.channel('grimorio-v1:user:'+owner.toLowerCase(),{config:{private:true}});
      subscription={source,owner,channel};
      channel.on('broadcast',{event:'changed'},({payload}={})=>{
        if(!ready||!wanted()||subscription?.channel!==channel||!Array.isArray(payload?.changes))return;
        const active=view();
        const change=payload.changes.find(x=>typeof x?.revision==='string'&&
          (gmView?x.kind==='master-combat'&&x.table===active.table:x.kind==='combat'&&x.id===active.sheet));
        if(change)requestEncounterRead(active,change.revision);
      });
      channel.subscribe(state=>{
        if(subscription?.channel!==channel||!wanted())return;
        if(state==='SUBSCRIBED'&&!ready){
          ready=true;failures=0;requestEncounterRead(view());
        }else if(['CHANNEL_ERROR','TIMED_OUT','CLOSED'].includes(state))retryLater();
      });
    }).catch(retryLater);
    transition=connecting;
    connecting.finally(()=>{if(transition===connecting)transition=null;sync()});
  }
  document.addEventListener('visibilitychange',sync);
  window.addEventListener('online',sync);
  window.addEventListener('offline',sync);
  window.addEventListener('pagehide',()=>{suspended=true;sync()});
  window.addEventListener('pageshow',()=>{suspended=false;sync()});
  return {
    enable(source){if(client===source)return;client=source;sync()},
    sync,get ready(){return ready}
  };
})();
