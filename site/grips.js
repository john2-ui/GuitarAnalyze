// A contact is a physical position, never a new onset. Coordinates in the
// score are zero-based. The authored cues use string numbers 1 (high) to 6.
'use strict';
(() => {
  const library = new Map();
  for (const [song, rows] of Object.entries(window.GRIP_CUES || {})) {
    const bars = new Map();
    for (const row of rows) {
      if (!bars.has(row.bar)) bars.set(row.bar, []);
      bars.get(row.bar).push(row);
    }
    library.set(song, bars);
  }
  const start = (b) => b.start ?? (b.n - 1) * 4;
  const local = (e) => e.q - start(e.b);
  const lookup = (rows, t) => rows && rows.find((r) => t >= r.from - 1e-6 && t < r.to - 1e-6);
  const harmonic = (e) => e.tech === 'NH' || e.tech === 'AH';
  function preferred(e, s, f) {
    if (e.original || e.tech === 'NH' || f !== e.f[s]) return 0;
    const song = window.songID || (window.isMerry ? 'merry' : window.isHotel ? 'hotel' : 'canon');
    const row = lookup(library.get(song)?.get(e.b.n), local(e));
    return row?.shape.find(([str, fret]) => str === s + 1 && fret === f)?.[2] || 0;
  }
  // Include open strings and thumb constraints. Check intervening strings
  // even when the open string was added AFTER two ends of a barre.
  function fits(points, strict = false) {
    const down = points.filter((a) => a.d);
    if (!down.length) return true;
    const frets = down.map((a) => a.f);
    if (Math.max(...frets) - Math.min(...frets) > 4) return false;
    for (const a of down) {
      if (a.d === 5 && a.s !== 5) return false;
      for (const b of down) {
        if (a === b) continue;
        if (a.d === b.d) {
          if (a.f !== b.f || (a.d !== 1 && !(a.d === 3 && Math.max(a.s, b.s) <= 2))) return false;
          if (points.some((c) => c.s > a.s && c.s < b.s && (c.f === 'X' || c.f < a.f))) return false;
        } else if (strict && a.d < b.d && b.d < 5 && (a.f > b.f || b.f - a.f > b.d - a.d + 1)) return false;
      }
    }
    return true;
  }
  // Stop at a change of grip. Never turn an upcoming hammer, slide or
  // sounded open string into a new finger. Nearby strings may form a chord.
  function neighbors(rows, i, actual) {
    const cur = rows[i];
    if (cur.block) return [];
    const occupied = actual.slice();
    const extra = [];
    for (const dir of [-1, 1]) {
      let prev = cur;
      for (let j = i + dir; rows[j]; j += dir) {
        const r = rows[j];
        if (
          r.e.b !== cur.e.b ||
          r.block ||
          Math.abs(r.e.q - cur.e.q) > 2 ||
          (dir > 0 ? r.e.tick - prev.end : prev.e.tick - r.end) > 100 ||
          (dir > 0 ? r : prev).linked
        )
          break;
        const add = [];
        let change = false;
        for (const a of r.notes) {
          const old = occupied.find((p) => p.s === a.s);
          if (old && (old.f !== a.f || old.d !== a.d)) {
            change = true;
            break;
          }
          if (!old) add.push(a);
        }
        if (change || !fits([...occupied, ...add], true)) break;
        occupied.push(...add);
        for (const a of add) if (a.d) extra.push({ ...a, state: dir > 0 ? 'ready' : 'held' });
        prev = r;
      }
    }
    return extra;
  }
  // Keep a lower finger behind a higher fret on a repeated two-note figure,
  // or prepare a pull-off. A slide (one moving fingertip) is excluded.
  function anchors(rows, i, points) {
    const r = rows[i],
      prev = rows[i - 1],
      next = rows[i + 1];
    if (r.block || !next || r.e.b !== next.e.b || next.block || next.e.tick - r.end > 100) return [];
    const base = [];
    for (const a of r.notes) {
      if (!a.d || r.right[a.s] === 's') continue;
      const target = next.notes.find((p) => p.s === a.s && p.d && p.f < a.f && p.d < a.d);
      if (!target || next.right[a.s] === 's') continue;
      const repeats =
        prev?.e.b === r.e.b &&
        !prev.block &&
        prev.notes.some((p) => p.s === a.s && p.f === target.f && p.d === target.d);
      if (!repeats && next.right[a.s] !== 'l') continue;
      if (points.some((p) => p.d === target.d) || !fits([...points, ...base, target], true)) continue;
      base.push({ ...target, state: repeats ? 'held' : 'ready' });
    }
    return base;
  }
  // A barre can continue under a fretted melody. Show one label per
  // effective fret plus the bar itself, never a second attack underneath.
  function addCue(cue, actual) {
    const fingers = cue.shape.slice();
    const extra = [];
    if (cue.barre) {
      const [f, low, high, d] = cue.barre;
      for (let s = low; s >= high; s--) if (!fingers.some(([str]) => str === s)) fingers.push([s, f, d]);
    }
    for (const [str, f, d] of fingers) {
      const s = str - 1;
      if (actual.some((a) => a.s === s)) continue;
      const a = { s, f, d, state: 'grip' };
      if (fits([...actual, ...extra, a])) extra.push(a);
    }
    let barre = null;
    if (cue.barre) {
      const [f, low, high, d] = cue.barre;
      const points = [...actual, ...extra];
      // At the edge of the grip a slapped string may be lifted briefly.
      const ends = points.filter((a) => a.d === d && a.f === f && a.s + 1 <= low && a.s + 1 >= high);
      const clear = (str) => !points.some((a) => a.s === str - 1 && !(a.f > f || (a.f === f && a.d === d)));
      let lo = low,
        hi = high;
      while (lo > hi && !clear(lo)) lo--;
      while (hi < lo && !clear(hi)) hi++;
      if (
        ends.length &&
        lo > hi &&
        points.every((a) => (a.d !== d || a.f === f) && (a.s + 1 < hi || a.s + 1 > lo || clear(a.s + 1)))
      )
        barre = [f, lo, hi, d];
    }
    return { extra, barre };
  }
  // Index by absolute quarter position, including measures with no onsets.
  function phasesFor(e, until, score, bars) {
    const times = new Map();
    for (let b = e.b; b && start(b) < until; b = score?.[b.n]) {
      const set = !e.original && bars?.get(b.n);
      const offset = start(b),
        first = Math.max(e.q, offset);
      const add = (q) => times.set(q, { at: q, reviewed: !!set, match: lookup(set, q - offset) });
      add(first);
      if (set)
        for (const c of set)
          for (const t of [c.from, c.to]) {
            const q = offset + t;
            if (q > first && q < until && q < b.end) add(q);
          }
    }
    return [...times.values()].sort((a, b) => a.at - b.at);
  }
  // Resolve every phase once, including changes between notes. Playback,
  // backward steps, loop restarts and direct seeks all query the same table.
  function plan(events, frets, length, digits, picks, song, edits = {}, manual = {}, score) {
    const bars = library.get(song);
    const changed = new Set();
    for (const e of events)
      if (edits[e.tick] || manual[e.tick]?.some(Boolean)) {
        const cue = lookup(bars?.get(e.b.n), local(e));
        if (cue) changed.add(cue);
      }
    const rows = events.map((e) => {
      const notes = [],
        right = picks[e.tick];
      frets(e).forEach((f, s) => {
        if (f !== null)
          notes.push({ s, f, d: digits[e.tick][s], end: e.tick + length(e, s), custom: !!manual[e.tick]?.[s] });
      });
      return {
        e,
        notes,
        right,
        block: harmonic(e) || e.tech === 'B' || !notes.length || notes.some((a) => a.f === 'X'),
        linked: right.some((d) => ['s', 'h', 'l', 'n'].includes(d)),
        end: Math.max(e.tick + 100, ...notes.map((a) => a.end)),
      };
    });
    let previous = [];
    const table = new Map();
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i],
        e = r.e;
      previous = previous.filter((a) => a.end > e.tick && !r.notes.some((b) => b.s === a.s));
      const actual = [...r.notes, ...previous];
      const until = rows[i + 1]?.e.q ?? Infinity;
      const phases = phasesFor(e, until, score, bars).map(({ at, reviewed, match }) => {
        const carry = at >= e.b.end;
        const live = carry ? actual.filter((a) => a.end > at * 960) : actual;
        const cue = changed.has(match) ? null : match;
        let extra = [],
          barre = null;
        if (e.tech !== 'NH' && live.length) {
          if (cue) ({ extra, barre } = addCue(cue, live));
          else if (!carry && (!reviewed || changed.has(match))) extra = neighbors(rows, i, live);
          else if (carry && !reviewed && !e.original) {
            // An unwritten final bar may keep a ringing barre, never resurrect released strings.
            const last = lookup(bars?.get(e.b.n), local(e));
            if (
              last?.barre &&
              !changed.has(last) &&
              last.shape.every(([s, f, d]) => live.some((a) => a.s === s - 1 && a.f === f && a.d === d))
            )
              barre = last.barre;
          }
        }
        const under = carry
          ? []
          : anchors(rows, i, [...live, ...extra]).filter((a) => !barre || a.d !== barre[3]);
        return { at, extra, barre, under, note: cue?.note || '' };
      });
      table.set(e.tick, phases);
      previous = actual;
    }
    return (e, q) => {
      const phases = table.get(e.tick);
      let n = phases.length - 1;
      while (n > 0 && phases[n].at > q + 0.0001) n--;
      return phases[n];
    };
  }
  window.Grips = { plan, preferred };
})();
