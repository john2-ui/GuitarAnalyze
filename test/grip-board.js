// Native WebKit test. Sessions run with separate application data.
const $ = (id) => document.getElementById(id),
  v = $('film'),
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
v.muted = true;
const s = songID;
const fail = (label) => {
  throw Error(
    [
      s,
      label,
      $('posText').textContent,
      v.currentTime,
      $('handGuide').textContent,
      $('pickGuide').textContent,
    ].join(' / '),
  );
};
const check = (ok, label) => {
  if (!ok) fail(label);
};
const stage = +(sessionStorage.getItem('gripStage') || 0),
  songs = ['hotel', 'canon', 'merry', 'hotel'];
if (s !== songs[stage]) return 'switch:' + songs[stage];
const jump = async (n) => {
  $('jump').click();
  $('jumpNo').value = n;
  $('go').requestSubmit();
  await sleep(100);
};
const step = async (n = 1, key = ']') => {
  for (let i = 0; i < n; i++) document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  await sleep(95);
};
const dots = () => Array.from(document.querySelectorAll('#board .fingerDot'), (el) => el.dataset);
const picks = () => Array.from(document.querySelectorAll('#board .pickDot'), (el) => +el.dataset.string);
const has = (str, f, d, on) =>
  dots().some((a) => +a.string === str && +a.fret === f && +a.finger === d && (a.state === 'active') === on);
const bar = () => document.querySelector('#board .barre')?.dataset.fret;
const focus = (str, f, d) => has(str, f, d, true) && dots().filter((a) => a.state === 'active').length === 1;
const checkIntro = () => {
  check(dots().length === 6 && bar() === '7', 'six contacts');
  check(focus(4, 9, 4) && has(6, 7, 1, false) && has(5, 9, 3, false), 'held fingers');
  check(picks().join() === '4', 'only fourth string plucked');
};
if (stage === 0) {
  await jump(1);
  check(
    focus(6, 7, 1) && has(4, 9, 4, false) && has(5, 9, 3, false) && picks().join() === '6',
    'ready on downbeat',
  );
  await step();
  checkIntro();
  const level = $('levelName').textContent;
  $('handMode').click();
  check(!dots().length && !bar() && $('gripKey').hidden && picks().join() === '4', 'hide');
  $('handMode').click();
  checkIntro();
  check(level === $('levelName').textContent, 'velocity');
  $('pickMode').click();
  check(!picks().length && dots().length === 6, 'independent toggles');
  $('pickMode').click();
  await step();
  check(focus(3, 7, 1) && has(4, 9, 4, false), 'next');
  await step(1, '[');
  checkIntro();
  await step(7);
  check(focus(3, 9, 4) && !dots().some((a) => a.string === '4' && a.fret === '9'), 'move little finger');
  await jump(2);
  check(focus(5, 9, 4) && !has(1, 9, 4, false), 'no anticipation');
  await step(3);
  check(focus(1, 9, 4) && !has(5, 9, 4, false), 'little finger moved');
  await jump(5);
  await step();
  check(picks().join() === '3' && dots().length === 4 && !dots().some((a) => a.string === '4'), 'open G');
  await jump(65);
  await step(2);
  check(bar() === '7' && $('handGuide').textContent.includes('19 品'), 'AH with barre');
  await jump(97);
  check(!bar() && $('handGuide').textContent.includes('自然泛音'), 'natural harmonics');
  await jump(122);
  check(!picks().length && dots().length === 6 && !dots().some((a) => a.state === 'active'), 'sustain');
} else if (stage === 1) {
  await jump(1);
  check(has(4, 2, 2, false) && !picks().includes(4), 'C');
  await jump(10);
  check(has(5, 2, 2, false) && has(6, 3, 3, true) && has(2, 3, 4, true), 'G');
  await jump(18);
  check(!dots().some((a) => a.string === '4'), 'keep open');
  await step();
  check(focus(4, 3, 2) && !has(5, 2, 2, false), 'move middle finger');
  await jump(25);
  check(has(4, 2, 2, false), 'C ready');
  await step();
  check(has(4, 2, 2, true), 'C active');
  await jump(117);
  check(bar() === '5' && has(2, 6, 2, false), 'small barre');
  await jump(186);
  check(dots().length === 1 && has(2, 1, 1, false) && !picks().length, 'no repeat on tie');
} else if (stage === 2) {
  await jump(1);
  check(focus(3, 4, 1) && !has(3, 5, 2, false), 'no early upper finger');
  await step();
  check(focus(3, 5, 2) && has(3, 4, 1, false), 'lower held behind upper');
  await jump(2);
  check(focus(4, 7, 4) && has(3, 4, 1, false), 'two fingers');
  await step();
  check(focus(3, 4, 1) && has(4, 7, 4, false), 'switch highlight');
  await jump(6);
  await step(2);
  check(focus(4, 5, 3) && $('pickGuide').textContent.includes('滑音免拨'), 'same slide finger');
  await jump(73);
  check(bar() === '2' && dots().length === 6, 'F sharp');
  await jump(125);
  await step();
  check(has(4, 2, 2, false), '7/8');
  await jump(223);
  check(!picks().length && bar() === '4', 'ring across barline');
  await jump(224);
  check(!picks().length && !dots().length && !bar() && $('pickGuide').textContent.includes('休止'), 'rest');
} else {
  await jump(1);
  await step();
  checkIntro();
  $('edit').click();
  check($('str4').value === '' && $('str3').value === '9', 'grip not in score');
  $('finger3').value = '3';
  $('finger3').dispatchEvent(new Event('change'));
  $('saveFret').click();
  await sleep(140);
  check(focus(4, 9, 3) && !has(5, 9, 3, false), 'user finger priority');
  $('edit').click();
  $('autoFingers').click();
  $('saveFret').click();
  await sleep(120);
  checkIntro();
  v.currentTime = 2.265;
  await sleep(180);
  checkIntro();
  sessionStorage.removeItem('gripStage');
  check(!window.__webErrors.length, 'no web errors');
  return {
    pass: true,
    strings: dots().length,
    left: $('handGuide').textContent,
    right: $('pickGuide').textContent,
  };
}
check(!window.__webErrors.length, 'no web errors');
sessionStorage.setItem('gripStage', String(stage + 1));
return 'switch:' + songs[stage + 1];
