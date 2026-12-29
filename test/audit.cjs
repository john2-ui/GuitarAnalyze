'use strict';
const assert = require('node:assert/strict'),
  dir = process.argv[2] || '../site';
global.window = global;
global.isHotel = true;
require(dir + '/hotel.js');
require(dir + '/grip-data.js');
require(dir + '/grips.js');
require(dir + '/left-hand.js');
const data = HOTEL,
  rows = data.bars.flatMap((b) =>
    b.notes
      .filter((a) => a[2])
      .map(([tick, x, f, d]) => ({
        tick,
        x,
        b,
        f,
        d,
        q: tick / 960,
        base: data.positions[tick],
        tech: data.tech[tick],
      })),
  );
const mp = new Map(data.timeline.map(([q, t]) => [Math.round(q * 960), t]));
const noteTimes = new Map(data.onsets.map(([t, ...r]) => [t, r]));
const plan = LeftHand.plan(
  rows,
  (e) => e.f,
  (e, s) => (e.f[s] === 'X' ? 69 : e.d[s]),
  {},
);
let hits = 0,
  mutes = 0,
  groups = 0,
  pressed = 0,
  art = 0;
const held = Array(6).fill(null);
assert.equal(plan.conflicts.length, 0);
assert.equal(rows.length, 1505);
assert.equal(mp.size, 3930);
assert.equal(data.bars.length, 122);
assert.equal(noteTimes.size, rows.length);
for (let i = 1; i < data.timeline.length; i++)
  for (const j of [0, 1]) assert(data.timeline[i][j] > data.timeline[i - 1][j]);
for (let b of data.bars) {
  for (let i = 0; i < 4; i++) assert(b.notes.some((a) => a[0] === (4 * (b.n - 1) + i) * 960));
  b.notes.forEach(([tick, x], i) => {
    assert(x > 0 && x < b.w && (!i || x > b.notes[i - 1][1]));
    assert(mp.has(tick));
  });
}
for (const e of rows) {
  const notes = noteTimes
    .get(e.tick)
    .filter((v, i) => i % 2 === 0)
    .map(Math.abs);
  const audible = [];
  const d = plan.digits[e.tick];
  for (let s = 0; s < 6; s++) {
    const f = e.f[s];
    if (f === null) continue;
    hits++;
    if (f === 'X') {
      mutes++;
      if (!audible.includes(0)) audible.push(0);
    } else {
      if (f) {
        assert(d[s] > 0 && d[s] <= 5);
        pressed++;
      } else assert(d[s] === 0);
      audible.push(
        [64, 59, 55, 50, 45, 40][s] + f + ((e.tech === 'AH' && s < 3) || (e.tech === 'NH' && s < 2) ? 12 : 0),
      );
    }
    held[s] = { f, d: d[s], end: e.tick + e.d[s] };
  }
  if (e.tech) art++;
  assert.deepEqual(audible.sort(), notes.sort(), 'note ' + e.tick);
  const live = held.map((a) => (a && a.end > e.tick ? a : null));
  const pos = live.filter((a) => a?.d).map((a) => a.f);
  if (pos.length) assert(Math.max(...pos) - Math.min(...pos) <= 4);
  for (let i = 0; i < 6; i++)
    for (let j = i + 1; j < 6; j++)
      if (live[i]?.d && live[i].d === live[j]?.d) {
        assert(
          live[i].d === 1 &&
            live[i].f === live[j].f &&
            live.slice(i + 1, j).every((a) => !a || !(a.f < live[i].f)),
          'crossing ' + e.tick,
        );
      }
  groups++;
}
console.log({ bars: data.bars.length, points: mp.size, hits, mutes, groups, pressed, art });
