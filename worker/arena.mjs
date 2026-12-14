import {arenaScript} from './arena-engine.mjs';
import {arenaLayout} from './arena-layout.mjs';
import {arenaPortraits} from './arena-portraits.mjs';

// A política da página pai também precisa autorizar este script no iframe srcdoc.
const scriptHash = '2bEI8SVehz2PQflPWD3YHH6/9rCMLE1htNbVoeKBBjY=';
export function masterArena(params){
  const requested=new Set(params.getAll('legacyPortrait'));
  const portraits=Object.entries(arenaPortraits).filter(([id])=>requested.has(id))
    .map(([id,src])=>'<img data-legacy-portrait="'+id+'" src="'+src+'" alt="">').join('');
  const html=arenaLayout.trimStart().replace('@@HASH@@',scriptHash)+
    '<template id="portraits">'+portraits+'</template><script>'+arenaScript+'</script></body></html>';
  return new Response(html,{headers:{
    'content-type':'text/html; charset=utf-8',
    'cache-control':'private, no-store',
    'x-content-type-options':'nosniff',
    'content-security-policy':"default-src 'none'; sandbox; frame-ancestors 'none'"
  }});
}
