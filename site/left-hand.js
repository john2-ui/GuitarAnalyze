// Left hand: 1 index, 2 middle, 3 ring, 4 little, 5 thumb.
// Positions refer to the tab, not to a camera-based tracking system.
'use strict';
(() => {
  const pressed = (x) => Number.isInteger(x) && x > 0;
  const labels = ['', '食指', '中指', '无名指', '小指', '拇指'];
  const limit = (n) => Math.max(1, Math.min(4, n));
  // Expected grips in the recurring shapes. A grip is a preference, not a
  // forced assignment: sustained and user-selected fingers have priority.
  function hotelHand(e, s, f, grip) {
    const n = e.b.n,
      beat = e.q % 4;
    const pos = e.base || grip.base;
    if (e.tech === 'NH') return 1;
    // Common fingerings for this arrangement. s=0 is the high E string.
    if (pos === 7 && [1, 17, 25, 41, 49, 65, 73, 81, 97, 121].includes(n)) {
      if (f === 7) return 1;
      if (f === 8) return 2;
      if (f === 9) return s === 3 ? 4 : 3;
      if (f === 10) return 4;
    }
    if ([2, 18, 26, 42, 50, 66, 74, 82, 88, 90, 98, 104].includes(n) && pos === 6) {
      if (f === 9) return 4;
      if (f === 8) return 3;
      if (f === 7) return 2;
      if (f <= 6) return 1;
    }
    if ([3, 19, 27, 43, 51, 67, 75].includes(n)) {
      if (f === 5) return 1;
      if (f === 6) return 2;
      if (f === 7) return s >= 2 ? 3 : 4;
    }
    if (n === 4 || ([20, 28, 44, 52, 68, 76].includes(n) && beat < 1.92)) {
      if (f === 4) return 1;
      if (f === 5) return 2;
      if (f === 6) return 3;
      if (f === 7) return 4;
    }
    if (n === 11 && f === 5 && s === 5) return 4;
    if (n === 11 && f === 4 && s === 4) return 3;
    if (n === 11 && f === 2) return 1;
    if (n === 9 || n === 36 || n === 60) {
      if (f === 2 && s === 4) return 1;
      if (f === 4 && s === 2) return 3;
      if (f === 3 && s === 1) return 2;
    }
    if ([33, 37, 57, 61].includes(n) && beat < 3) {
      if (s === 5 && f === 3) return 2;
      if (s === 4 && f === 2) return 1;
      if (s === 1 && f === 3) return 3;
      if (s === 0 && f === 3) return 4;
    }
    if ([21, 29, 45, 53, 69, 77].includes(n)) {
      if (s === 5 && f === 3) return 2;
      if (s === 1 && f === 3) return 3;
      if (s === 0 && f === 2) return 1;
    }
    if ([6, 14, 22, 30, 46, 54, 62, 70, 78].includes(n) && pos <= 3) {
      if (f === 2 && s === 2) return 1;
      if (f === 2 && s === 0) return 2;
      if (f === 3 && s === 1) return 3;
    }
    if ([8, 10, 16, 24, 32, 35, 40, 48, 56, 59, 64, 72, 80, 90, 98].includes(n) && pos <= 3) {
      if (f === 2) return s === 3 && grip.has('0/0') ? 3 : 1;
      if (f === 3 && s === 2) return 2;
      if (f === 4 && s === 3) return 4;
      if (f === 4 && s === 4) return 3;
    }
    if (n >= 105 && n <= 120) {
      const section = (n - 105) % 8;
      if (section === 0) return f === 14 ? 1 : f === 15 ? 2 : 3;
      if (section === 1) return f === 12 ? 1 : f === 14 ? (s === 5 ? 2 : 3) : 4;
      if (section === 2) return f === 12 ? 1 : s === 2 ? 3 : 4;
      if (section === 3) return f === 10 || f === 15 ? 1 : f === 12 ? 2 : s === 2 ? 3 : 4;
      if (section === 4) return f === 10 ? 1 : s === 2 ? 3 : 4;
      if (section === 5) return f === 10 ? 1 : f === 11 ? 2 : s === 2 ? 1 : 3;
      if (section === 6) return limit(f - 6);
      if (section === 7) return f === 9 ? 1 : f === 10 ? 2 : f === 11 ? (s === 1 ? 3 : 2) : 4;
    }
    if (pos <= 2 && f <= 4) return limit(f);
    return limit(f - pos + 1);
  }
  function preferred(e, s, f, grip) {
    const contact = window.Grips?.preferred(e, s, f);
    if (contact) return contact;
    const ref = window.isMerry ? null : window.isHotel ? window.HOTEL : window.CANON;
    const finger = !e.original && ref?.left?.[e.tick]?.[s];
    if (finger && f === e.f[s]) return finger;
    if (window.isMerry) {
      if (e.tech === 'NH') return 1;
      if (e.b.n === 222) return s <= 2 ? 3 : s === 3 ? 1 : 2;
      if (e.b.n <= 3 && f >= 4) return limit(f - 3);
      if (f === 1 && s === 5) return 5;
      if (f <= 3 && (!e.base || e.base <= 1)) return f;
      return limit(f - (e.base || grip.base) + 1);
    }
    if (window.isHotel) return hotelHand(e, s, f, grip);
    const n = e.b.n,
      beat = e.q % 4;
    if (f > 10) return limit(f - grip.base + 1);
    if (n === 28 || n === 36 || n === 44) {
      if (s === 3 && f === 2) return 1;
      if (s === 0 && f === 3) return 2;
      if (s === 2 && (f === 4 || f === 5)) return 3;
      if (s === 0 && f === 5) return 4;
    }
    if (n === 31) {
      if (s === 3 && f === 3) return 1;
      if (f === 5) return s === 4 ? 3 : 4;
    }
    // Fifth-position F shape; ring takes the bass, little finger plays the melody.
    if (n >= 117 && n <= 119 && f >= 5) {
      if (f === 8 && s === 4) return 3;
      return limit(f - 4);
    }
    if (n === 120 && beat < 2 && f >= 7) return s === 4 && f === 10 ? 3 : limit(f - 6);
    if (n === 132 && f >= 7) return limit(f - 4);
    if (n === 133 && f >= 5) return limit(f - 4);
    if (n === 134 && f >= 4) return limit(f - (beat < 1 ? 4 : 3));
    if ([138, 146, 154, 162].includes(n)) {
      if (f === 3 && s === 5 && beat < 2) return 1;
      if (f === 5 && s === 2) return 3;
      if (f === 5 && s === 0) return 4;
      if (f === 3 && s === 0) return beat < 1 ? 4 : 2;
      if (f === 4 && s === 2) return 3;
    }
    if (f >= 5 && grip.base > 1) return limit(f - grip.base + 1);
    if (f === 1 && s === 5) return 5; // Thumb-over F in the opening and its reprises.
    if (f === 2 && s === 2 && grip.has('3/2') && grip.has('1/1') && !grip.has('5/1')) return 3;
    if (f === 3) {
      if (s === 5 || s === 4) return 3;
      if (s === 3 && [18, 24, 26, 34, 42].includes(n)) return 2;
      if (s === 3 && (grip.has('5/3') || grip.has('4/3'))) return 4;
      if (s === 1 && (grip.has('5/3') || grip.has('4/3') || grip.has('2/3') || grip.has('3/3'))) return 4;
      if (s === 0 && (grip.has('4/3') || grip.has('5/3'))) return 4;
    }
    if ((n === 169 || n === 177) && grip.has('1/5')) {
      if (f === 2) return 1;
      if (f === 3) return 2;
    }
    if (n === 184 && grip.has('2/4') && f === 3) return s === 5 ? 2 : s === 0 ? 4 : 3;
    return limit(f);
  }

  // The index may cover several strings at a single fret. An intervening
  // open or lower pitched fret rules out a barre across that span.
  function compatible(active, digits, s, d) {
    if (d === 5 && s !== 5) return false;
    for (let j = 0; j < 6; j++)
      if (digits[j] === d && j !== s) {
        const partial = window.isMerry && d === 3 && j <= 2 && s <= 2;
        if ((d !== 1 && !partial) || active[j] !== active[s]) return false;
        for (let k = Math.min(s, j) + 1; k < Math.max(s, j); k++) {
          if ((Number.isInteger(active[k]) && active[k] < active[s]) || (partial && active[k] !== active[s]))
            return false;
        }
      }
    return true;
  }
  function choose(e, active, held, forced, grip, prior) {
    let best = null,
      cost = Infinity;
    const used = Array(6).fill(0),
      order = [];
    for (let s = 5; s >= 0; s--) if (pressed(active[s])) order.push(s);
    const pref = order.map((s) => {
      // A slide has one moving finger. The arrival is not a fresh grip.
      const source = window.isMerry
        ? window.MERRY.slideEnds?.[e.tick]
        : window.isHotel && window.HOTEL.links?.[e.tick]?.[s] === 's'
          ? e.tick - 240
          : null;
      if (source != null && prior[s]?.tick === source && prior[s].d) return prior[s].d;
      return preferred(e, s, active[s], grip);
    });
    function visit(i, score) {
      if (score >= cost) return;
      if (i === order.length) {
        best = used.slice();
        cost = score;
        return;
      }
      const s = order[i],
        f = active[s];
      const lock = held[s] || forced?.[s];
      const options = lock ? [lock] : s === 5 ? [1, 2, 3, 4, 5] : [1, 2, 3, 4];
      for (const d of options) {
        if (!compatible(active, used, s, d)) continue;
        let penalty = 0;
        if (!lock) {
          penalty = d === pref[i] ? 0 : 4 + Math.abs(d - pref[i]) * 1.7;
          if (d === 5 && pref[i] !== 5) penalty += 10;
          // Keep a repeated melody or bass on its previous finger.
          if (prior[s] && prior[s].f === f && prior[s].d !== d && e.q - prior[s].q <= 1.1) penalty += 3;
        }
        for (let j = 0; j < i; j++) {
          const u = order[j],
            du = used[u];
          if (d === 5 || du === 5) continue;
          if (d === du) penalty += 0.4;
          if ((active[u] - f) * (du - d) < 0) penalty += 13;
          if (active[u] === f && du > d && !(u === 5 && s === 3)) penalty += 2;
          if (Math.abs(active[u] - f) > Math.abs(du - d) + 1) penalty += 2;
        }
        used[s] = d;
        visit(i + 1, score + penalty);
        used[s] = 0;
      }
    }
    visit(0, 0);
    return best;
  }
  function plan(events, getFrets, length, manual) {
    const byBar = new Map();
    for (const e of events) {
      if (!byBar.has(e.b.n)) byBar.set(e.b.n, new Set());
      const grip = byBar.get(e.b.n);
      getFrets(e).forEach((f, s) => {
        if (pressed(f)) grip.add(s + '/' + f);
      });
    }
    for (const grip of byBar.values()) grip.base = Math.min(18, ...Array.from(grip, (k) => +k.split('/')[1]));
    const prior = Array(6).fill(null),
      result = {},
      conflicts = [];
    for (const e of events) {
      const notes = getFrets(e),
        active = notes.slice(),
        held = Array(6).fill(0);
      prior.forEach((prev, s) => {
        if (prev && prev.end > e.tick && notes[s] === null) {
          active[s] = prev.f;
          held[s] = prev.d;
        }
      });
      const grip = byBar.get(e.b.n);
      let digits = choose(e, active, held, manual[e.tick], grip, prior);
      if (!digits) {
        conflicts.push(e.tick);
        digits = choose(e, active, held, null, grip, prior) || Array(6).fill(0);
      }
      result[e.tick] = notes.map((f, s) => (pressed(f) ? digits[s] : 0));
      notes.forEach((f, s) => {
        if (f !== null)
          prior[s] = { f, d: result[e.tick][s], tick: e.tick, q: e.q, end: e.tick + length(e, s) };
      });
    }
    return { digits: result, conflicts };
  }
  window.LeftHand = { labels, plan, pressed };
})();
