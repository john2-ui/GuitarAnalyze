// Fingering is a practice suggestion. Infer a complete phrase, then backtrack
// so that both the preceding stroke and the following attack affect a choice.
'use strict';
(() => {
  const labels = {
    p: '拇指',
    i: '食指',
    m: '中指',
    a: '无名指',
    d: '食指下扫弦',
    u: '食指上扫弦',
    b: '拇指下扫弦',
    x: '拇指拍弦',
    c: '食指闷扫',
    h: '击弦免拨',
    l: '勾弦免拨',
    s: '滑音免拨',
    f: '食指触弦、无名指拨',
    g: '食指触弦、中指拨',

    r: '拇指顺拨',
    n: '不重拨',
  };
  const tags = {
    p: '拇',
    i: '食',
    m: '中',
    a: '无',
    d: '食↓',
    u: '食↑',
    b: '拇↓',
    x: '拇拍',
    c: '食闷',
    h: '击',
    l: '勾',
    s: '滑',
    f: '无',
    g: '中',
    r: '拇',
    n: '—',
  };
  const pick = ['p', 'i', 'm', 'a'],
    normal = ['a', 'm', 'i', 'p', 'p', 'p'];
  function stroke(e, prev, f, last, manual, song) {
    const n = e.b.n,
      str = [],
      mutes = [],
      all = [];
    const fixed = Array(6).fill('');
    for (let s = 5; s >= 0; s--) {
      if (f[s] === null) continue;
      all.push(s);
      if (f[s] === 'X') {
        fixed[s] = 'x';
        mutes.push(s);
        continue;
      }
      if (e.tech === 'AH' && s <= 2) {
        fixed[s] = s === 1 && f[0] === 0 && f[1] === 0 ? 'g' : 'f';
        continue;
      }
      if (song === 'canon' && !e.original) {
        const link = window.CANON.links?.[e.tick]?.[s];
        if (link && f[s] === e.f[s]) {
          fixed[s] = link;
          continue;
        }
      }
      if (song === 'hotel' && e.tech === 'NH' && e.b.n === 97 && s < 2) {
        fixed[s] = 'u';
        continue;
      }
      if (song === 'hotel' && e.b.n === 71 && s === 2 && f[s] === 0 && [270000, 270720].includes(e.tick)) {
        fixed[s] = 'm';
        continue;
      }
      if (
        song === 'hotel' &&
        window.HOTEL.links?.[e.tick]?.[s] === 's' &&
        Number.isInteger(last?.[s]) &&
        last[s] > 0 &&
        f[s] > 0
      ) {
        fixed[s] = 's';
        continue;
      }
      if (
        song === 'merry' &&
        window.MERRY.slideEnds[e.tick] === prev?.tick &&
        prev &&
        Number.isInteger(last[s]) &&
        last[s] > 0 &&
        Number.isInteger(f[s]) &&
        f[s] > 0 &&
        (e.f[s] !== null || f.filter((x) => x !== null).length === 1)
      ) {
        fixed[s] = 's';
        continue;
      }
      if (song === 'merry' && window.MERRY.legato[e.tick]?.includes(s)) {
        fixed[s] = e.tech === 'P' || (!e.tech && Number(last?.[s]) > f[s]) ? 'l' : 'h';
        continue;
      }
      if (
        song === 'hotel' &&
        prev &&
        ['H', 'P'].includes(prev.tech) &&
        last &&
        Number.isInteger(last[s]) &&
        last[s] !== f[s] &&
        e.q - prev.q <= 0.6
      ) {
        fixed[s] = prev.tech === 'H' ? 'h' : 'l';
        continue;
      }
      if (
        song === 'hotel' &&
        prev &&
        prev.tech === 'sl.' &&
        window.HOTEL.links?.[e.tick]?.[s] === 's' &&
        last &&
        Number.isInteger(last[s]) &&
        last[s] !== f[s] &&
        e.q - prev.q <= 0.255 &&
        Number(f[s]) > 0 &&
        last[s] > 0 &&
        Math.abs(f[s] - last[s]) <= 2
      ) {
        fixed[s] = 's';
        continue;
      }
      str.push(s);
    }
    // If muted strings lie above a plucked bass, the thumb is on the bass.
    // Give the brushing motion to the index. Otherwise reserve the thumb.
    const brush = mutes.length > 0 && str.length > 0 && str[0] > Math.max(...mutes);
    if (brush) for (const s of mutes) fixed[s] = 'c';
    const beat = (e.q - e.b.start) / e.b.unit;
    const isTremolo = song === 'canon' && n >= 169 && n <= 184;
    const finger = manual[e.tick] || [];
    const choices = [];
    function take(row, cost = 0) {
      const slots = Array(4).fill(-1);
      let conflict = false;
      for (const s of all) {
        const id = finger[s] || row[s];
        row[s] = id;
        const slot = pick.indexOf(id);
        if (slot >= 0) {
          if (slots[slot] >= 0) conflict = true;
          slots[slot] = s;
        }
      }
      if ((row.includes('x') && slots[0] >= 0) || (row.includes('c') && slots[1] >= 0)) conflict = true;
      if (
        (row.includes('f') && (slots[1] >= 0 || slots[3] >= 0)) ||
        (row.includes('g') && (slots[1] >= 0 || slots[2] >= 0))
      )
        conflict = true;
      if (!conflict) choices.push({ row, slots, cost });
    }
    if (!str.length) take(fixed.slice());
    else if (isTremolo && str.length === 1) {
      const slot = Math.round(beat * 4) % 4;
      fixed[str[0]] = ['p', 'a', 'm', 'i'][slot];
      take(fixed.slice());
    } else if (
      str.length > 4 ||
      (song === 'hotel' && n === 121) ||
      (all.length >= 5 && mutes.length >= 1 && str.length >= 1)
    ) {
      const up = Math.round(beat * 4) % 2 === 1;
      for (const s of str) fixed[s] = up ? 'u' : song === 'merry' && !mutes.length ? 'b' : 'd';
      take(fixed.slice());
    } else {
      // A two-string bass pinch, or a thumb moving through adjacent bass strings.
      if (str.length === 2 && str[1] >= 3 && str[0] - str[1] === 1 && !mutes.length) {
        const row = fixed.slice();
        row[str[0]] = row[str[1]] = 'r';
        take(row, 1.45);
      }
      function enumerate(j, start, score) {
        if (j === str.length) {
          take(fixed.slice(), score);
          return;
        }
        const s = str[j],
          expected = normal[s];
        const bass = str.length >= 2 && j === 0 && s >= 3;
        for (let k = start; k <= 4 - str.length + j; k++) {
          const digit = pick[k];
          if (finger[s] && pick.includes(finger[s]) && finger[s] !== digit) continue;
          let add = Math.abs(k - pick.indexOf(expected)) * 1.85;
          if (bass && k !== 0) add += 10;
          if (s >= 4 && k > 0) add += 9;
          if (s <= 1 && k === 0) add += 10;
          if (s === 2 && k === 0) add += 3;
          if (s === 3 && k === 1) add -= 0.65;
          if (mutes.length && !brush && k === 0) add += 9;
          if (str.length === 1 && s === 0 && k === 2) add -= 0.55;
          if (str.length === 1 && s === 1 && k === 1) add -= 0.45;
          if (str.length === 1 && s === 2 && k === 2) add -= 0.45;
          // Ordinary three-note arpeggios in the high strings.
          if (song === 'hotel' && n >= 105 && n <= 120 && s <= 2 && k === 3 - s) add -= 8;
          if (song === 'canon' && [106, 107, 113].includes(n) && beat <= 1 && digit === expected) add -= 6;
          if (song === 'canon' && [30, 38, 46].includes(n) && beat === 0 && digit === expected) add -= 4;
          if (song === 'canon' && [118, 119].includes(n) && s < 3 && str.length >= 2 && digit === expected)
            add -= 6;
          if (song === 'hotel' && [38, 84, 92].includes(n) && str.length >= 2 && digit === expected) add -= 5;
          if (song === 'hotel' && n === 97 && beat === 0.75 && s >= 3 && k === 5 - s) add -= 10;
          if (song === 'hotel' && n === 82 && beat >= 3 && s === 2 && k === 2) add -= 7;
          if (song === 'hotel' && n === 82 && beat >= 3 && s === 3 && k === 1) add -= 7;
          if (song === 'merry' && n <= 3) {
            if (s === 2 && k === (Math.round(beat * 2) % 2 === 0 && n === 1 ? 1 : 2)) add -= 4;
            if (s === 3 && k === 1) add -= 3;
          }
          fixed[s] = digit;
          enumerate(j + 1, k + 1, score + add);
        }
      }
      enumerate(0, 0, 0);
    }
    if (!choices.length) {
      // Crossing fingers is allowed for a manual choice. Reserve them first.
      const row = fixed.slice(),
        used = new Set(finger.filter(Boolean));
      if (mutes.some((s) => (finger[s] || fixed[s]) === 'x')) used.add('p');
      if (mutes.some((s) => (finger[s] || fixed[s]) === 'c')) used.add('i');
      for (const s of str)
        if (!finger[s]) {
          let d = [normal[s], ...pick].find((k) => !used.has(k));
          row[s] = d || 'd';
          used.add(d);
        }
      take(row, 0);
    }
    return choices;
  }
  function transition(a, b, dt) {
    if (dt >= 0.43) return 0;
    const urgency = Math.max(0, (0.43 - dt) / 0.3);
    let price = 0;
    for (let i = 0; i < 4; i++) {
      const x = a.slots[i],
        y = b.slots[i];
      if (x < 0 || y < 0) continue;
      if (i === 0) {
        price += dt < 0.16 ? 0.8 : 0;
        continue;
      }
      price += urgency * (x === y ? 5.4 : 3.5);
    }
    return price;
  }
  function plan(events, get, manual, song, time) {
    let prev = null,
      last = null,
      back = [],
      active = [],
      conflicts = [];
    for (const e of events) {
      const f = get(e);
      let opts = stroke(e, prev, f, last, manual, song);
      if (!opts.length) {
        conflicts.push(e.tick);
        opts = stroke(e, prev, f, last, {}, song);
      }
      const dt = prev ? time(e.q) - time(prev.q) : 1;
      for (const b of opts) {
        let best = Infinity,
          idx = 0;
        for (let i = 0; i < active.length; i++) {
          const score = active[i].score + transition(active[i], b, dt);
          if (score < best) {
            best = score;
            idx = i;
          }
        }
        b.score = b.cost + (active.length ? best : 0);
        b.from = idx;
      }
      back.push(opts);
      active = opts;
      prev = e;
      last = f;
    }
    let idx = 0;
    active.forEach((c, i) => {
      if (c.score < active[idx].score) idx = i;
    });
    const digits = {};
    for (let i = back.length - 1; i >= 0; i--) {
      const step = back[i][idx];
      digits[events[i].tick] = step.row;
      idx = step.from;
    }
    return { digits, conflicts };
  }
  const steps = ['pp', 'p', 'mp', 'mf', 'f', 'ff'],
    words = ['很弱', '弱', '中弱', '中强', '强', '很强'];
  const tier = (v) => (v < 42 ? 0 : v < 58 ? 1 : v < 74 ? 2 : v < 90 ? 3 : v < 105 ? 4 : 5);
  const gain = (v) => 0.12 + 1.47 * Math.pow(v / 127, 1.35);
  window.RightHand = { plan, labels, tags, steps, words, tier, gain };
})();
