const v = document.getElementById('film'),
  button = document.getElementById('nightMode');
const dark = () => !!document.querySelector('html[data-theme="dark"]');
const check = (ok, label) => {
  if (!ok) throw Error(window.songID + ' ' + label);
};
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const key = 'wk.test.night',
  stage = JSON.parse(sessionStorage.getItem(key));
const relevant = (k) => /^xianpai\./.test(k) && /theme|night|lastSong|\.practice\./i.test(k);
const saved = stage || {
  initial: dark(),
  initialMode: document.documentElement.dataset.appearance,
  from: window.songID,
  to: window.isHotel ? 'canon' : 'hotel',
  values: Object.entries(localStorage).filter(([k]) => relevant(k)),
  positions: Object.entries(sessionStorage).filter(([k]) => k.startsWith('xianpai.position.')),
};
function verify(expected) {
  check(dark() === expected, 'html theme');
  check(button?.getAttribute('aria-pressed') === String(expected), 'aria-pressed');
  check(!window.__webErrors.length, JSON.stringify(window.__webErrors));
}
async function toggle(paused) {
  const expected = !dark(),
    t = v.currentTime,
    start = performance.now();
  button.click();
  await wait(paused ? 35 : 150);
  for (let i = 0; !paused && v.currentTime === t && i < 10; i++) await wait(40);
  verify(expected);
  check(v === document.getElementById('film') && v.paused === paused, 'playback state');
  const delta = v.currentTime - t;
  check(
    paused
      ? Math.abs(delta) < 0.01
      : delta > 0 && delta < ((performance.now() - start) * v.playbackRate) / 1000 + 0.12,
    'time change ' + delta,
  );
}
let switching = false;
try {
  if (!stage) {
    verify(saved.initial);
    v.muted = true;
    v.pause();
    v.currentTime = 12;
    await wait(100);
    check(Math.abs(v.currentTime - 12) < 0.1, 'seek');
    await toggle(true);
    await Promise.race([v.play(), wait(850)]);
    for (let i = 0; v.currentTime < 12.12 && i < 24; i++) await wait(40);
    check(!v.paused && v.currentTime > 12, 'play timeout');
    await toggle(false);
    v.pause();
    if (!dark()) await toggle(true);
    sessionStorage.setItem(key, JSON.stringify(saved));
    switching = true;
    return 'switch:' + saved.to;
  }
  check(window.songID === saved.to, 'switch to ' + saved.to);
  verify(true);
  if (!saved.initial) await toggle(true);
  verify(saved.initial);
  return { from: saved.from, to: window.songID, restoredDark: dark(), checked: true };
} finally {
  if (!switching) {
    sessionStorage.removeItem(key);
    sessionStorage.removeItem('xianpai.position.' + saved.from);
    for (const [k, value] of saved.positions) sessionStorage.setItem(k, value);
    if (document.documentElement.dataset.appearance !== saved.initialMode)
      window.appearanceSettings.choose(saved.initialMode);
    for (const k of Object.keys(localStorage).filter(relevant))
      if (!saved.values.some(([old]) => old === k)) localStorage.removeItem(k);
    for (const [k, value] of saved.values)
      if (localStorage.getItem(k) !== value) localStorage.setItem(k, value);
  }
}
