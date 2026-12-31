const $=id=>document.getElementById(id),v=$('film'),ctl=onlinePicture,log=[];
const sleep=ms=>new Promise(done=>setTimeout(done,ms));
const assert=(ok,label)=>{if(!ok)throw Error(label+' '+JSON.stringify([ctl.status(),log,window.__webErrors]))};
const until=async(fn,label,seconds=15)=>{
  const start=Date.now();
  while(!fn() && Date.now()-start<seconds*1000){
    if(['failed','different','lower'].includes(ctl.status().state))break;
    await sleep(120);
  }
  assert(fn(),label);
};
v.muted=true;
log.push({hidden:document.hidden});
const jump=async n=>{$('jump').click();$('jumpNo').value=n;$('go').requestSubmit();await sleep(200)};
assert(ctl.status().state==='idle','offline');
$('source').click();$('sourceMode').value='online';$('sourceForm').requestSubmit();
await sleep(350);
await jump(10);
const follows=()=>{const st=ctl.status();return st.state==='playing'&&Math.abs(st.time-v.currentTime)<.055};
await until(follows,'first frame',22);log.push(ctl.status());await sleep(480);
await jump(isMerry?135:isHotel?65:126);
await until(follows,'jump');log.push(ctl.status());await sleep(480);
$('camera').value='both';$('camera').dispatchEvent(new Event('change'));await sleep(480);
assert(follows(),'camera');
v.playbackRate=.5;await v.play();await sleep(2200);log.push([v.currentTime,ctl.status()]);
await until(()=>ctl.status().state==='playing'&&Math.abs(v.currentTime-ctl.status().time)<.25,'playing',6);
for(const rate of [.5,1,1.5]){
  v.playbackRate=rate;
  await sleep(2050);
  let count=0,min=9,max=0;
  for(let n=0;n<14;n++){
    await sleep(160);
    const o=ctl.status(),d=Math.abs(o.time-v.currentTime);
    if(o.state==='playing'&&o.moving){count++;min=Math.min(min,d);max=Math.max(max,d);}
  }
  log.push({rate,count,min,max});
  assert(count>=9,"continuous playback "+rate);
}
assert($('biliStatus').dataset.state==='guest','guest in temporary session');
if(ctl.status().height===360)assert($('source').dataset.warning==='low','missing quality warning');
v.pause();await sleep(650);
await until(follows,'paused');
$('source').click();$('sourceMode').value='local';$('sourceForm').requestSubmit();
await sleep(180);
assert(ctl.status().state==='idle'&&!__webErrors.length,'local');
if(!isHotel){
  $('source').click();$('sourceMode').value='auto';$('sourceForm').requestSubmit();
  await sleep(500);
  await until(()=>['lower','playing'].includes(ctl.status().state),'guard',20);
  assert(ctl.status().state===(ctl.status().height<v.videoHeight?'lower':'playing'),'quality protection');
  log.push(ctl.status().state);
  $('source').click();$('sourceMode').value='local';$('sourceForm').requestSubmit();
}
return JSON.stringify(log);
