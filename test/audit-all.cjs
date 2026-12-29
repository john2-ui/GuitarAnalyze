global.window = global;
const site = process.argv[2] || '../site';
for (const name of [
  'piece',
  'hotel',
  'merry',
  'revisions',
  'grip-data',
  'grips',
  'left-hand',
  'right-hand',
  'intensity',
])
  require(site + '/' + name + '.js');
for (const song of ['merry', 'hotel', 'canon']) {
  const a = song === 'merry' ? MERRY : song === 'hotel' ? HOTEL : CANON;
  global.isMerry = song === 'merry';
  global.isHotel = song === 'hotel';
  const events = a.bars.flatMap((b) => {
    b.start ??= (b.n - 1) * 4;
    b.unit = 4 / (b.den || 4);
    return b.notes
      .filter((row) => row[2])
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
  const get = (e) => (song === 'canon' ? REVISIONS[e.tick] || e.f : e.f);
  const left = LeftHand.plan(
    events,
    get,
    (e, s) => (get(e)[s] === 'X' ? 69 : e.d[s] > 70 ? e.d[s] : Math.max(...e.d, 120)),
    {},
  );
  const mp = new Map(a.timeline.map(([q, t]) => [Math.round(q * 960), t]));
  const right = RightHand.plan(events, get, {}, song, (q) => mp.get(Math.round(q * 960)) ?? q * 0.5);
  const issue = [],
    stats = {};
  let count = 0,
    n = 0;
  for (const e of events) {
    const r = right.digits[e.tick],
      l = left.digits[e.tick];
    if (
      r.filter((d) => 'pima'.includes(d) && d).length !== new Set(r.filter((d) => 'pima'.includes(d) && d)).size
    )
      issue.push('dup');
    if ((r.includes('x') && r.includes('p')) || (r.includes('c') && r.includes('i')))
      issue.push(['slap', e.b.n, e.tick]);
    get(e).forEach((v, s) => {
      if (v === null) return;
      if (
        !Number.isInteger(INTENSITY[song]?.[e.tick]?.[s]) ||
        INTENSITY[song][e.tick][s] < 1 ||
        INTENSITY[song][e.tick][s] > 127
      )
        issue.push(['missing dynamics', e.b.n, s]);
      if (!r[s] || (typeof v === 'number' && v > 0 && !l[s])) issue.push([e.b.n, e.tick, s]);
      count++;
      if (l[s]) n++;
      stats[r[s]] = (stats[r[s]] || 0) + 1;
    });
  }
  console.log(
    song,
    count,
    n,
    stats,
    'conflicts',
    left.conflicts,
    right.conflicts,
    'issues',
    issue.slice(0, 5),
    '10',
    right.digits[34560],
  );
  if (issue.length || left.conflicts.length || right.conflicts.length) process.exitCode = 1;
}
