const v=document.getElementById('film');v.muted=true;
const $=id=>document.getElementById(id),pause=ms=>new Promise(r=>setTimeout(r,ms)),bars=MERRY.bars;
const tm=new Map(MERRY.timeline.map(([q,t])=>[Math.round(q*960),t]));
let error=0,checked=0,miss=[],played=0;
for(const b of bars){
 const el=document.querySelector('.measure[data-n="'+b.n+'"]');
 const box=el.getBoundingClientRect(),y=$('paper').getBoundingClientRect();
 if(box.y<y.y||box.bottom>y.bottom)el.scrollIntoView({block:'center',behavior:'instant'});
 const rect=el.getBoundingClientRect();
 const points=new Map(b.notes.map(([ti,x])=>[ti,x/b.w]));
 for(const [i,mark] of [...el.querySelectorAll('.beatMarks span')].entries())points.set(Math.round(960*(b.start+4*i/b.den)),parseFloat(mark.style.left)/100);
 for(const [tick,x] of points){
   const bound=el.getBoundingClientRect(),px=bound.x+x*bound.width,py=bound.y+.48*bound.height;
   const hit=document.elementFromPoint(px,py);
   hit.dispatchEvent(new PointerEvent('pointerdown',{clientX:px,clientY:py,bubbles:true}));
   hit.dispatchEvent(new PointerEvent('pointerup',{clientX:px,clientY:py,bubbles:true}));
   // WebKit queues consecutive seeks. Inspect the decoder after this
   // specific click has settled, before dispatching the next click.
   if(v.seeking){
     await new Promise((resolve,reject)=>{
       const timeout=setTimeout(()=>reject(Error('video seek timeout '+b.n+' / '+tick)),2500);
       v.addEventListener('seeked',()=>{clearTimeout(timeout);resolve()},{once:true});
     });
     played++;
   }
   const dt=Math.abs(v.currentTime-tm.get(tick));
   if(dt>.002||+barNo.textContent!==b.n||!isFinite(dt))miss.push([b.n,tick,x,dt,v.currentTime,barNo.textContent,hit.className]);
   error=Math.max(error,dt);checked++;
 }
}
await pause(250);
return {total:checked,failed:miss.length,sample:miss.slice(0,4),maxDelta:error,actualSeeks:played,errors:window.__webErrors};
