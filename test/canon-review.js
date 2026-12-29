const $ = (id) => document.getElementById(id),
  v = $('film'),
  sleep = (ms) => new Promise((res) => setTimeout(res, ms)),
  check = (ok, label) => {
    if (!ok) throw Error(label + ' @ ' + v.currentTime + ' ' + left() + ' / ' + right());
  };
const jump = async (n) => {
  $('jump').click();
  $('jumpNo').value = n;
  $('go').requestSubmit();
  await sleep(180);
};
const key = async (key, n = 1) => {
  for (let i = 0; i < n; i++) {
    document.body.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key }));
    await sleep(65);
  }
  await sleep(90);
};
const left = () => $('handGuide').textContent,
  right = () => $('pickGuide').textContent,
  at = (t) => Math.abs(v.currentTime - t) < 0.015;
v.muted = true;
await sleep(170);
check(document.querySelectorAll('.hotelNote').length === 1832, 'digits');
for (const n of [5, 7]) {
  await jump(n);
  check(left().includes('4弦3品无名指') && left().includes('6弦1品拇指') && right().includes('4弦食指'), 'F');
}
await jump(146);
check(left().includes('3弦4品中指') && left().includes('6弦3品拇指'), 'high G');
await jump(38);
check(left().includes('低音先响'), 'roll');
await jump(106);
$('revision').click();
$('revOff').click();
await sleep(140);
check(!document.querySelector('.revisedNote'), 'original');
await key(']', 2);
check(at(CANON.timeline.find(([q]) => Math.round(q * 960) === 403840)[1]), 'triplet');
$('revision').click();
$('revOn').click();
await sleep(180);
await jump(106);
await key(']', 2);
check(at(203.056), '16ths');
await key(']');
check(at(203.148), 'beat2');
await key(']', 2);
check(
  at(203.574) && left().includes('1弦1品食指') && left().includes('3弦2品中指') && right().includes('击弦免拨'),
  'hammer',
);
check(!window.__webErrors.length, JSON.stringify(window.__webErrors));
return { time: v.currentTime, left: left(), right: right(), pass: true };
