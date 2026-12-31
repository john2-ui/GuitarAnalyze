// Run in an isolated test web view, once per song.
const $ = id => document.getElementById(id);
const v = $('film'), song = window.songID;
const check = (ok,msg) => { if (!ok) throw Error(song + ': ' + msg); };
const wait = ms => new Promise(r => setTimeout(r,ms));
const until = async (predicate,label) => {
  for (let i=0; i<180 && !predicate(); i++) await wait(20);
  check(predicate(),label);
};
const key = key => document.body.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
const box = el => el.getBoundingClientRect();
const seeked = () => until(() => !v.seeking && v.readyState>=2, 'video seek');
const near = t => check(Math.abs(t-v.currentTime)<0.025, 'expected '+t+', got '+v.currentTime);
const button = id => $(id).getAttribute('aria-pressed') === 'true';
const list = () => Array.from(document.querySelectorAll('.melodyNote'));
const notation = id => { $('melodyOptions').click(); $(id).click(); };
v.muted = true;
await until(() => v.readyState>=2 && $('barNo').textContent,'ready');
if (document.body.classList.contains('compactVideo')) $('showVideo').click();
if (button('melody')) $('melody').click();
await wait(90);
check(!list().length, 'off');
const normal = box($('sheet')).width;
check($('moviebar').scrollWidth <= $('moviebar').clientWidth+10,'movie controls clipped');
$('forward10').click(); await seeked(); near(10);
key('k'); await seeked(); near(20);
key('j'); await seeked(); near(10);
$('rewind10').click(); await seeked(); near(0);
key('f'); $('bigNext').click(); await seeked(); near(10);
$('bigPrev').click(); await seeked(); near(0); key('Escape');
$('forward10').click(); await seeked();
key('.'); await seeked();
check(v.currentTime>10 && v.currentTime<10.06, 'frame advance');
await v.play();
$('forward10').click(); await seeked();
check(!v.paused && v.currentTime>=20 && v.currentTime<21,'playing seek');
const before=v.currentTime;
$('hideVideo').click();
await until(()=>v.currentTime>=before+.18 && box($('sheet')).width > normal+50,'collapsed playback');
const stopped = new Promise(resolve => v.addEventListener('pause',resolve,{once:true}));
v.pause();
await stopped;
await seeked();
await wait(120);
check(box($('screen')).width<=1 && box($('board')).height>85 && box($('paper')).height>170, 'compact layout');
check($('studio').scrollHeight <= $('studio').clientHeight + 2, 'board clipped');
check(box($('board')).right < box($('readout')).left, 'board overlaps readout');
const paused = v.currentTime;
key('v'); await wait(100); near(paused);
check(box($('sheet')).width === normal && box($('screen')).width>100,'restore');
notation('noteNames');
const names = list();
check(names.length>300 && names.every(n=>/^[A-G][♯♭]?\d$/.test(n.textContent)),'names');
const first = {hotel:'D4',canon:'E4',merry:'D4'}[song];
check(names[0].textContent===first,'first note '+names[0].textContent);
const pitchMap = new Map(names.map(n=>[n.dataset.tick,n.textContent]));
for (const el of document.querySelectorAll('.melodyFret')) {
  check(/^\d+$/.test(el.textContent) && pitchMap.has(el.dataset.tick), 'percussion or tie');
}
const checkLayout = () => {
  const head = $('sheet').firstElementChild;
  check(head.scrollWidth <= $('sheet').clientWidth+1,'header overflow');
  for (const btn of head.querySelectorAll('button')) if (btn.clientWidth)
    check(btn.scrollWidth <= btn.clientWidth+2, 'button clipped '+btn.id);
  const prev = new Map();
  for (const el of list()) {
    const r=box(el);
    const lane = Math.round(r.top);
    if (prev.has(lane)) check(r.left>=prev.get(lane),
      'overlap at '+el.dataset.tick);
    check(r.top >= box(el.parentElement.querySelector('.mLabel')).bottom - 1,'number collision');
    prev.set(lane,r.right);
  }
};
checkLayout();
for (let n=0; n<3; n++) $('smaller').click();
checkLayout();
check($('scale').textContent==='70%','70%');
const firstNote=list()[0], rect=box(firstNote);
const pt={clientX:rect.x+rect.width/2,clientY:rect.y+rect.height/2,bubbles:true,button:0};
firstNote.scrollIntoView({block:'center',behavior:'instant'});
pt.clientY=box(firstNote).top+rect.height/2;
check(document.elementFromPoint(pt.clientX,pt.clientY)===firstNote,'label occluded');
firstNote.dispatchEvent(new PointerEvent('pointerdown',pt));
firstNote.dispatchEvent(new PointerEvent('pointerup',pt));
await seeked();
check(firstNote.classList.contains('sounding'),'note selection');
const selectedTime=v.currentTime;
notation('noteDegrees');
check(list().length===names.length && list()[0].textContent==={hotel:'1',canon:'3',merry:'3'}[song],'degrees');
checkLayout();
const prevSplit = document.documentElement.style.getPropertyValue('--left');
document.documentElement.style.setProperty('--left','calc(100% - 420px)');
await wait(130);
checkLayout();
document.documentElement.style.setProperty('--left','33%');
await wait(130);
check($('moviebar').scrollWidth <= $('moviebar').clientWidth+10, 'narrow video bar');
check($('hideVideo').scrollWidth <= $('hideVideo').clientWidth+1, 'narrow hide button');
document.documentElement.style.setProperty('--left',prevSplit);
await wait(130);
for (let n=0; n<8; n++) $('larger').click();
checkLayout();
$('scale').click();
if (song==='merry') {
  check(Melody.reference(song,123)==='1=E♭' && Melody.reference(song,184)==='1=G','key change');
  check(document.querySelectorAll('.keyChange').length>=5,'modulations');
}
if (song==='hotel') check(Melody.describe(70,62).name==='A♯4','leading tone');
key('t'); check(!list().length,'hide melody'); key('t');
check(!v.seeking && v.paused,'toggle paused'); near(selectedTime);
key('Home'); await seeked();
if (song==='hotel') { notation('noteNames'); $('nightMode').click(); }
if (song!=='merry') $('hideVideo').click();
if (song==='merry') { $('jump').click(); $('jumpNo').value=125; $('go').requestSubmit(); await seeked(); }
await wait(180);
checkLayout();
check(!window.__webErrors?.length, 'web errors');
return {song, notes:names.length, width:box($('sheet')).width, height:box($('paper')).height, passed:true};
