// 精彩回放：把 3D 畫面加上字幕疊成直式影片（720×1280），一邊播一邊錄。挑哪一段、怎麼重演在 game.js
export const W=720,H=1280, INK='#1d1030';
const apple=/AppleWebKit/.test(navigator.userAgent)&&!/Chrome|Android/.test(navigator.userAgent)&&!window.chrome; // Safari 核心：iPhone 上所有瀏覽器都是
export const can=()=>typeof MediaRecorder!=='undefined'&&!!HTMLCanvasElement.prototype.captureStream;
const FONT='WCnum,WCb,"PingFang TC","Microsoft JhengHei",sans-serif';
let cv=null,g=null;
export function canvas(){ if(!cv){ cv=document.createElement('canvas'); cv.width=W; cv.height=H; g=cv.getContext('2d',{alpha:false}); } return cv; }
export function text(t,x,y,s,c='#fff',{o=INK,w=s*.2,al='center',max=W-60,rot=0,it='italic ',alpha=1,scale=1}={}){ g.save(); g.globalAlpha=Math.max(0,Math.min(1,alpha)); g.font=`${it}900 ${s}px ${FONT}`; const m=g.measureText(t).width+w; if(m>max){ s*=max/m; w*=max/m; g.font=`${it}900 ${s}px ${FONT}`; } g.translate(x,y); g.rotate(rot); g.scale(scale,scale); g.textAlign=al; g.textBaseline='middle'; g.lineJoin='round'; g.lineWidth=w; g.strokeStyle=o; if(w) g.strokeText(t,0,0); g.fillStyle=c; g.fillText(t,0,0); g.restore(); }
const box=(x,y,w,h,r,f,st)=>{ g.beginPath(); g.roundRect?g.roundRect(x,y,w,h,r):g.rect(x,y,w,h); if(f){ g.fillStyle=f; g.fill(); } if(st){ g.lineWidth=st; g.strokeStyle=INK; g.stroke(); } };
const slam=k=>k<1?1+1.3*(1-k)**3:1;
/* 一格畫面。F：{title,logo,k(這段播了幾秒),flash,tags,pops,ban,card} */
export function draw(src,F){ g.globalAlpha=1;
  if(F.card){ const c=F.card,k=c.k; const gr=g.createLinearGradient(0,0,0,H); gr.addColorStop(0,'#18a8f5'); gr.addColorStop(.62,'#7fe0ff'); gr.addColorStop(.62,'#ffcd73'); gr.addColorStop(1,'#e8a04a'); g.fillStyle=gr; g.fillRect(0,0,W,H);
    g.save(); g.translate(W/2,H*.47); g.rotate(k*.25); g.fillStyle='#ffffff30'; for(let i=0;i<12;i++){ g.rotate(Math.PI/6); g.beginPath(); g.moveTo(0,0); g.lineTo(-90,-1100); g.lineTo(90,-1100); g.fill(); } g.restore();
    text(F.logo,W/2,250,120,'#ffc928',{w:26,scale:slam(k/.35)}); if(c.img&&c.img.naturalWidth){ const s=430*(1+.02*Math.sin(k*5)); g.drawImage(c.img,W/2-s/2,600-s/2,s,s); } text(c.who,W/2,870,54); text(c.sum,W/2,960,64,'#7dff8a',{alpha:k*4-.6}); text(c.call,W/2,1100,50,'#ffc928',{alpha:k*4-1.6}); return; }
  g.fillStyle='#e8a04a'; g.fillRect(0,0,W,H); g.drawImage(src,0,0,W,H);
  const v=g.createLinearGradient(0,0,0,250); v.addColorStop(0,'#1d1030a0'); v.addColorStop(1,'#1d103000'); g.fillStyle=v; g.fillRect(0,0,W,250);
  for(const t of F.tags){ const n=t.n,w=n*24+8,x=t.x-w/2,y=t.y-26; text(t.name,t.x,y-20,27,t.me?'#b8ecff':t.pal?'#c4ffd0':'#ffd0c8',{w:8,it:''}); box(x,y,w,20,8,INK); for(let i=0;i<n;i++) box(x+5+i*24,y+4,20,12,3,i<t.hp?(t.hp===1?'#ffb81a':t.me||t.pal?'#4be05a':'#ff4b4b'):'#57486e'); }
  for(const p of F.pops) text(p.t,p.x,p.y,p.s,p.c,{w:14,alpha:p.a,scale:p.z});
  if(F.title) text(F.title,W/2,150,74,'#ffc928',{w:20,scale:slam(F.k/.3),rot:-.03}); 
  if(F.ban){ const b=F.ban; text(b.t,W/2,390,b.bad?92:112,b.bad?'#ff6a5a':'#ffd23f',{w:26,scale:slam(b.k/.22),alpha:b.a}); if(b.sub) text(b.sub,W/2,480,42,'#fff',{w:12,alpha:Math.min(b.a,b.k*5)}); }
  text(F.logo,W-26,H-50,44,'#ffc928',{al:'right',w:12}); if(F.flash>0){ g.fillStyle=`rgba(255,255,255,${Math.min(1,F.flash)})`; g.fillRect(0,0,W,H); } }
/* ---------- 錄影 ---------- iPhone 只給最單純的設定，指定太細反而會錄出空檔。
   有的 Safari 核心把聲音和畫面錄在一起時會漏掉畫面，所以蘋果裝置第一次會多錄一份沒聲音的備用，錄完檢查真的有畫面才用；結果記下來，下次只錄一份 */
const MK='west-chess-film', T=apple?['video/mp4']:['video/mp4;codecs=avc1.4d0028,mp4a.40.2','video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'];
function one(audio){ const st=cv.captureStream(30); if(audio) audio.getAudioTracks().forEach(t=>st.addTrack(t)); const type=T.find(t=>MediaRecorder.isTypeSupported?.(t)); let r; for(const o of [{mimeType:type,videoBitsPerSecond:8e6,audioBitsPerSecond:128e3},type?{mimeType:type}:null,undefined]) if(o!==null) try{ r=new MediaRecorder(st,o); break; }catch(e){ if(!o) throw e; }
  const L=[]; r.ondataavailable=e=>{ if(e.data&&e.data.size) L.push(e.data); }; const end=new Promise(ok=>{ r.onstop=()=>{ st.getVideoTracks().forEach(t=>t.stop()); ok(new Blob(L,{type:(r.mimeType||type||'video/mp4').split(';')[0]})); }; r.onerror=()=>ok(null); }); r.start();
  return ()=>{ try{ if(r.state!=='inactive') r.stop(); }catch(e){} return Promise.race([end,new Promise(ok=>setTimeout(()=>ok(null),8000))]); }; }
const good=(b,sec)=>b&&b.size>45000*sec; // 只有聲音的檔案每秒約 16KB，有畫面的每秒幾百 KB，看大小就分得出來
export function record(audio){ const t0=performance.now(); let m=''; try{ m=localStorage.getItem(MK)||''; }catch(e){} const set=x=>{ try{ localStorage.setItem(MK,x); }catch(e){} }; const a=audio&&m!=='silent'?one(audio):null; let b=null; if(!a||(apple&&m!=='av')) try{ b=one(null); }catch(e){ if(!a) throw e; }
  return {stop:async()=>{ const sec=(performance.now()-t0)/1000; const [x,y]=await Promise.all([a&&a(),b&&b()]); if(x&&good(x,sec)){ set('av'); return x; } if(y&&good(y,sec)){ if(x) set('silent'); return y; } if(a) set(apple?'':'silent'); throw new Error('empty'); }}; }
