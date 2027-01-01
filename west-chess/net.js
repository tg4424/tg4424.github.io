// 好友開房的連線：叫伺服器做事（HTTP），和收別人的動作（即時頻道）。伺服器位址寫在 index.html 的 meta game-server
const m=document.querySelector('meta[name="game-server"]'), C=window.WCNET||(m&&m.content?{url:m.content,key:m.dataset.key}:null);
export const ready=()=>!!C&&(window.WCAPP||/^http/.test(location.protocol))&&!/(^|\.)(claude\.ai|claudeusercontent\.com)$/.test(location.hostname);
export async function call(body,ms=12000){ const c=new AbortController(), t=setTimeout(()=>c.abort(),ms); let r; try{ const q=await fetch(C.url+'/functions/v1/west-room?forceFunctionRegion=ap-northeast-1',{method:'POST',body:JSON.stringify(body),signal:c.signal}); r=await q.json(); if(!q.ok&&!r.err) throw 0; }catch(e){ const x=new Error('net'); x.code='net'; throw x; }finally{ clearTimeout(t); } if(r.err){ const x=new Error(r.err); x.code=r.err; throw x; } return r; }
let ws=null, topic='', cb=null, beat=0, again=0, n=0, tries=0, up=false;
export const live=()=>up;
export function listen(key,f){ if(topic==='realtime:'+key&&ws&&ws.readyState<2) return; hush(); topic='realtime:'+key; cb=f; open(); }
export function hush(){ clearInterval(beat); clearTimeout(again); topic=''; cb=null; up=false; if(ws){ const w=ws; ws=null; w.onclose=w.onmessage=null; try{ w.close(); }catch(e){} } }
export function nudge(){ if(topic&&(!ws||ws.readyState>1)){ clearTimeout(again); open(); } }
function open(){ clearInterval(beat); const w=ws=new WebSocket(C.url.replace(/^http/,'ws')+'/realtime/v1/websocket?apikey='+encodeURIComponent(C.key)+'&vsn=1.0.0'), t=topic, say=(event,payload,to=t)=>w.readyState===1&&w.send(JSON.stringify({topic:to,event,payload,ref:String(++n),join_ref:to===t?'1':null})); let pend=0;
  w.onopen=()=>{ say('phx_join',{config:{broadcast:{ack:false,self:false},presence:{key:''},postgres_changes:[],private:false}}); beat=setInterval(()=>{ if(pend>1){ w.close(); return; } pend++; say('heartbeat',{},'phoenix'); },20000); };
  w.onmessage=e=>{ if(w!==ws) return; const d=JSON.parse(e.data); if(d.topic==='phoenix') pend=0; if(d.topic!==t) return; if(d.event==='phx_reply'&&d.payload?.status==='ok'&&!up){ up=true; tries=0; cb&&cb('up'); } else if(d.event==='broadcast') cb&&cb('msg',d.payload.payload); else if(d.event==='phx_error'||d.event==='phx_close') w.close(); };
  w.onclose=()=>{ if(w!==ws) return; up=false; clearInterval(beat); cb&&cb('down'); again=setTimeout(open,Math.min(15000,800*2**tries++)); }; w.onerror=()=>{}; }
