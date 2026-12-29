const $ = (id) => document.getElementById(id),
  v = $('film'),
  root = document.documentElement;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const check = (ok, message) => {
  if (!ok) throw Error(window.songID + ' ' + message);
};
const until = async (test, label) => {
  for (let i = 0; i < 35 && !test(); i++) await wait(25);
  check(test(), label);
};
const key = 'wk.test.appearance';
const relevant = (k) => /^xianpai\./.test(k) && /appearance|theme|night|lastSong|\.practice\./i.test(k);
const saved = JSON.parse(sessionStorage.getItem(key)) || {
  phase: 0,
  initial: window.nativeAppearance,
  system: window.nativeSystemDark,
  songs: [window.songID, ...['canon', 'merry', 'hotel'].filter((id) => id !== window.songID)],
  values: Object.entries(localStorage).filter(([k]) => relevant(k)),
  positions: Object.entries(sessionStorage).filter(([k]) => k.startsWith('xianpai.position.')),
};
const modes = ['system', 'light', 'dark'];
const bridge = window.webkit?.messageHandlers?.simulateSystemDark;
const color = (dark) => (dark ? 'dark' : 'light');
function verify(mode, dark) {
  check(root.dataset.appearance === mode, 'expected ' + mode + ', got ' + root.dataset.appearance);
  check(root.dataset.theme === color(dark), 'expected ' + color(dark) + ', got ' + root.dataset.theme);
  check($('nightMode').getAttribute('aria-pressed') === String(dark), 'aria-pressed');
  check(!window.__webErrors.length, JSON.stringify(window.__webErrors));
}
function choose(mode) {
  $('appearance').click();
  check(
    modes.every((id) => $('theme-' + id)?.getClientRects().length),
    'appearance menu',
  );
  $('theme-' + mode).click();
  if (!$('pop').hidden) $('closePopup').click();
}
async function simulate(dark, mode = 'system') {
  bridge.postMessage(dark);
  await wait(55);
  const actual = mode === 'system' ? dark : mode === 'dark';
  await until(() => root.dataset.theme === color(actual), 'system signal ' + dark + ' in ' + mode);
  verify(mode, actual);
}
let switching = false;
try {
  check(bridge && typeof window.nativeSystemDark === 'boolean', 'missing WK system bridge');
  check(window.songID === saved.songs[saved.phase], 'song switch');
  const expected = [saved.initial, 'dark', 'system'][saved.phase];
  check(
    modes.includes(expected) && window.nativeAppearance === expected,
    'native choice ' + window.nativeAppearance,
  );
  verify(expected, expected === 'system' ? window.nativeSystemDark : expected === 'dark');

  if (saved.phase === 0) {
    choose('system');
    await simulate(false);
    v.muted = true;
    v.currentTime = 12;
    await Promise.race([v.play(), wait(750)]);
    await until(() => !v.paused && v.currentTime > 12.1, 'start playback');
    const before = v.currentTime,
      rate = v.playbackRate,
      start = performance.now();
    await simulate(true);
    await until(() => v.currentTime > before + 0.03, 'video did not advance');
    check(v === $('film') && !v.paused && v.playbackRate === rate, 'playback interrupted');
    check(v.currentTime - before < ((performance.now() - start) * rate) / 1000 + 0.15, 'unexpected seek');

    $('edit').click();
    await until(() => $('modal').open && v.paused && !v.seeking, 'open editor');
    const field = document.querySelector('.levelFields input:enabled'),
      position = v.currentTime;
    check(field, 'editable note');
    const draft = field.value === '37' ? '38' : '37';
    field.value = draft;
    field.dispatchEvent(new Event('input', { bubbles: true }));
    await simulate(false);
    check($('modal').open && field.isConnected && field.value === draft, 'unsaved edit lost');
    check(v.paused && Math.abs(v.currentTime - position) < 0.01, 'paused position changed');
    $('closePopup').click();
    await until(() => !$('saveFret'), 'dismiss draft');

    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'N', bubbles: true }));
    verify('dark', true);
    choose('system');
    verify('system', false);
    await simulate(true);
    $('nightMode').click();
    verify('light', false);
    choose('dark');
    await simulate(false, 'dark');
  } else if (saved.phase === 1) {
    check(!window.nativeSystemDark, 'system light not carried over');
    choose('light');
    await simulate(true, 'light');
    choose('system');
    verify('system', true);
  } else {
    check(window.nativeSystemDark, 'system dark not carried over');
    await simulate(false);
    return {
      songs: saved.songs,
      manual: true,
      system: true,
      playback: true,
      editor: true,
      restored: saved.initial,
    };
  }
  saved.phase++;
  sessionStorage.setItem(key, JSON.stringify(saved));
  switching = true;
  return 'switch:' + saved.songs[saved.phase];
} finally {
  if (!switching) {
    sessionStorage.removeItem(key);
    for (const song of saved.songs) sessionStorage.removeItem('xianpai.position.' + song);
    for (const [k, value] of saved.positions) sessionStorage.setItem(k, value);
    try {
      if ($('modal').open) $('modal').close();
      if (!$('pop').hidden) $('closePopup')?.click();
      if (modes.includes(saved.initial) && root.dataset.appearance !== saved.initial) choose(saved.initial);
      if (bridge) await simulate(saved.system, saved.initial);
    } finally {
      for (const k of Object.keys(localStorage).filter(relevant))
        if (!saved.values.some(([old]) => old === k)) localStorage.removeItem(k);
      for (const [k, value] of saved.values)
        if (localStorage.getItem(k) !== value) localStorage.setItem(k, value);
    }
  }
}
