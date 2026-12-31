const $=id=>document.getElementById(id),click=id=>$(id).click(), wait=ms=>new Promise(r=>setTimeout(r,ms));
const ok=(b,msg)=>{if(!b)throw Error(msg+' '+JSON.stringify(__webErrors))};
const v=$('film');v.muted=true;
for(let n=1;n<=5;n++)for(let k=0;k<20;k++)ok(gapSilent(10+k%n,10,9+n,Math.floor(k/n))===(k%4>=2),'gap');
let err=0;
for(const sr of [44100,48000])for(const f of [73.416,82.407,110,146.83,196,246.94,329.63,392,440,659]){
 const a=Float32Array.from({length:4096},(_,i)=>.22*Math.sin(2*Math.PI*i*f/sr)+.06*Math.sin(4*Math.PI*i*f/sr));
 err=Math.max(err,Math.abs(1200*Math.log2(stringPitch(a,sr)/f)));
}
ok(err<3&&stringPitch(new Float32Array(4096),48000)===0,'pitch '+err);
click('tools');click('tool-tuner');ok(+$('tuneCapo').value===(songID==='merry'?3:0),'capo');
click('tool-devices');click('mirrorVideo');click('pane0');click('pane1');
ok(document.querySelectorAll('.cameraPanel').length===2&&document.body.classList.contains('mirrored'),'windows');
click('mapmetro');document.dispatchEvent(new KeyboardEvent('keydown',{key:'PageDown',code:'PageDown',bubbles:true}));
ok($('mapmetro').textContent==='PageDown','binding');click('seePanes');click('closePane0');click('closePane1');
const key=()=>document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'PageDown',code:'PageDown',bubbles:true}));
const m=$('metro').getAttribute('aria-pressed');key();ok($('metro').getAttribute('aria-pressed')!==m,'pedal');key();
const vol=v.volume;
click('tools');click('tool-train');click('fade');click('gap');click('practiceStart');
ok($('leavePractice')&&!document.body.classList.contains('myTurn'),'demo');
const t=performance.now();v.playbackRate=2;
while(!document.body.classList.contains('myTurn')&&performance.now()-t<5400)await wait(75);
ok(document.body.classList.contains('myTurn')&&v.volume===0,'training '+v.currentTime);
click('leavePractice');ok(v.volume===vol&&!document.body.classList.contains('myTurn')&&v.paused,'stop');
ok(!__webErrors.length,'uncaught');
return [songID,err,isSecureContext,typeof navigator.mediaDevices?.getUserMedia,typeof MediaRecorder,typeof indexedDB];
