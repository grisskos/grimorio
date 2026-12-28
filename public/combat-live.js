/* O mesmo canal atende à ficha e ao Escudo dentro da aba. */
globalThis.combatLive=(()=>{
  let client=null,combat=false,sheets=false,suspended=false,rolls=null;
  const listeners=new Set(),recoveries=new Set();
  const view=()=>gmView?gmEncounter:playerEncounter;
  const connection=globalThis.grimorioPrivateChannel({
    identity(){
      if(!client||!authenticated||(!sheets&&!(combat&&(view()||rolls?.active())))||document.hidden||suspended||globalThis.navigator?.onLine===false)return;
      return {client,owner:account};
    },
    onChanges(changes){
      const current=view();
      if(combat&&current){
        const change=changes.find(x=>typeof x?.revision==='string'&&
          (gmView?x.kind==='master-combat'&&x.table===current.table:x.kind==='combat'&&x.id===current.sheet));
        if(change)requestEncounterRead(current,change.revision);
      }
      if(sheets)for(const listener of listeners)listener(changes);
      if(combat)rolls?.changes(changes);
    },
    onReady(){
      if(combat&&view())requestEncounterRead(view());
      if(sheets)for(const recover of recoveries)recover();
      if(combat)rolls?.ready();
    }
  });
  function sync(){connection.sync()}
  document.addEventListener('visibilitychange',sync);
  window.addEventListener('online',sync);
  window.addEventListener('offline',sync);
  window.addEventListener('pagehide',()=>{suspended=true;sync()});
  window.addEventListener('pageshow',()=>{suspended=false;sync()});
  return {
    enable(source,flags={combat:true}){
      client=source;combat=!!source&&flags.combat;sheets=!!source&&flags.sheets;sync();
    },
    onSheets(listener,recover){listeners.add(listener);recoveries.add(recover)},
    onRolls(listener){rolls=listener},
    sync,get ready(){return combat&&connection.ready},get sheetsReady(){return sheets&&connection.ready},
    get rollsReady(){return combat&&connection.ready}
  };
})();
