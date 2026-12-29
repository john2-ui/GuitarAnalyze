'use strict';
(() => {
  // Preserve the chosen mode separately from the color currently on screen.
  const native = typeof window.nativeAppearance === 'string';
  let choice = window.nativeAppearance;
  if (!native) {
    try {
      choice =
        localStorage.getItem('xianpai.appearance') ??
        (localStorage.getItem('xianpai.night') === 'true' ? 'dark' : 'light');
    } catch {}
  }
  const appearance = document.documentElement.dataset;
  appearance.appearance = ['light', 'dark', 'system'].includes(choice) ? choice : 'light';
  const scheme = window.matchMedia('(prefers-color-scheme: dark)');
  const systemDark = () => (native ? window.nativeSystemDark : scheme.matches);
  function refresh() {
    const mode = appearance.appearance;
    const theme = mode === 'system' ? (systemDark() ? 'dark' : 'light') : mode;
    const changed = appearance.theme !== theme;
    if (changed) document.documentElement.classList.add('theme-switching');
    appearance.theme = theme;
    // This script runs before the first paint. Subsequent updates also refresh
    // the live button, open popover and cached waveform in app.js.
    window.dispatchEvent(
      new CustomEvent('xianpai-appearance', { detail: { changed, systemDark: systemDark() } }),
    );
    document.documentElement.classList.remove('theme-switching');
  }
  if (native) window.addEventListener('xianpai-system-appearance', refresh);
  else scheme.addEventListener('change', refresh);
  window.appearanceSettings = {
    systemDark,
    choose(mode) {
      if (!['system', 'light', 'dark'].includes(mode)) return;
      appearance.appearance = mode;
      refresh();
      if (native) window.webkit.messageHandlers.appearance.postMessage(mode);
      else localStorage.setItem('xianpai.appearance', mode);
    },
  };
  refresh();
  const choices = ['hotel', 'canon', 'merry'];
  let key;
  try {
    key = localStorage.getItem('xianpai.lastSong');
  } catch {}
  const param = new URLSearchParams(location.search).get('song');
  if (choices.includes(param)) key = param;
  window.songID = choices.includes(key) ? key : 'merry';
  window.isHotel = window.songID === 'hotel';
  window.isMerry = window.songID === 'merry';
})();
