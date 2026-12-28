const accountPattern=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export function combatRealtimeEnabled(env){
  return env.REALTIME_ENABLED==='true'&&typeof env.SUPABASE_REALTIME_SECRET==='string'&&Boolean(env.SUPABASE_REALTIME_SECRET.trim());
}
export const sheetRealtimeEnabled=env=>combatRealtimeEnabled(env)&&env.REALTIME_SHEETS_ENABLED==='true';
export const owlbearRealtimeEnabled=env=>sheetRealtimeEnabled(env)&&env.REALTIME_OWLBEAR_ENABLED==='true';

async function publish(env,messages){
  const url=new URL('/realtime/v1/api/broadcast',env.SUPABASE_URL);
  const response=await fetch(url,{method:'POST',redirect:'error',signal:AbortSignal.timeout(2500),headers:{
    apikey:env.SUPABASE_REALTIME_SECRET,'Content-Type':'application/json'
  },body:JSON.stringify({messages})});
  if(!response.ok)throw Error('Broadcast indisponível');
}

function sendChanges(env,ctx,build){
  if(!ctx?.waitUntil)return;
  const targets=new Map();
  function add(account,change){
    if(!accountPattern.test(account||''))return;
    const topic='grimorio-v1:user:'+account.toLowerCase();
    if(!targets.has(topic))targets.set(topic,[]);
    targets.get(topic).push(change);
  }
  build(add);
  const messages=Array.from(targets,([topic,changes])=>({topic,private:true,event:'changed',
    payload:{changes:changes.length<=64?changes:[{kind:'reconcile'}]}}));
  if(messages.length)ctx.waitUntil((async()=>{
    for(let offset=0;offset<messages.length;offset+=100)await publish(env,messages.slice(offset,offset+100));
  })().catch(()=>console.warn('Grimório Realtime: aviso indisponível.')));
}

export function combatPublisher(env,ctx){
  if(!combatRealtimeEnabled(env)||!ctx?.waitUntil)return;
  return (table,keys,revision)=>sendChanges(env,ctx,add=>{
    for(const key of new Set(keys)){
      const [,owner,id]=key.split('/');
      add(owner,{kind:'combat',id,revision});
    }
    add(env.GM_USER_ID,{kind:'master-combat',table,revision});
  });
}

export function tableRollPublisher(env,ctx){
  if(!combatRealtimeEnabled(env)||!ctx?.waitUntil)return;
  return (table,keys,revision)=>sendChanges(env,ctx,add=>{
    const owners=new Set(keys.map(key=>key.split('/')[1]));
    owners.add(env.GM_USER_ID);
    for(const owner of owners)add(owner,{kind:'table-rolls',table,revision});
  });
}

export function announceCreature(env,ctx,key,revision){
  if(owlbearRealtimeEnabled(env))sendChanges(env,ctx,add=>add(env.GM_USER_ID,{kind:'master-sheet',key,revision,owlbear:true}));
}
export function announceSheet(env,ctx,key,revision,owlbear=true,mesasRevision=null){
  if(!sheetRealtimeEnabled(env))return;
  const [,owner,id]=key.split('/');
  sendChanges(env,ctx,add=>{
    add(owner,{kind:'sheet',id,revision});
    add(env.GM_USER_ID,{kind:'master-sheet',key,revision,owlbear});
    if(mesasRevision)add(env.GM_USER_ID,{kind:'mesas',revision:mesasRevision});
  });
}
export function announceMesasRevision(env,ctx,revision){
  if(sheetRealtimeEnabled(env))sendChanges(env,ctx,add=>add(env.GM_USER_ID,{kind:'mesas',revision}));
}

export function announceCampaigns(env,ctx,before,after){
  if(!sheetRealtimeEnabled(env))return;
  const tables=data=>new Map(data.tables.map(table=>[table.id,JSON.stringify(table)]));
  const previous=tables(before),current=tables(after);
  sendChanges(env,ctx,add=>{
    add(env.GM_USER_ID,{kind:'mesas',revision:after.revision});
    for(const key of new Set([...Object.keys(before.assign),...Object.keys(after.assign)])){
      const old=before.assign[key],next=after.assign[key];
      if(old===next&&previous.get(old)===current.get(next))continue;
      const [,owner,id]=key.split('/');
      add(owner,{kind:'campaign',id});
    }
  });
}
