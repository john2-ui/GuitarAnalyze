// Run in the source directory with node test/audit-grips.cjs
'use strict';
const assert = require('node:assert/strict'),
  path = require('node:path');
global.window = global;
const site = path.resolve(process.argv[2] || path.join(__dirname, '../site'));
for (const key of ['piece', 'hotel', 'merry', 'revisions', 'grip-data', 'grips', 'left-hand', 'right-hand'])
  require(path.join(site, key + '.js'));
for (const [song, a] of Object.entries({ hotel: HOTEL, canon: CANON, merry: MERRY })) {
  const bars = a.bars;
  global.songID = song;
  global.isMerry = song === 'merry';
  global.isHotel = song === 'hotel';
  const events = bars.flatMap((b) => {
    b.start ??= (b.n - 1) * 4;
    b.unit = 4 / (b.den || 4);
    b.end = b.start + (b.beats ?? (b.num || 4) * b.unit);
    return b.notes
      .filter((n) => n[2])
      .map(([tick, x, f, d]) => ({
        tick,
        q: tick / 960,
        b,
        f,
        d,
        base: a.positions?.[tick],
        tech: a.tech?.[tick],
      }));
  });
  let prev = new Map();
  const checks = new Set(events.map((e) => e.q));
  const cues = GRIP_CUES[song];
  for (const { bar, from, to, shape, barre, note } of cues) {
    const b = bars[bar - 1],
      msg = song + ' bar ' + bar + ' at ' + from;
    assert(b && to > from && from >= (prev.get(bar) || 0) && to <= b.end - b.start + 1e-6, msg);
    assert(note?.length, msg);
    prev.set(bar, to);
    checks.add(b.start + from);
    checks.add(b.start + (from + to) / 2);
    assert.equal(new Set(shape.map((x) => x[0])).size, shape.length, msg);
    for (const [s, f, d] of shape) {
      assert(s > 0 && s <= 6 && f > 0 && f <= 24 && d >= 1 && d <= 5 && (d !== 5 || s === 6), msg);
      if (barre && s <= barre[1] && s >= barre[2])
        assert(f > barre[0] || (f === barre[0] && d === barre[3]), msg);
    }
    if (barre) assert(barre[1] <= 6 && barre[1] > barre[2] && barre[2] >= 1 && [1, 3].includes(barre[3]), msg);
  }
  const get = (e) => (song === 'canon' ? REVISIONS[e.tick] || e.f : e.f);
  const len = (e, s) => (get(e)[s] === 'X' ? 69 : e.d[s] > 70 ? e.d[s] : Math.max(...e.d, 120));
  const left = LeftHand.plan(events, get, len, {});
  const mapped = new Map(a.timeline.map(([q, t]) => [Math.round(q * 960), t]));
  const right = RightHand.plan(events, get, {}, song, (q) => mapped.get(Math.round(q * 960)) ?? q * 0.5);
  const before = JSON.stringify([events.map(get), left, right, a.onsets, a.timeline]);
  const find = Grips.plan(events, get, len, left.digits, right.digits, song, {}, {}, bars);
  assert.equal(before, JSON.stringify([events.map(get), left, right, a.onsets, a.timeline]));
  assert.deepEqual(left.conflicts, []);
  assert.deepEqual(right.conflicts, []);
  let state = [],
    index = -1,
    count = 0,
    ghosts = 0,
    slides = 0,
    barres = 0;
  const last = [];
  for (const q of [...checks].sort((x, y) => x - y)) {
    while (events[index + 1]?.q <= q + 0.00001) {
      const e = events[++index];
      get(e).forEach((f, s) => {
        if (f === null) return;
        const d = left.digits[e.tick][s];
        if (right.digits[e.tick][s] === 's') {
          assert.equal(d, last[s]?.d, song + ' slide ' + e.tick);
          slides++;
        }
        last[s] = state[s] = { s, f, d, end: e.tick + len(e, s), e };
      });
    }
    const e = events[index];
    if (!e) continue;
    const msg = song + ' ' + e.b.n + ' @ ' + q,
      grip = find(e, q);
    const live = state.filter((a) => a.end > q * 960 || (a.e === e && q < e.b.end));
    if (q === e.q && (grip.extra.length || grip.under.length)) ghosts++;
    if (grip.barre) barres++;
    if (e.tech === 'NH') assert(!grip.extra.length && !grip.under.length && !grip.barre, msg);
    for (const x of grip.extra) assert(x.f > 0 && x.d && !live.some((a) => a.s === x.s), msg);
    for (const x of grip.under)
      assert(
        live.some((a) => a.s === x.s && a.f > x.f && a.d > x.d),
        msg,
      );
    const all = [...live, ...grip.extra, ...grip.under];
    for (const x of all) {
      if (!x.d) continue;
      for (const y of all)
        if (y !== x && x.d === y.d) {
          assert(x.f === y.f && (x.d === 1 || (x.d === 3 && Math.max(x.s, y.s) < 3)), msg);
          assert(!all.some((p) => x.s < p.s && p.s < y.s && p.f < x.f), msg);
        }
    }
    if (grip.barre) {
      const [f, lo, hi, d] = grip.barre;
      for (const a of all) if (a.s + 1 >= hi && a.s + 1 <= lo) assert(a.f > f || (a.f === f && a.d === d), msg);
    }
    if (q === e.q) {
      const cue = cues.find(
        (r) => r.bar === e.b.n && r.from <= q - e.b.start + 0.00001 && r.to > q - e.b.start + 0.00001,
      );
      if (cue && e.tech !== 'NH')
        for (const [str, f, d] of cue.shape) {
          if (live.some((a) => a.s + 1 === str && a.f === 'X')) continue;
          assert(
            all.some((a) => a.s + 1 === str && a.f === f && a.d === d),
            msg + ' missing ' + [str, f, d],
          );
        }
    }
    count++;
  }
  assert(ghosts > 0 && barres > 0);
  console.log(song, {
    events: events.length,
    cues: cues.length,
    annotatedBars: prev.size,
    checks: count,
    withAdditionalFingers: ghosts,
    slides,
  });
}
