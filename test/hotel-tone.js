const v=document.getElementById('film'),$=id=>document.getElementById(id),nap=ms=>new Promise(r=>setTimeout(r,ms));
v.muted=true;
const jump=async n=>{$('jump').click();$('jumpNo').value=n;$('go').requestSubmit();await nap(150)};
await jump(68);
$('edit').click();
let heard=[];
const schedule=window.GuitarSynth.prototype.schedule;
window.GuitarSynth.prototype.schedule=function(...r){heard=this.overrides[257280].slice();return schedule.apply(this,r)};
$('previewFret').click();await nap(100);
if(heard[1]!==78||heard[3]!==40)throw Error('harmonic mismatch '+heard);
$('closePopup').click();
await jump(122);$('align').click();$('offset').value=1000;$('offset').dispatchEvent(new Event('input'));await nap(110);if(v.currentTime>399)throw Error('calibration');
$('resetSync').click();if(!$('pop').hidden)$('closePopup').click();
await jump(88);
$('align').click();$('offset').value=200;$('offset').dispatchEvent(new Event('input'));await nap(80);
$('later').click();await nap(100);$('pinBeat').click();
if(!$('adjustments').textContent.startsWith('1 '))throw Error('offset plus calibration failed');
$('resetSync').click();$('closePopup').click();await nap(120);
const rects=Array.from(document.querySelectorAll('.hotelNote')).map(el=>[+el.dataset.string,+el.dataset.tick,el.getBoundingClientRect(),el.textContent]);
let colls=0;
for(let i=0;i<rects.length;i++){
 const [s,t,r]=rects[i];
 for(let j=i+1;j<rects.length;j++){
  const [s1,t1,r1]=rects[j];
  if(t1-t>1700)break;
  if(s1===s&&Math.abs(r.y-r1.y)<2&&r.right>r1.x+1)colls++;
 }
}
return {heard,colls,count:rects.length,errors:window.__webErrors};
