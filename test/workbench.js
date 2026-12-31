const $=id=>document.getElementById(id),click=id=>$(id).click(), wait=ms=>new Promise(r=>setTimeout(r,ms));
const ok=(b,msg)=>{if(!b)throw Error(msg+' '+JSON.stringify(__webErrors))};
const change=(id,x)=>{$(id).value=x;$(id).dispatchEvent(new Event('change'));};
ok($('barNo').textContent,'startup');$('film').muted=true;
click('tools');ok($('lab').open,'tools');
if(isHotel){
 ok($('hitCount').textContent.includes('161'),'count '+$('hitCount').textContent);
 change('skillPick','m');change('skillString','2');click('slapSix');
 ok($('hitCount').textContent.includes('82'),'filter');
 click('runQueue');await wait(420);ok(!$('practiceStrip').hidden && $('film').playbackRate===.5,'queue');
 click('queueNext');ok($('barNo').textContent==='21','next');click('stopQueue');ok($('film').playbackRate===1,'restore');
 click('tools');
}
click('tool-moves');ok(document.querySelector('.motion animateTransform'),'moves');click('freezeMove');click('nextMove');
click('tool-book');$('labNote').value='<test>';click('flagNote');ok(document.querySelector('.labMark')&&!document.querySelector('test'),'note');
click('passNote');ok(!$('reviewQueue'),'mastered');click('tool-focus');click('heat');click('focusSelection');
ok(document.querySelectorAll('.line:not([hidden])').length===1,'focus');
click('unfocus');ok(document.querySelectorAll('.difficulty').length>110,'heat');
ok(!__webErrors.length,'unknown');ok($('head').scrollWidth<=innerWidth+1,'overflow');
return [songID,'tools OK'];
