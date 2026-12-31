// Run once per song. Exercise the actual DOM handlers and the local video clock.
const $ = (id) => document.getElementById(id), v = $('film');
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
// Hidden WebKit windows can coalesce timer callbacks to one second.
// Use media events for precise jumps, especially the short 7/8 beats.
const until = async (test, label) => {
  if(test())return;
  await new Promise((resolve,reject)=>{
    const names=['loadedmetadata','seeked','playing','timeupdate','pause'];
    const finish=()=>{
      clearTimeout(timeout);clearInterval(timer);
      for(const name of names)v.removeEventListener(name,poll);
    };
    const poll=()=>{
      if(!test())return;
      finish();
      // Dispatch the next keyboard gesture after WebKit has left its media callback.
      const channel=new MessageChannel();
      channel.port1.onmessage=()=>{channel.port1.close();channel.port2.close();resolve();};
      channel.port2.postMessage(1);
    };
    const timer=setInterval(poll,20);
    const timeout=setTimeout(()=>{finish();reject(Error('Timeout: '+label+JSON.stringify([v.currentTime,v.paused,v.seeking,cur(),$('precise').textContent,__webErrors])));},20000);
    for(const name of names)v.addEventListener(name,poll);
    poll();
  });
};
const check = (ok, label) => { if (!ok) throw Error(label + ' — ' + $('posText').textContent); };
const key = (name, shiftKey = false) => document.body.dispatchEvent(
  new KeyboardEvent('keydown', { key: name, shiftKey, bubbles: true, cancelable: true }),
);
// A decoder can finish an intermediate seek while the last frame is queued.
const settled = () => {
  const [m,s]=$('precise').textContent.split(':').map(Number);
  return !v.seeking && Math.abs(v.currentTime-m*60-s)<.045;
};
const cur = () => +document.querySelector('.measure.active .beatMarks .hit')?.textContent;
const cycle = $('cycle');
const edges = () => [parseFloat(cycle.style.left), parseFloat(cycle.style.left) + parseFloat(cycle.style.width)];
const same = (a,b) => Math.abs(a-b) < 0.0002;
const point = (element) => {
  const r = element.getBoundingClientRect();
  return [r.left + r.width / 2, r.top + r.height / 2];
};
const send = (el, type, x, y) => el.dispatchEvent(new PointerEvent(type, {
  pointerId: 8, pointerType: 'mouse', bubbles: true, button: 0, clientX: x, clientY: y,
}));
const grip = (host, edge) => document.querySelector(host + ' .loopGrip[data-edge="' + edge + '"]');
function move(host, edge, target, cancel = false) {
  const g = grip(host,edge), [x,y] = point(g);
  const hit = document.elementFromPoint(x,y);
  check(hit === g, 'grip obscured ' + host + ' ' + edge + ' at ' + x + ',' + y + ' by ' + hit?.className);
  const [dx,dy] = typeof target === 'number' ? [x+target,y] : target;
  send(hit, 'pointerdown', x,y);
  send(document, 'pointermove', dx,dy);
  check(!document.querySelector('.loopHint').hidden, 'missing drag preview');
  if (cancel) key('Escape');
  send(document, 'pointerup', dx,dy);
  check(document.querySelector('.loopHint').hidden, 'drag not finished');
  check($('loop').getAttribute('aria-pressed') === 'true', 'loop unexpectedly disabled');
}
v.muted = true;
await until(() => v.readyState >= 1 && $('barNo').textContent, 'metadata');
const bar = window.isMerry ? 125 : 3;
const piece = window.isMerry ? MERRY : window.isHotel ? HOTEL : CANON;
const b = piece.bars[bar - 1], nb = piece.bars[bar];
const mark = (m,n) => point(m.el.querySelectorAll('.beatMarks span')[n-1]);
$('jump').click();
$('jumpNo').value = bar;
$('go').requestSubmit();
await until(() => !v.seeking && +$('barNo').textContent === bar, 'jump');
key('ArrowRight'); key('ArrowRight');
await until(() => settled() && cur() === 3, 'beat 3');
const origin = v.currentTime;
v.playbackRate = 0.5;
await v.play();
await new Promise((resolve,reject)=>{
  const timeout=setTimeout(()=>reject(Error('video not advancing')),6000);
  const frame=()=>{if(v.currentTime>=origin+.045){clearTimeout(timeout);resolve();}else v.requestVideoFrameCallback(frame);};
  v.requestVideoFrameCallback(frame);
});
const beforeLeft=[origin,v.currentTime,v.paused,v.seeking,cur(),$('precise').textContent];
key('ArrowLeft');
check(cur() === 2 && !v.paused && v.currentTime < origin - 0.04, 'back during playback '+JSON.stringify([beforeLeft,v.currentTime,v.paused,v.seeking,cur(),$('precise').textContent]));
await until(() => settled(), 'left seek');
key('ArrowLeft');
check(cur() === 1,'second left');
key('ArrowLeft');
check(+$('barNo').textContent === bar - 1,'previous measure');
key('ArrowRight');
check(cur() === 1 && +$('barNo').textContent === bar,'next measure');
v.pause();
await until(() => settled(), 'crossing bar');
$('loop').click();
await wait(100);
const initial = edges();
move('#lines',0,mark(b,2));
const first = edges();
check(first[0]>initial[0] && same(first[1],initial[1]) && v.paused,'left grip');
move('#lines',1,mark(b,3));
const narrow = edges();
check(same(first[0],narrow[0]) && narrow[1]<first[1] && narrow[1]>narrow[0],'right grip');
move('#cycle',1,25,true);
check(same(edges()[1],narrow[1]),'cancel');
move('#cycle',1,25);
const wide = edges();
check(wide[1]>narrow[1] && same(wide[0],narrow[0]),'waveform end');
move('#cycle',0,60);
check(edges()[0]<wide[1] && same(edges()[1],wide[1]),'do not cross');
move('#cycle',0,-12);
check(edges()[0]<wide[1] && same(edges()[1],wide[1]),'waveform start');
$('setLoop').click();
$('clearLoop').click();
$('jump').click();
$('jumpNo').value = bar;
$('go').requestSubmit();
await until(() => !v.seeking && +$('barNo').textContent === bar, 'reset for playback');
$('setLoop').click();
$('oneBar').click();
await until(() => !v.paused && !v.seeking, 'play loop');
b.el.scrollIntoView({block:'start',behavior:'instant'});
move('#lines',1,mark(nb,2));
await until(() => !v.paused && !v.seeking, 'resume after resize');
check(+$('barNo').textContent === bar && document.querySelector('.loopband.b').parentElement === nb.el,'cross-bar resize');
v.pause();
check(!window.__webErrors?.length, 'web errors');
return {song:window.songID, bar, beats:b.num, range:edges(), passed:true};
