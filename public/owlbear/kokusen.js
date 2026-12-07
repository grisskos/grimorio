import {OBR,buildPath,linkKey,characterRef} from './core.js';

const channel='br.grimorio.vida/kokusen-v1';
const duration=1000,cueWindow=7000,tokenLimit=24;
const cueId=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const active=new Map(),displayed=new Map(),sent=new Map();
let sceneGeneration=0;

function freshCue(cue){
  const now=Date.now();
  return typeof cue?.id==='string'&&cueId.test(cue.id)&&Number.isSafeInteger(cue.at)&&
    cue.at>=now-cueWindow&&cue.at<=now+2000;
}

async function fingerprint(ref){
  const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(ref)));
  return Array.from(bytes,byte=>byte.toString(16).padStart(2,'0')).join('');
}

function unseen(cache,event,token){
  const now=Date.now(),id=event+'/'+token;
  for(const [previous,expires] of cache)if(expires<now)cache.delete(previous);
  if(cache.has(id))return false;
  cache.set(id,now+cueWindow*2);
  return true;
}

const polar=(angle,radius)=>[Math.cos(angle)*radius,Math.sin(angle)*radius];
const rays=[],sparks=[],ring=[];
for(let i=0;i<10;i++){
  const a=i*Math.PI/5;
  rays.push([0,...polar(a,11)],[1,...polar(a+.08,23)],[1,...polar(a-.08,25)],
    [1,...polar(a+.035,43+(i%3)*5)]);
  ring.push([i?1:0,...polar(a,26+(i%2)*4)]);
  sparks.push([0,...polar(a+.13,47+(i%3)*3)],[1,...polar(a+.16,53+(i%3)*3)]);
}
ring.push([5]);

function burstItems(token,bounds,calm){
  const size=Math.max(bounds.width,bounds.height||0)/100;
  const scale=size*(calm?1:.58),outlines=[
    [ring,'#211523',2.8,.9],
    [rays,'#240f25',4.5,.98],
    [rays,'#ee405d',2,.9],
    [sparks,'#ffc2bf',1.55,1]
  ];
  return {size,items:outlines.map(([commands,color,width,opacity],index)=>{
    const item=buildPath().name('Kokusen').commands(commands).strokeColor(color).strokeWidth(width)
      .strokeOpacity(opacity).fillOpacity(0).position(bounds.center).scale({x:scale,y:scale})
      .layer('ATTACHMENT').locked(true).build();
    return Object.assign(item,{attachedTo:token.id,disableHit:true,disableAutoZIndex:true,
      disableAttachmentBehavior:['ROTATION'],zIndex:token.zIndex+12+index});
  })};
}

async function finish(token,burst){
  if(active.get(token)===burst)active.delete(token);
  for(const timer of burst.timers)clearTimeout(timer);
  await OBR.scene.local.deleteItems(burst.items.map(item=>item.id)).catch(()=>{});
}

export function clearKokusen(){
  sceneGeneration++;
  for(const [token,burst] of active)void finish(token,burst);
}

async function showBurst(token){
  const scene=sceneGeneration;
  const bounds=await OBR.scene.items.getItemBounds([token.id]);
  if(scene!==sceneGeneration||!(bounds.width>0))return;
  const calm=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches||false;
  const {size,items}=burstItems(token,bounds,calm),burst={items,timers:[]};
  const older=active.get(token.id);
  if(older)await finish(token.id,older);
  if(scene!==sceneGeneration)return;
  active.set(token.id,burst);
  try{await OBR.scene.local.addItems(items)}
  catch(error){await finish(token.id,burst);throw error}
  if(active.get(token.id)!==burst){await finish(token.id,burst);return}
  if(!calm){
    for(const [time,factor,opacity] of [[100,.84,1],[255,1.06,.88],[510,1.23,.51],[770,1.38,.2]]){
      burst.timers.push(setTimeout(()=>{
        if(active.get(token.id)!==burst)return;
        void OBR.scene.local.updateItems(items,drawings=>{
          for(const drawing of drawings){
            drawing.scale={x:size*factor,y:size*factor};
            drawing.style.strokeOpacity*=opacity;
          }
        },true).catch(()=>{});
      },time));
    }
  }
  burst.timers.push(setTimeout(()=>void finish(token.id,burst),duration));
}

async function playEffect(data){
  if(!freshCue(data)||typeof data.ref!=='string'||!/^[a-f0-9]{64}$/.test(data.ref)||
    !Array.isArray(data.tokens)||!data.tokens.length||data.tokens.length>tokenLimit||
    data.tokens.some(id=>typeof id!=='string'||!id.length||id.length>128)||!await OBR.scene.isReady())return;
  const tokens=await OBR.scene.items.getItems([...new Set(data.tokens)]);
  await Promise.all(tokens.map(async token=>{
    const ref=token.metadata[linkKey];
    if(token.type!=='IMAGE'||token.layer!=='CHARACTER'||!token.visible||!characterRef(ref)||
      await fingerprint(ref)!==data.ref||!unseen(displayed,data.id,token.id))return;
    await showBurst(token);
  }));
}

export function listenKokusen(){
  OBR.broadcast.onMessage(channel,async ({data,connectionId})=>{
    if(!freshCue(data))return;
    try{
      if((await OBR.party.getPlayers()).some(player=>player.connectionId===connectionId&&player.role==='GM'))
        await playEffect(data);
    }catch{}
  });
}

export async function sendKokusen(ref,cue,tokens){
  if(!freshCue(cue))return;
  const fresh=tokens.filter(token=>unseen(sent,cue.id,token));
  if(!fresh.length)return;
  const proof=await fingerprint(ref);
  for(let i=0;i<fresh.length;i+=tokenLimit){
    const data={id:cue.id,at:cue.at,ref:proof,tokens:fresh.slice(i,i+tokenLimit)};
    const [,broadcast]=await Promise.allSettled([playEffect(data),OBR.broadcast.sendMessage(channel,data,{destination:'REMOTE'})]);
    if(broadcast.status==='rejected')for(const token of data.tokens)sent.delete(cue.id+'/'+token);
  }
}
