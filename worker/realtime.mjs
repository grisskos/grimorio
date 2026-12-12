const accountPattern=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export function combatRealtimeEnabled(env){
  return env.REALTIME_ENABLED==='true'&&typeof env.SUPABASE_REALTIME_SECRET==='string'&&Boolean(env.SUPABASE_REALTIME_SECRET.trim());
}

async function publish(env,messages){
  const url=new URL('/realtime/v1/api/broadcast',env.SUPABASE_URL);
  const response=await fetch(url,{method:'POST',redirect:'error',signal:AbortSignal.timeout(2500),headers:{
    apikey:env.SUPABASE_REALTIME_SECRET,'Content-Type':'application/json'
  },body:JSON.stringify({messages})});
  if(!response.ok)throw Error('Broadcast indisponível');
}

export function combatPublisher(env,ctx){
  if(!combatRealtimeEnabled(env)||!ctx?.waitUntil)return;
  return (table,keys,revision)=>{
    const targets=new Map();
    function add(account,change){
      if(!accountPattern.test(account||''))return;
      const topic='grimorio-v1:user:'+account.toLowerCase();
      if(!targets.has(topic))targets.set(topic,[]);
      targets.get(topic).push(change);
    }
    for(const key of new Set(keys)){
      const [,owner,id]=key.split('/');
      add(owner,{kind:'combat',id,revision});
    }
    add(env.GM_USER_ID,{kind:'master-combat',table,revision});
    const messages=Array.from(targets,([topic,changes])=>({topic,private:true,event:'changed',payload:{changes}}));
    if(messages.length)ctx.waitUntil(publish(env,messages).catch(()=>console.warn('Grimório Realtime: aviso de combate indisponível.')));
  };
}
