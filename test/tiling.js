// Validate real WebKit layout and hit targets. The native runner checks the AX frame.
const $=id=>document.getElementById(id);
if(typeof waitForTiles!=='undefined' && waitForTiles) {
  await new Promise((resolve,reject)=>{
    const ready=()=>{
      if(innerWidth!==800 || innerHeight!==600)return;
      removeEventListener('resize',ready);clearTimeout(timer);resolve();
    };
    const timer=setTimeout(()=>reject(Error('AX resize timeout')),15000);
    addEventListener('resize',ready);ready();
  });
}
const check=(ok,why)=>{if(!ok)throw Error(innerWidth+'×'+innerHeight+' '+why)};
const wait=()=>new Promise(done=>setTimeout(done,130));
function hit(id){
  const el=$(id),r=el.getBoundingClientRect(),target=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
  check(r.width>5 && r.height>8 && r.left>=0 && r.right<=innerWidth+1 && el.contains(target),id+' not reachable '+JSON.stringify(r)+' '+target?.id);
  return el;
}
function controls(){
  for(const id of ['library','source','tools','layoutMode','saved','align','nightMode','appearance','help','jump',
    'chordMode','melody','melodyOptions','revision','follow','smaller','scale','larger','play','rate',
    'loop','setLoop','metro','setMetro','mix'])hit(id);
  for(const el of document.querySelectorAll('body,#head,.sheethead,.controls,#studio,.boardhead,#readout,#moviebar')){
    // #edit and #mix extend their hit padding into the adjacent gutter.
    const limit=el.matches('.boardhead,.controls')?8:2;
    check(el.scrollWidth<=el.clientWidth+limit,(el.id||el.className||'body')+' horizontal overflow '+(el.scrollWidth-el.clientWidth));
  }
  check($('paper').clientHeight>35 && document.querySelector('.measure.active'),'no score');
  const paper=$('paper').getBoundingClientRect();
  const strings=document.querySelector('.measure.active').parentElement.querySelectorAll('.tune');
  for(const label of strings){
    const r=label.getBoundingClientRect();
    check(r.top+r.height/2>=paper.top && r.top+r.height/2<=paper.bottom,'current strings offscreen');
  }
}
$('film').muted=true;
hit('jump').click();
$('jumpNo').value=isHotel?17:isMerry?222:186;
$('go').requestSubmit();
await wait();
hit('loop').click();
controls();
for(const id of ['rewind10','forward10','camera','hideVideo','expand'])hit(id);
hit('library').click();
for(const id of ['hotel','merry','canon']){
  $('play-'+id).scrollIntoView({block:'nearest',behavior:'instant'});
  hit('play-'+id);
}
hit('library').click();
hit('revision').click();
hit('closePopup').click();
const pos=$('barNo').textContent;
$('hideVideo').click();
await wait();
controls();
hit('showVideo').click();
await wait();
controls();
check($('barNo').textContent===pos && $('loop').classList.contains('on'),'lost practice position');
if(isHotel && innerWidth>=630 && innerWidth<980 && innerWidth<=innerHeight){
  const height=$('paper').clientHeight;
  hit('jump').click();$('jumpNo').value=65;$('go').requestSubmit();
  for(let i=0;i<2;i++) document.body.dispatchEvent(new KeyboardEvent('keydown',{key:']',bubbles:true}));
  await wait();
  check($('handGuide').textContent.includes('19 品'),'missing harmonic');
  check($('paper').clientHeight===height,'harmonic moved score '+height+' to '+$('paper').clientHeight);
}
check($('board').offsetHeight>45 && $('screen').offsetHeight>55,'missing hands or video');
check(!__webErrors.length,JSON.stringify(__webErrors));
return [songID,innerWidth,innerHeight,'studio scroll', $('studio').scrollHeight-$('studio').clientHeight];
