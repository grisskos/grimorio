/* O consumidor decide quando a sessão e a tela precisam de um canal. */
globalThis.grimorioPrivateChannel=function({identity,onChanges,onReady}){
  let subscription=null,transition=null,retry=null,failures=0,ready=false;
  const same=(a,b)=>a&&b&&a.client===b.client&&a.owner===b.owner;

  function close(){
    ready=false;
    if(!subscription)return;
    const {client,channel}=subscription;
    subscription=null;
    const stopped=Promise.resolve().then(()=>client.removeChannel(channel)).catch(()=>{});
    transition=stopped;
    stopped.finally(()=>{if(transition===stopped)transition=null;sync()});
  }
  function wait(){
    if(!identity()||retry!==null)return;
    const delay=Math.min(30000,1000*2**Math.min(5,failures++));
    retry=setTimeout(()=>{retry=null;sync()},delay);
    close();
  }
  function sync(){
    const wanted=identity();
    if(!wanted){
      if(retry!==null)clearTimeout(retry);
      retry=null;close();return;
    }
    if(subscription&&!same(subscription,wanted)){close();return}
    if(subscription||transition||retry!==null)return;
    const {client,owner}=wanted;
    const connecting=Promise.resolve().then(()=>client.realtime?.setAuth()).then(()=>{
      if(!same(wanted,identity()))return;
      const channel=client.channel('grimorio-v1:user:'+owner.toLowerCase(),{config:{private:true}});
      subscription={client,owner,channel};
      channel.on('broadcast',{event:'changed'},({payload}={})=>{
        if(ready&&subscription?.channel===channel&&same(wanted,identity())&&Array.isArray(payload?.changes))onChanges(payload.changes);
      });
      channel.subscribe(state=>{
        if(subscription?.channel!==channel||!same(wanted,identity()))return;
        if(state==='SUBSCRIBED'&&!ready){
          ready=true;failures=0;onReady();
        }else if(['CHANNEL_ERROR','TIMED_OUT','CLOSED'].includes(state))wait();
      });
    }).catch(wait);
    transition=connecting;
    connecting.finally(()=>{if(transition===connecting)transition=null;sync()});
  }
  return {sync,get ready(){return ready}};
};
