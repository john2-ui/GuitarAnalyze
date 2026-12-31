// Run once per song in the isolated test web view.
const $ = id => document.getElementById(id);
const v = $('film'), song = window.songID;
const piece = window.isMerry ? MERRY : window.isHotel ? HOTEL : CANON;
const check = (ok,msg) => { if (!ok) throw Error(song + ': ' + msg); };
const wait = ms => new Promise(r => setTimeout(r,ms));
const until = async (predicate,label) => {
  for (let i=0; i<180 && !predicate(); i++) await wait(20);
  check(predicate(),label);
};
const key = key => document.body.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
const box = el => el.getBoundingClientRect();
const seeked = () => until(() => !v.seeking && v.readyState>=2, 'video seek');
const on = id => $(id).getAttribute('aria-pressed') === 'true';
const all = selector => [...document.querySelectorAll(selector)];
const names = n => all('.measure[data-n="'+n+'"] .chordLabel').map(el=>el.textContent).join(' ');
const notation = id => { $('melodyOptions').click(); $(id).click(); };
v.muted = true;
await until(() => v.readyState>=2 && $('barNo').textContent,'ready');
if (document.body.classList.contains('compactVideo')) $('showVideo').click();
if (on('melody')) $('melody').click();
if (song === 'hotel') check(!on('chordMode'), 'off by default');
if (on('chordMode')) key('c');
await wait(140);
check(!all('.chordLabel').length, 'off');
$('chordMode').click();
const count = all('.chordLabel').length;
check(count>piece.bars.length-20 && !all('.melodyNote').length, 'chords alone');
check(JSON.parse(localStorage.getItem('xianpai.studyView.v1')).chords,'saved setting');
for (const b of piece.bars) {
  let prev = -1;
  for (const chord of b.chords) {
    check(chord.local>prev && chord.local>=0 && chord.local<b.beats, 'change outside bar '+b.n);
    check(chord.el.title.includes('构成音') && chord.tones.every(t=>t.pc>=0 && t.pc<12), 'tones '+b.n);
    prev = chord.local;
  }
}
if (song==='hotel') {
  check(names(1)==='Bm' && names(3)==='A Asus4 A' && names(6)==='D D/F♯ D','intro');
  check(piece.bars[17].chords[1].el.title.includes('F♯  A♯  C♯  E'),'dominant spelling');
} else if (song==='merry') {
  check(!names(1) && !names(122) && names(9)==='Em','solo and rests');
  check(piece.bars[8].chords[0].el.title.includes('按 Em 指型'),'capo');
} else {
  check(names(6)==='C/E' && names(64)==='Gsus4 G' && !names(186),'inversion and ending');
}
const layout = () => {
  const head = $('sheet').firstElementChild;
  check(head.scrollWidth <= $('sheet').clientWidth+1, 'toolbar '+head.scrollWidth+'/'+$('sheet').clientWidth);
  for (const btn of head.querySelectorAll('button')) if (btn.clientWidth)
    check(btn.scrollWidth <= btn.clientWidth+2, 'button clipped '+btn.id);
  check(all('.chordLabel').length === count, 'missing changes');
  for (const line of all('.line')) {
    const right = new Map();
    let bottom = -Infinity;
    for (const el of line.querySelectorAll('.chordLabel')) {
      const b = el.parentElement;
      const r=box(el);
      const top=Math.round(r.top);
      check(r.top>=box(b.querySelector('.mLabel')).bottom-1, 'number collision '+b.dataset.n);
      check(!right.has(top) || r.left>=right.get(top), 'chord overlap '+b.dataset.n);
      check(r.left>=box(b).left-1 && r.right<=box(b).right+1,'chord outside bar '+b.dataset.n);
      right.set(top,r.right);
      bottom=Math.max(bottom,r.bottom);
    }
    for (const note of line.querySelectorAll('.melodyNote'))
      check(box(note).top>=bottom, 'melody overlaps chord '+note.dataset.tick);
  }
};
layout();
notation('noteNames');
layout();
check(all('.melodyNote').some(n=>n.title.includes('和弦内音')) &&
  all('.melodyNote').some(n=>n.title.includes('和弦外音')), 'melody comparison');
for (let i=0; i<3; i++) $('smaller').click();
layout();
const [bar,beat] = {hotel:[3,3],canon:[64,2.5],merry:[64,3]}[song];
const change = piece.bars[bar-1].el.querySelector('.chordLabel[data-beat="'+beat+'"]');
change.scrollIntoView({block:'center',behavior:'instant'});
const r=box(change);
const pt={clientX:r.left+r.width/2,clientY:r.top+r.height/2,bubbles:true,button:0};
check(document.elementFromPoint(pt.clientX,pt.clientY)===change,'chord occluded');
change.dispatchEvent(new PointerEvent('pointerdown',pt));
change.dispatchEvent(new PointerEvent('pointerup',pt));
await seeked();
check(change.classList.contains('sounding') && all('.chordLabel.sounding').length===1,'seek to change');
key('ArrowLeft'); await seeked();
check(!change.classList.contains('sounding') && all('.chordLabel.sounding').length===1,'previous harmony');
const sounding=new Promise((resolve,reject)=>{
  const observer=new MutationObserver(()=>{
    if(change.classList.contains('sounding')){
      clearTimeout(timeout);observer.disconnect();resolve();
    }
  });
  const timeout=setTimeout(()=>{observer.disconnect();reject(Error('missed change at '+v.currentTime));},7000);
  observer.observe(change,{attributes:true,attributeFilter:['class']});
});
v.playbackRate=1;await v.play();
await sounding;
v.pause(); await seeked();
const pos=v.currentTime;
notation('noteDegrees');
layout();
const old = document.documentElement.style.getPropertyValue('--left');
document.documentElement.style.setProperty('--left','calc(100% - 420px)');
await wait(160); layout();
document.documentElement.style.setProperty('--left',old);
await wait(160);
for (let i=0; i<8; i++) $('larger').click();
layout();
$('scale').click();
for (const id of ['revOff','revOn']) { $('revision').click(); $(id).click(); await wait(80); layout(); }
key('c');
check(!all('.chordLabel').length && all('.melodyNote').length>300,'melody alone');
check(!all('.melodyNote').some(n=>n.title.includes('和弦内音')),'stale harmony');
key('c');
check(v.paused && Math.abs(v.currentTime-pos)<0.04, 'position changed');
if (song!=='merry') notation('noteNames');
if (song==='hotel') { $('nightMode').click(); $('hideVideo').click(); }
if (song==='canon') $('hideVideo').click();
if (song!=='merry') key('Home');
await seeked(); await wait(180); layout();
check(!window.__webErrors?.length, 'web errors');
return {song, count, bar, beat, passed:true};
