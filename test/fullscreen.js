const $=id=>document.getElementById(id);
const ok=(v,msg)=>{if(!v)throw Error(msg);};
const clickTarget=id=>{
  const el=$(id),r=el.getBoundingClientRect();
  const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
  ok(r.width>0 && r.height>0 && r.y>=0 && r.bottom<=innerHeight && el.contains(hit),id+' unavailable');
  return el;
};
$('film').muted=true;
ok($('head').getBoundingClientRect().top===0,'header offset');
for(const id of ['source','tools','layoutMode','nightMode','revision','jump','play'])clickTarget(id);
clickTarget('library').click();
for(const id of ['canon','hotel','merry'])clickTarget('play-'+id);
clickTarget('library').click();
ok(!__webErrors.length,JSON.stringify(__webErrors));
const order=['merry','canon','hotel','merry','merry','canon','hotel','merry'];
const current=Number(sessionStorage.fullScreenStep||0);
ok(songID===order[current],'wrong piece '+songID);
if(songID==='canon'){
  clickTarget('jump').click();
  $('jumpNo').value='186';
  $('go').requestSubmit();
  await new Promise(done=>setTimeout(done,130));
  for(const [button,label] of [['revOff','原谱'],['revOn','修订谱']]){
    clickTarget('revision').click();
    clickTarget(button).click();
    await new Promise(done=>setTimeout(done,120));
    ok($('revision').textContent.includes(label)&&$('barNo').textContent==='186','revision at final measure');
  }
}
ok(!__webErrors.length,JSON.stringify(__webErrors));
sessionStorage.fullScreenStep=String(current+1);
if(current===3||current===7)return 'cycle complete';
return 'switch:'+order[current+1];
