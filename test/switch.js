const $=id=>document.getElementById(id),v=$('film'),wait=ms=>new Promise(r=>setTimeout(r,ms)),check=(b,t)=>{if(!b)throw Error(t)};
const jump=async n=>{$('jump').click();$('jumpNo').value=n;$('go').requestSubmit();await wait(200)};
const s=sessionStorage,x=+s.stage||0;
v.muted=true;
check(!window.__webErrors.length,window.__webErrors);
if(x===0&&!window.isHotel)return 'switch:hotel';
if(x===0){
 await jump(113);
 check(Math.abs(v.currentTime-369.812)<.01,'jump');
 $('loop').click();
 s.stage='1';return 'switch:canon'
}
if(x===1){
 check(!window.isHotel,'switch 1');
 await jump(10);
 check($('handGuide').textContent.includes('无名指')&&$('handGuide').textContent.includes('小指'),'canon hand');
 s.stage='2';return 'switch:hotel'
}
if(x===2){
 check(window.isHotel&&$('barNo').textContent==='113'&&$('loop').classList.contains('on'),'song state');
 $('loop').click();
 v.muted=true;await jump(65);
 document.body.dispatchEvent(new KeyboardEvent('keydown',{key:']',bubbles:true}));
 await wait(120);
 document.body.dispatchEvent(new KeyboardEvent('keydown',{key:']',bubbles:true}));
 await wait(120);
 check($('handGuide').textContent.includes('19 品'),'AH: '+$('handGuide').textContent);
 check(document.querySelectorAll('.hotelNote').length===2324,'digit count');
 check(document.querySelectorAll('.articulation').length===139,'technique count');
 return {songs:'Hotel-Canon-Hotel',time:v.currentTime,checked:true,hand:$('handGuide').textContent,errors:window.__webErrors};
}
throw Error('invalid state');
