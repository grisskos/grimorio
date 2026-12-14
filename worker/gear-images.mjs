const digestPattern=/^[a-f0-9]{64}$/;
export const validGearImage=value=>typeof value==='string'&&digestPattern.test(value);
const imageLimit=120000;

async function imageBytes(request){
  if(Number(request.headers.get('content-length'))>imageLimit||!request.body)return null;
  const reader=request.body.getReader(),bytes=new Uint8Array(imageLimit);
  let size=0;
  try{
    while(true){
      const {done,value}=await reader.read();if(done)break;
      if(size+value.length>imageLimit){await reader.cancel().catch(()=>{});return null}
      bytes.set(value,size);size+=value.length;
    }
    return bytes.subarray(0,size);
  }finally{reader.releaseLock()}
}
function imageType(bytes){
  if(bytes.length>10&&bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff&&bytes.at(-2)===0xff&&bytes.at(-1)===0xd9)return 'image/jpeg';
  if(bytes.length>16&&bytes[0]===82&&bytes[1]===73&&bytes[2]===70&&bytes[3]===70&&
     bytes[8]===87&&bytes[9]===69&&bytes[10]===66&&bytes[11]===80&&new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength).getUint32(4,true)===bytes.length-8)return 'image/webp';
  return '';
}
export async function gearImage(bucket,request,owner,id){
  const key='imagens/equipamentos/'+owner+'/'+id;
  if(request.method==='GET'){
    const row=await bucket.get(key);if(!row)return new Response(null,{status:404});
    const type=row.httpMetadata?.contentType;if(!['image/webp','image/jpeg'].includes(type))return new Response(null,{status:404});
    return new Response(row.body,{headers:{'content-type':type,'cache-control':'private, max-age=86400, immutable',vary:'Authorization','x-content-type-options':'nosniff'}});
  }
  const body=await imageBytes(request);
  if(!body)return new Response(null,{status:413});
  const type=imageType(body);if(!type||request.headers.get('content-type')!==type)return new Response(null,{status:415});
  const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',body));
  if(Array.from(hash,n=>n.toString(16).padStart(2,'0')).join('')!==id)return new Response(null,{status:400});
  await bucket.put(key,body,{onlyIf:{etagDoesNotMatch:'*'},httpMetadata:{contentType:type}});
  return new Response(null,{status:204,headers:{'cache-control':'no-store'}});
}
