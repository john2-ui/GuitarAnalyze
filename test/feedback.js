const eng=window.TakeAnalyzer;
const $=id=>document.getElementById(id),click=id=>$(id).click(),wait=ms=>new Promise(r=>setTimeout(r,ms));
const ok=(b,msg)=>{if(!b)throw Error(msg+' '+JSON.stringify(__webErrors))};
const checks=[];
for(const sr of [44100,48000]){
 const samples=new Float32Array(sr*3),events=[
  {t:.25,notes:[57]},{t:.75,notes:[62]},{t:1.25,notes:[52,59,64]},{t:1.75,notes:[],slap:true},{t:2.25,notes:[45]}];
 function add(at,notes){
  for(let i=0;i<sr*.29;i++){
   for(const n of notes){
    const a=2*Math.PI*i*eng.freq(n)/sr;
    samples[Math.round(at*sr)+i]+=(.16*Math.sin(a)+.03*Math.sin(2*a))*Math.exp(-i/sr*7);
   }
  }
 }
 add(.25,[57]);add(.835,[63]);add(1.18,[52,59,64]);
 for(let i=0;i<sr*.045;i++)samples[Math.round(1.75*sr)+i]=.35*Math.sin(i*i*1.719)*Math.exp(-i/sr*99);
 const r=eng.assess(samples,sr,events),a=r.results;
 ok(r.matched===4&&r.stable===2&&r.correct===1&&r.scored===2&&r.slap===1,'detection '+JSON.stringify(a));
 ok(Math.abs(a[1].gap-85)<=6&&Math.abs(a[2].gap+70)<=6&&a[4].gap===undefined,'timing');
 ok(a[2].possible?.length>=2,'poly '+JSON.stringify(a[2]));
 ok(eng.assess(samples,sr,events,.085).results[1].gap<=5,'delay');
 ok(eng.assess(new Float32Array(sr),sr,events).problem,'silence');
 ok(eng.assess(new Float32Array(sr).fill(1),sr,events).problem,'overload');
 checks.push([sr,r.matched,r.scored,r.slap,a[2].possible.length]);
}
const ctx=new AudioContext(),tone=ctx.createOscillator(),bus=ctx.createMediaStreamDestination();tone.frequency.value=220;tone.connect(bus);tone.start();await ctx.resume();
const stream=bus.stream;
Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>stream});
click('tools');click('tool-feedback');click('startLive');
for(let i=0;i<42;i++){if($('livePitch')?.textContent.includes('A3'))break;await wait(100);}
ok($('livePitch')?.textContent.includes('A3'),'live '+$('labBody').textContent);
click('labClose');ok(stream.getTracks().every(t=>t.readyState==='ended'),'release');
ok((await practiceStore.list('take')).length===0,'privacy');
tone.stop();await ctx.close();
ok(!__webErrors.length,'uncaught');
if(typeof originalData==='string'){
 const binary=atob(originalData),bytes=new Uint8Array(binary.length);
 for(let i=0;i<bytes.length;i++)bytes[i]=binary.charCodeAt(i);
 const m={kind:'take',song:songID,id:'original',date:Date.now(),type:'video/mp4',a:0,b:96,start:0,speed:1,offset:0,length:120};
 practiceStore.list=async()=>[m];practiceStore.read=async()=>bytes.buffer;
 let results;
 const original=eng.assess;
 eng.assess=(a,sr,t,off)=>{results=original(a.subarray(0,sr*120),sr,t,off);return results;};
 click('tools');click('tool-takes');await wait(90);click('take-original');
 for(let i=0;i<115;i++){if(results)break;await wait(100);}
 ok(results&&results.matched>0,'real source '+$('labBody').textContent.slice(0,360));
 $('analysisTitle').scrollIntoView({block:'start'});
 checks.push([songID,results.results.length,results.matched,results.stable,results.correct,results.scored,results.slap,results.slapTargets,results.results.filter(x=>x.percussive&&!x.slap).length]);
}
return checks;
