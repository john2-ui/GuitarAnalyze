const $=id=>document.getElementById(id);
if(!$('film').paused || $('barNo').textContent!=='2' || !$('metro').classList.contains('on') || !$('loop').classList.contains('on') || __webErrors.length)throw Error('resume '+$('posText').textContent+__webErrors);
return 'paused and restored';
