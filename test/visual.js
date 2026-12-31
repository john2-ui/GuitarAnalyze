const $=id=>document.getElementById(id),v=$('film'),click=id=>$(id).click(),wait=ms=>new Promise(r=>setTimeout(r,ms));
v.muted=true;
click('jump');$('jumpNo').value=isHotel?17:isMerry?25:106;$('go').requestSubmit();
document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));
$('camera').value='both';$('camera').dispatchEvent(new Event('change'));
await wait(300);click('layoutMode');if(isMerry)click('both');$('leadNotes').value=2;$('leadNotes').dispatchEvent(new Event('change'));click('closePopup');
if(!isMerry)click('chordMode');click('melody');click('loop');await wait(480);
if(__webErrors.length)throw Error(__webErrors);
return ['head','moviebar','readout','studio','sheet','loopLabel','loop','seekbar'].map(id=>[id,$(id).scrollWidth-$(id).clientWidth,$(id).scrollHeight-$(id).clientHeight]).filter(z=>z[1]>1||z[2]>1);
