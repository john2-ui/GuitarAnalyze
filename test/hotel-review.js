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
check(document.querySelectorAll('.hotelNote').length === 2324, 'digits');
await jump(92);
check(left().includes('2弦12品无名指'), 'high B');
await jump(118);
await key('[');
check(at(385.212) && right().includes('5弦拇指'), 'A2');
await jump(52);
await key(']', 8);
check(right().includes('滑音免拨') && left().includes('1弦3品小指'), 'slide');
await jump(97);
check(right().includes('1、2弦食指上扫弦'), 'NH');
await jump(71);
await key(']', 2);
for (const t of [235.676, 236.304, 236.944]) {
  check(
    at(t) &&
      left().includes('食指轻触第 12 品') &&
      right().includes('2弦中指拨') &&
      right().includes('1弦无名指拨'),
    'double AH',
  );
  if (t < 236.9) {
    await key(']');
    check(!left().includes('人工泛音') && right().includes('3弦中指'), 'ordinary G');
    await key(']');
  }
}
check(!window.__webErrors.length, JSON.stringify(window.__webErrors));
return { time: v.currentTime, left: left(), right: right(), pass: true };
