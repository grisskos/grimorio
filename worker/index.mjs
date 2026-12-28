import {isBookCover, isThumbnail, validRollOrigins, validSheet} from './sheet-validation.mjs';
import {restoreBookCovers, validRetainedBookCovers} from '../public/skill-book-covers.mjs';
import {assignmentsExist, campaignForKey, characterKey as KEY, cleanMesas, detachDeletedSheet, putMesas, readMesas} from './mesas.mjs';
import {owlbearDirectory, owlbearLinked, owlbearMetadata} from './owlbear.mjs';
import {allowedNPCLinks, relationshipDirectory} from './relationships.mjs';
import {legacyPointCount, mutateRelationshipBond} from './relationship-bonds.mjs';
import {masterCombat,playerCombat} from './combat.mjs';
import {masterArena} from './arena.mjs';
import {library} from './maldicoes.mjs';
import {encounters,mapDirectory} from './maldicoes-encontros.mjs';
import {announceCreature} from './realtime.mjs';
import enemyTables from './maldicoes-tabelas-v1.json' with {type:'json'};
import enemyCatalog from './maldicoes-catalogo-v1.json' with {type:'json'};
import {gearImage, validGearImage} from './gear-images.mjs';
import {validBurst,validDamageMark,validIgnoredDefenses} from './mechanics.mjs';
import {tracksArtifactIntegrity, validArtifactTransition} from './artifacts.mjs';
import {readPrivateRegistry, savePrivateRegistry} from './registry.mjs';
import {tableRolls} from './table-rolls.mjs';
import {tableNotebook} from './notebook.mjs';
import {announceCampaigns,announceMesasRevision,announceSheet,combatPublisher,combatRealtimeEnabled,owlbearRealtimeEnabled,sheetRealtimeEnabled,tableRollPublisher} from './realtime.mjs';

