const $=id=>document.getElementById(id),v=$('film'),sleep=ms=>new Promise(res=>setTimeout(res,ms)),assert=(ok,label)=>{if(!ok)throw Error('stage '+stage+' '+label)};
const jump=async n=>{$('jump').click();$('jumpNo').value=n;$('go').requestSubmit();await sleep(130)};
const store=sessionStorage,stage=+store.triple||0;
v.muted=true;
assert(!window.__webErrors.length,JSON.stringify(window.__webErrors));
if(!stage&&!isMerry)return 'switch:merry';
if(stage===0){
 await jump(1);$('edit').click();
 $('pick2').value='m';$('pick2').dispatchEvent(new Event('change'));
 $('force2').value='38';$('force2').dispatchEvent(new Event('input'));
 $('saveFret').click();await sleep(120);
 assert($('pickGuide').textContent.includes('3弦中指pp'),'manual');
 $('loop').click();store.triple=1;return 'switch:canon';
}
if(stage===1){
 assert(songID==='canon','Canon');
 await jump(10);
 const s=$('pickGuide').textContent;
 for(const key of ['6弦拇指','4弦食指','3弦中指','2弦无名指'])assert(s.includes(key),s);
 assert(!$('loop').classList.contains('on'),'loop isolation');
 $('edit').click();$('pick3').value='i';$('pick2').value='i';$('pick2').dispatchEvent(new Event('change'));
 assert($('saveFret').disabled,'duplicate');$('closePopup').click();
 store.triple=2;return 'switch:hotel';
}
if(stage===2){
 assert(isHotel,'Hotel');
 await jump(65);for(let i=0;i<2;i++){document.body.dispatchEvent(new KeyboardEvent('keydown',{bubbles:true,key:']'}));await sleep(75)}
 assert($('pickGuide').textContent.includes('食指触弦'),'harmonic '+$('pickGuide').textContent);
 store.triple=3;return 'switch:merry';
}
assert(stage===3&&isMerry&&$('loop').classList.contains('on'),'loop resume');
assert($('pickGuide').textContent.includes('3弦中指pp'),'hand resume');
$('loop').click();$('edit').click();$('autoPicks').click();$('autoLevel').click();$('saveFret').click();await sleep(100);
assert(!$('pickGuide').textContent.includes('自定'),'return to auto');
await jump(222);$('edit').click();await sleep(160);
return {switched:'merry canon hotel merry',errors:window.__webErrors,editOverflow:$('modal').scrollHeight-$('modal').clientHeight,width:$('modal').clientWidth,saveBottom:$('saveFret').getBoundingClientRect().bottom,screen:innerHeight};