const reply=(data,status=200)=>Response.json(data,{status,headers:{'cache-control':'private, no-store','x-content-type-options':'nosniff'}});
const text=(v,max)=>typeof v==='string'?v.slice(0,max):'';
const n=(v,max,min=0)=>Number.isFinite(v)?Math.min(max,Math.max(min,Math.trunc(v))):0;
const MAX_JSON_BYTES=4000000;
function snapshot(s,owner){
  const box={id:s.id,name:text(s.name,72),level:n(s.level,30),kind:text(s.kind,40),cls:text(s.cls,90),energyLabel:text(s.energyLabel,40),ca:n(s.ca,9999),updated:Date.now(),owner:text(owner,120)};
  const resources=s.stamina?['pv','pe','soul','stamina']:['pv','pe','soul'];
  for(const k of resources){const max=n(s[k]?.max,100000);box[k]={max,value:n(s[k]?.value,max,k==='pv'?-Number.MAX_SAFE_INTEGER:0)};const temp=n(s[k]?.temp,Number.MAX_SAFE_INTEGER);if(temp)box[k].temp=temp}
  if(s.death)box.death=s.death;
  box.history=(Array.isArray(s.history)?s.history:[]).slice(0,5).map(h=>({name:text(h?.name,120),expr:text(h?.expr,150),total:Number.isFinite(h?.total)?h.total:0}));
  // Miniatura do retrato para o escudo do mestre (até ~30 KB).
  if(isThumbnail(s.thumb))box.thumb=s.thumb;
  return box;
}
const soulMaxFields=['soulMaxLoss','soulMaxBonus'];
const soulMaxChanged=(before,after)=>soulMaxFields.some(field=>Number(before?.[field]||0)!==Number(after?.[field]||0));
const soulAbilityIds=new Set(['melhoria-de-alma','melhoria-de-alma-2','consciencia-absoluta-da-alma']);
function sheetMetadata(record){
  const metadata=owlbearMetadata(record);
  for(const field of soulMaxFields)if(record.sheet?.[field])metadata[field]=String(record.sheet[field]);
  if(record.sheet?.registry?.status)metadata.registryStatus=record.sheet.registry.status;
  if(tracksArtifactIntegrity(record.sheet))metadata.artifactIntegrity='1';
  return metadata;
}
async function readJson(request){
  if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return [null,reply({},415)];
  if(Number(request.headers.get('content-length'))>MAX_JSON_BYTES)return [null,reply({},413)];
  if(!request.body)return [null,reply({},400)];
  const reader=request.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
  let bytes=0,raw='';
  try{
    while(true){
      const {value,done}=await reader.read();if(done)break;
      bytes+=value.byteLength;
      if(bytes>MAX_JSON_BYTES){await reader.cancel().catch(()=>{});return [null,reply({},413)]}
      raw+=decoder.decode(value,{stream:true});
    }
    return [JSON.parse(raw+decoder.decode()),null];
  }catch{await reader.cancel().catch(()=>{});return [null,reply({},400)]}
  finally{reader.releaseLock()}
}
const removed=obj=>obj?.customMetadata?.removed==='1';
async function masterSummary(bucket,key){
  const row=await bucket.get(key);
  if(!row||removed(row))return null;
  const {sheet,portrait,...summary}=await row.json();
  if(summary.removed)return null;
  // O Escudo pode mostrar a alma com base fixa mesmo antes de a ficha reenviar um resumo antigo.
  const primary=sheet?.origin==='Corpo Amaldiçoado Mutante'&&sheet.coreId!=='primary'&&sheet.cores?.primary||sheet;
  const soulAbilities=primary?.abilities?.filter(id=>soulAbilityIds.has(id))||[];
  const rows=Array.isArray(sheet?.history)?sheet.history:Array.isArray(summary.history)?summary.history:[];
  const history=rows.filter(Boolean).slice(0,5).map(h=>({
    name:text(h.name,120),expr:text(h.expr,4096),total:Number(h.total)||0,
    ...(Number(h.face)>0?{face:Number(h.face)}:{}),...(Number(h.sides)>0?{sides:Number(h.sides)}:{}),
    ...(Number(h.critFrom)>0?{critFrom:Number(h.critFrom)}:{}),...(Number(h.at)>0?{at:Number(h.at)}:{}),
    ...(typeof h.rollId==='string'?{rollId:h.rollId}:{}),...(h.kokusen===true?{kokusen:true}:{}),
    ...(validRollOrigins(h.origins)?{origins:h.origins}:{}),...(validDamageMark(h.damage)?{damage:h.damage}:{}),
    ...(validBurst(h.burst)?{burst:h.burst}:{}),...(validIgnoredDefenses(h.ignoreDefenses)?{ignoreDefenses:h.ignoreDefenses}:{})
  }));
  return {...summary,history,soulDamage:Number(sheet?.soulDamage)||0,soulMaxLoss:Number(sheet?.soulMaxLoss)||0,
    soulMaxBonus:Number(sheet?.soulMaxBonus)||0,soulAbilities,
    key,account:decodeURIComponent(key.split('/')[1]||''),revision:row.etag};
}
export default {async fetch(request,env,ctx){
  const url=new URL(request.url),path=url.pathname;
  if(!path.startsWith('/api/'))return env.ASSETS.fetch(request);
  if(path==='/api/config')return reply({url:env.SUPABASE_URL,key:env.SUPABASE_PUBLISHABLE_KEY,
    combatRealtime:combatRealtimeEnabled(env),sheetRealtime:sheetRealtimeEnabled(env),owlbearRealtime:owlbearRealtimeEnabled(env)});
  const authorization=request.headers.get('Authorization');
  if(!authorization?.startsWith('Bearer '))return reply({},401);
  let identity;
  try{
    const result=await fetch(new URL('/auth/v1/user',env.SUPABASE_URL),{headers:{authorization,apikey:env.SUPABASE_PUBLISHABLE_KEY}});
    if(!result.ok)return reply({},result.status===401||result.status===403?401:503);
    identity=await result.json();
  }catch{return reply({},503)}
  const user=identity?.id;
  if(typeof user!=='string'||!user)return reply({},401);
  const gm=user===env.GM_USER_ID;
  if(request.method==='GET'&&path==='/api/session')return reply({gm,account:user});
  if(path==='/api/master/arena'){
    if(!gm)return reply({error:'Área exclusiva do mestre.'},403);
    return request.method==='GET'?masterArena(url.searchParams):reply({},405);
  }
  const prefix='escudo/'+encodeURIComponent(user)+'/';
  const sameOrigin=()=>request.headers.get('origin')===url.origin&&request.headers.get('X-Grimorio-Account')===user;
  if(path==='/api/notebook'||path==='/api/master/notebook'){
    const master=path==='/api/master/notebook';if(master&&!gm)return reply({},403);
    if(!['GET','POST'].includes(request.method))return reply({},405);
    const context={master,actor:user,prefix,table:url.searchParams.get('table'),sheet:url.searchParams.get('id')};
    if(request.method==='GET')return reply(...await tableNotebook(env.BUCKET,context));
    if(!sameOrigin())return reply({},403);
    const [data,fail]=await readJson(request);if(fail)return fail;
    return reply(...await tableNotebook(env.BUCKET,context,data));
  }
  if(path==='/api/gear-images'){
    if(!['GET','PUT'].includes(request.method))return reply({},405);
    const id=url.searchParams.get('id'),target=url.searchParams.get('key');
    if(!validGearImage(id)||(target!==null&&!KEY.test(target)))return reply({},400);
    if(target!==null&&!gm)return reply({},403);
    if(request.method==='PUT'&&!sameOrigin())return reply({},403);
    if(target!==null&&request.method==='PUT'){
      const row=await env.BUCKET.head(target);if(!row||removed(row))return reply({},404);
    }
    return gearImage(env.BUCKET,request,target?.split('/')[1]||encodeURIComponent(user),id);
  }
  if(path==='/api/table-rolls'||path==='/api/master/rolls'){
    const master=path==='/api/master/rolls',table=url.searchParams.get('table'),sheet=url.searchParams.get('id');
    if(master&&!gm)return reply({},403);
    if(request.method==='GET')return reply(...await tableRolls(env.BUCKET,prefix,master,table,sheet));
    if(request.method!=='POST')return reply({},405);
    if(!sameOrigin())return reply({},403);
    const [data,fail]=await readJson(request);if(fail)return fail;
    return reply(...await tableRolls(env.BUCKET,prefix,master,table,sheet,data,tableRollPublisher(env,ctx)));
  }
  if(path==='/api/combat'||path==='/api/master/combat'){
    const master=path==='/api/master/combat';
    if(master&&!gm)return reply({error:'Área exclusiva do mestre.'},403);
    const announce=request.method==='POST'?combatPublisher(env,ctx):undefined;
    const handle=data=>master?masterCombat(env.BUCKET,url.searchParams.get('table'),data,announce,user):
      playerCombat(env.BUCKET,prefix,request.method==='GET'?url.searchParams.get('id'):data?.id,data,announce);
    if(request.method==='GET')return reply(...await handle());
    if(request.method!=='POST')return reply({},405);
    if(!sameOrigin())return reply({},403);
    const [data,fail]=await readJson(request);if(fail)return fail;
    return reply(...await handle(data));
  }
  if(path==='/api/relationships'&&request.method==='GET'){
    return reply(...await relationshipDirectory(env.BUCKET,url.searchParams,prefix,gm));
  }
  if(path==='/api/relationships'&&request.method==='POST'){
    if(!sameOrigin())return reply({},403);
    const [data,fail]=await readJson(request);if(fail)return fail;
    return reply(...await mutateRelationshipBond(env.BUCKET,prefix,gm,data));
  }
  if(path==='/api/characters'&&request.method==='GET'){
    // Índice leve (só id e revisão), para conferir mudanças feitas em outro aparelho ou pelo mestre.
    if(url.searchParams.get('index')==='1'){
      const page=await env.BUCKET.list({prefix,limit:1000,cursor:url.searchParams.get('cursor')||undefined,include:['customMetadata']});
      const mesas=page.objects.length?await readMesas(env.BUCKET):null;
      return reply({account:user,index:page.objects.map(o=>({id:o.key.slice(prefix.length),revision:o.etag,
        ...(removed(o)?{removed:true}:{campaign:campaignForKey(mesas,o.key)})})),cursor:page.truncated?page.cursor:null});
    }
    const one=url.searchParams.get('id');
    if(one){
      if(!/^[a-z0-9-]{1,64}$/i.test(one))return reply({},400);
      const row=await env.BUCKET.get(prefix+one);if(!row)return reply({},404);
      const data=await row.json();
      const campaign=data.removed?null:campaignForKey(await readMesas(env.BUCKET),prefix+one);
      return reply({account:user,record:data.removed?{id:one,revision:row.etag,removed:true}:{id:data.id,revision:row.etag,sheet:data.sheet,portrait:data.portrait,thumb:!!data.thumb,campaign}});
    }
    const page=await env.BUCKET.list({prefix,limit:4,cursor:url.searchParams.get('cursor')||undefined});
    const mesas=page.objects.length?await readMesas(env.BUCKET):null;
    const records=[];
    for(const item of page.objects){
      const row=await env.BUCKET.get(item.key);
      if(!row)continue;
      const data=await row.json();
      records.push(data.removed?{id:data.id,revision:row.etag,removed:true}:{id:data.id,revision:row.etag,sheet:data.sheet,portrait:data.portrait,thumb:!!data.thumb,campaign:campaignForKey(mesas,item.key)});
    }
    return reply({account:user,records,cursor:page.truncated?page.cursor:null});
  }
  if(path==='/api/characters'&&request.method==='PUT'){
    if(!sameOrigin())return reply({},403);
    const [data,fail]=await readJson(request);if(fail)return fail;
    if(!validSheet(data))return reply({},400);
    if(data.artifactCorrection!==undefined)return reply({},403);
    const {sheet,portrait,summary,revision,retainedBookCovers}=data;
    if(retainedBookCovers!==undefined&&!validRetainedBookCovers(retainedBookCovers))return reply({},400);
    // Ficha apagada pelo mestre não volta, nem com uma revisão antiga.
    const needsBody=!!retainedBookCovers||tracksArtifactIntegrity(sheet);
    const current=await (needsBody?env.BUCKET.get(prefix+sheet.id):env.BUCKET.head(prefix+sheet.id));
    if(removed(current))return reply({error:'Ficha apagada pelo mestre.',removed:true},410);
    let previousSheet;
    const integrity=needsBody||current?.customMetadata?.artifactIntegrity==='1';
    if(integrity&&current){
      const row=needsBody?current:await env.BUCKET.get(prefix+sheet.id);
      if(!row||row.etag!==revision)return reply({error:'Ficha alterada em outro aparelho.'},409);
      previousSheet=(await row.json()).sheet;
    }
    if(retainedBookCovers){
      if(!current)return reply({error:'Ficha alterada em outro aparelho.'},409);
      if(!restoreBookCovers(sheet,previousSheet,retainedBookCovers,isBookCover))return reply({},400);
    }
    if(integrity&&!validArtifactTransition(previousSheet,sheet))return reply({error:'Rachaduras permanentes só mudam com uma correção do mestre.'},403);
    if(!gm&&(current?.customMetadata?.registryStatus||'')!==(sheet.registry?.status||'')){
      if(current&&current.etag!==revision)return reply({error:'Ficha alterada em outro aparelho.'},409);
      return reply({error:'Somente o mestre pode alterar a situação cadastral.'},403);
    }
    if(soulMaxChanged(current?.customMetadata,sheet)){
      if(current&&current.etag!==revision)return reply({error:'Ficha alterada em outro aparelho.'},409);
      if(!gm)return reply({error:'Somente o mestre pode ajustar a integridade máxima da alma.'},403);
      if(!campaignForKey(await readMesas(env.BUCKET),prefix+sheet.id)?.house?.lockedSoul)
        return reply({error:'A campanha precisa usar a alma com base fixa.'},409);
    }
    const relationships=gm?[]:sheet.relationships||[];
    const npcs=relationships.filter(relation=>relation.kind==='npc');
    const legacy=relationships.filter(relation=>legacyPointCount(relation)>0);
    if(npcs.length||legacy.length){
      const linked=npcs.filter(relation=>!relation.personal);
      if(!current&&linked.length)return reply({error:'Os NPCs precisam pertencer a uma ficha da mesa.'},403);
      let previous=[];
      if(current){
        if(current.etag!==revision)return reply({error:'Ficha alterada em outro aparelho.'},409);
        if(!previousSheet){
          const saved=await env.BUCKET.get(prefix+sheet.id);
          if(!saved||saved.etag!==revision)return reply({error:'Ficha alterada em outro aparelho.'},409);
          previousSheet=(await saved.json()).sheet;
        }
        previous=previousSheet?.relationships||[];
      }
      const byLink=relation=>relation.kind==='npc'?'npc/'+relation.id:'player/'+relation.target;
      const pointLimits=new Map(previous.map(relation=>[byLink(relation),legacyPointCount(relation)]));
      if(legacy.some(relation=>legacyPointCount(relation)>(pointLimits.get(byLink(relation))||0)))
        return reply({error:'Use as bolinhas de relação para solicitar pontos ao mestre.'},403);
      const ranks=new Map(previous.filter(relation=>relation.kind==='npc').map(relation=>[relation.id,relation.rank||0]));
      if(npcs.some(relation=>(relation.rank||0)!==(ranks.get(relation.id)||0)))return reply({error:'O mestre define o nível dos NPCs.'},403);
      if(!await allowedNPCLinks(env.BUCKET,prefix+sheet.id,previous,linked))return reply({error:'Selecione um NPC cadastrado pelo mestre na sua mesa.'},403);
    }
    const record={...snapshot(summary,identity.email),sheet,portrait:portrait||null};
    const metadata=sheetMetadata(record);
    const serialized=JSON.stringify(record);
    if(retainedBookCovers&&new TextEncoder().encode(serialized).length>MAX_JSON_BYTES)return reply({},413);
    const result=await env.BUCKET.put(prefix+sheet.id,serialized,{onlyIf:revision?{etagMatches:revision}:{etagDoesNotMatch:'*'},customMetadata:metadata});
    if(result)announceSheet(env,ctx,prefix+sheet.id,result.etag,current?.customMetadata?.owlbear!==metadata.owlbear);
    return result?reply({revision:result.etag}):reply({error:'Ficha alterada em outro aparelho.'},409);
  }
  if(path==='/api/master'||path.startsWith('/api/master/')){
    if(!gm)return reply({error:'Área exclusiva do mestre.'},403);
    if(path==='/api/master/maldicoes/encontro'){
      if(!['GET','PUT','DELETE'].includes(request.method))return reply({},405);
      if(request.method!=='GET'&&!sameOrigin())return reply({},403);
      const [body,fail]=request.method==='GET'?[]:await readJson(request);
      if(fail)return fail;
      return reply(...await encounters(env.BUCKET,user,url.searchParams,request.method,body,
        (key,revision)=>announceCreature(env,ctx,key,revision)));
    }
    if(path==='/api/master/maldicoes'){
      if(request.method==='GET'&&url.searchParams.get('ref')==='tables-v1')return reply(enemyTables);
      if(request.method==='GET'&&url.searchParams.get('ref')==='catalog-v1')return reply(enemyCatalog);
      if(!['GET','PUT','DELETE'].includes(request.method))return reply({},405);
      if(request.method!=='GET'&&!sameOrigin())return reply({},403);
      const [body,fail]=request.method==='GET'?[]:await readJson(request);
      if(fail)return fail;
      return reply(...await library(env.BUCKET,user,url.searchParams,request.method,body));
    }
    if(path==='/api/master/registry'){
      if(!['GET','PUT'].includes(request.method))return reply({},405);
      if(request.method==='PUT'&&!sameOrigin())return reply({},403);
      const key=url.searchParams.get('key');
      if(!KEY.test(key||''))return reply({},400);
      const sheet=await env.BUCKET.head(key);
      if(!sheet)return reply({},404);
      if(removed(sheet))return reply({},410);
      if(request.method==='GET')return reply(await readPrivateRegistry(env.BUCKET,key));
      const [data,fail]=await readJson(request);if(fail)return fail;
      return reply(...await savePrivateRegistry(env.BUCKET,key,data));
    }
    if(path==='/api/master/owlbear'){
      if(request.method==='GET'&&url.searchParams.get('instances')==='1')return reply(await mapDirectory(env.BUCKET,user,url.searchParams.get('cursor')));
      if(request.method==='GET')return reply(await owlbearDirectory(env.BUCKET,url.searchParams));
      if(request.method==='POST'){
        if(!sameOrigin())return reply({},403);
        const [data,fail]=await readJson(request);if(fail)return fail;
        const linked=await owlbearLinked(env.BUCKET,data?.keys,data?.effects===true,user);
        return linked?reply(linked):reply({},400);
      }
    }
    if(path==='/api/master'&&request.method==='GET'){
      const keys=[...new Set(url.searchParams.getAll('key'))];
      if(keys.length){
        if(keys.length>16||keys.some(key=>!KEY.test(key)))return reply({},400);
        const records=await Promise.all(keys.map(key=>masterSummary(env.BUCKET,key)));
        return reply({sheets:records.filter(Boolean),missing:keys.filter((_,index)=>!records[index])});
      }
      const page=await env.BUCKET.list({prefix:'escudo/',limit:16,cursor:url.searchParams.get('cursor')||undefined,include:['customMetadata']});
      const sheets=[];
      for(const item of page.objects){
        if(removed(item))continue;
        const summary=await masterSummary(env.BUCKET,item.key);
        if(summary)sheets.push(summary);
      }
      return reply({sheets,cursor:page.truncated?page.cursor:null,...(url.searchParams.get('cursor')?{}:{mesas:await readMesas(env.BUCKET)})});
    }
    if(path==='/api/master/sheet'){
      const key=request.method==='PUT'?null:url.searchParams.get('key');
      if(request.method==='GET'){
        if(!KEY.test(key||''))return reply({},400);
        const row=await env.BUCKET.get(key);if(!row)return reply({},404);
        const data=await row.json();if(data.removed)return reply({},410);
        return reply({key,revision:row.etag,sheet:data.sheet,portrait:data.portrait||null,campaign:campaignForKey(await readMesas(env.BUCKET),key)});
      }
      if(!sameOrigin())return reply({},403);
      if(request.method==='PUT'){
        const [data,fail]=await readJson(request);if(fail)return fail;
        if(!validSheet(data)||!KEY.test(data.key||'')||data.key.split('/')[2]!==data.sheet.id||typeof data.revision!=='string')return reply({},400);
        const {retainedBookCovers,artifactCorrection}=data;
        if(retainedBookCovers!==undefined&&!validRetainedBookCovers(retainedBookCovers))return reply({},400);
        if(artifactCorrection!==undefined&&(typeof artifactCorrection!=='string'||!/^[a-z0-9-]{1,64}$/i.test(artifactCorrection)))return reply({},400);
        const old=await env.BUCKET.get(data.key);if(!old)return reply({},404);
        const prev=await old.json();if(prev.removed)return reply({},410);
        if((artifactCorrection||tracksArtifactIntegrity(data.sheet)||tracksArtifactIntegrity(prev.sheet))&&old.etag!==data.revision)
          return reply({error:'O jogador alterou a ficha ao mesmo tempo.'},409);
        if(!validArtifactTransition(prev.sheet,data.sheet,artifactCorrection))return reply({error:'Use a correção administrativa para desfazer o registro da quinta rachadura.'},403);
        if(retainedBookCovers){
          if(old.etag!==data.revision)return reply({error:'O jogador alterou a ficha ao mesmo tempo.'},409);
          if(!restoreBookCovers(data.sheet,prev.sheet,retainedBookCovers,isBookCover))return reply({},400);
        }
        if(soulMaxChanged(prev.sheet,data.sheet)&&
          !campaignForKey(await readMesas(env.BUCKET),data.key)?.house?.lockedSoul)
          return reply({error:'A campanha precisa usar a alma com base fixa.'},409);
        const record={...snapshot(data.summary,prev.owner),sheet:data.sheet,portrait:data.portrait||null};
        const metadata=sheetMetadata(record);
        const serialized=JSON.stringify(record);
        if(retainedBookCovers&&new TextEncoder().encode(serialized).length>MAX_JSON_BYTES)return reply({},413);
        const result=await env.BUCKET.put(data.key,serialized,{onlyIf:{etagMatches:data.revision},customMetadata:metadata});
        if(result)announceSheet(env,ctx,data.key,result.etag,old.customMetadata?.owlbear!==metadata.owlbear);
        return result?reply({revision:result.etag}):reply({error:'O jogador alterou a ficha ao mesmo tempo.'},409);
      }
      if(request.method==='DELETE'){
        if(!KEY.test(key||''))return reply({},400);
        const id=key.split('/')[2];
        // Fica só um marcador pequeno: o retrato e a ficha saem do armazenamento.
        const result=await env.BUCKET.put(key,JSON.stringify({id,removed:true,at:Date.now()}),{customMetadata:{removed:'1'}});
        let detached=false;
        try{detached=await detachDeletedSheet(env.BUCKET,key)}catch{}
        if(result)announceSheet(env,ctx,key,result.etag,true,detached?.revision);
        if(!detached&&ctx)ctx.waitUntil(detachDeletedSheet(env.BUCKET,key).then(saved=>{
          if(saved)announceMesasRevision(env,ctx,saved.revision);
        }).catch(()=>false));
        return reply({ok:true,...(!detached?{mesasPending:true}:{})});
      }
    }
    if(path==='/api/master/mesas'){
      if(request.method==='GET')return reply(await readMesas(env.BUCKET));
      if(request.method==='PUT'){
        if(!sameOrigin())return reply({},403);
        const [data,fail]=await readJson(request);if(fail)return fail;
        const next=cleanMesas(data,true),revision=data?.revision;
        if(!next||(revision!==null&&(typeof revision!=='string'||!revision.length||revision.length>256)))return reply({},400);
        const current=await readMesas(env.BUCKET);
        const conflict=()=>reply({error:'As mesas mudaram. Atualize a lista antes de repetir a alteração.'},409);
        if(revision!==current.revision)return conflict();
        if(!await assignmentsExist(env.BUCKET,current.assign,next.assign))return reply({error:'Uma das fichas já não está disponível.'},409);
        const saved=await putMesas(env.BUCKET,next,revision);
        if(saved)announceCampaigns(env,ctx,current,saved);
        return saved?reply(saved):conflict();
      }
    }
    return reply({},404);
  }
  if(path==='/api/sheet')return reply({error:'Atualize o Grimório para salvar na conta.'},410);
  return reply({},404);
}};
