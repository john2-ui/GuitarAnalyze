'use strict';
(() => {
  const $ = (id) => document.getElementById(id),
    v = $('film'),
    paper = $('paper'),
    lines = $('lines'),
    pop = $('pop'),
    modal = $('modal');
  if (window.nativeHeader) document.body.classList.add('native');
  const hotel = window.isHotel,
    merry = window.isMerry,
    song = window.songID,
    engrave = hotel || merry,
    piece = merry ? window.MERRY : hotel ? window.HOTEL : window.CANON;
  const { timeline, wave } = piece;
  const canon = !engrave;
  let bars = piece.bars;
  for (const b of [...bars, ...(piece.originalBars || [])]) {
    b.start ??= (b.n - 1) * 4;
    b.num ??= 4;
    b.den ??= 4;
    b.unit = 4 / b.den;
    b.beats ??= b.num * b.unit;
    b.end = b.start + b.beats;
  }
  const filmLength = merry ? 316.82 : hotel ? 399.8 : 350.41,
    working = engrave ? '练习谱' : '修订谱',
    original = engrave ? '基础谱' : '原谱',
    total = bars.at(-1).end,
    fps = merry ? 30000 / 1001 : hotel ? 30 : 24000 / 1001;
  document.body.classList.toggle('hotel', engrave);
  document.body.classList.toggle('merry', merry);
  const title = merry ? 'Merry Go Round' : hotel ? 'Hotel California' : 'Canon (2025)';
  if (merry) $('tuning').textContent = '夹 3 品 · 相对品位';
  document.title = '弦拍 · ' + title;
  $('songTitle').textContent = title;
  $('jump').querySelector('.sub').textContent = '/ ' + bars.length;
  $('track').setAttribute('aria-valuemax', Math.ceil(filmLength));
  $('revision').title = '切换' + working + '与' + original;
  v.poster = $('cover').src = engrave ? song + '.jpg' : 'cover.jpg';
  v.src = engrave ? song + '.mp4' : 'film.mp4';
  const clip = (x, min, max) => Math.min(max, Math.max(min, x));
  const icon = (name) =>
    '<i data-i="' +
    name +
    '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    GLYPHS[name] +
    '</svg></i>';
  document.querySelectorAll('[data-i]').forEach((el) => (el.outerHTML = icon(el.dataset.i)));
  document.querySelectorAll('button[title]').forEach((b) => b.setAttribute('aria-label', b.title));
  const pad = (x) => String(x).padStart(2, '0');
  function clock(t, ms = false) {
    const k = Math.max(0, Math.floor(t * 1000 + 0.05));
    return (
      pad(Math.floor(k / 60000)) +
      ':' +
      pad(Math.floor(k / 1000) % 60) +
      (ms ? '.' + String(k % 1000).padStart(3, '0') : '')
    );
  }
  function rateText(r) {
    return r.toFixed(2).replace(/(\.\d)0$/, '$1') + '×';
  }
  function node(tag, cls, parent) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (parent) parent.append(n);
    return n;
  }
  let lab;
  const settingsKey = 'xianpai.' + song + '.practice.v1';
  const viewKey = 'xianpai.studyView.v1';
  const view = { compact: false, melody: false, numbered: false, chords: false };
  try {
    const stored = JSON.parse(localStorage.getItem(viewKey) || '{}');
    for (const k of Object.keys(view)) view[k] = stored?.[k] === true;
  } catch {}
  function saveView() {
    try { localStorage.setItem(viewKey, JSON.stringify(view)); }
    catch { toast('本次显示设置仅在当前窗口生效'); }
  }
  const revisions = engrave ? {} : window.REVISIONS;
  let cfg = {
    review: true,
    showHands: true,
    showPicks: true,
    pickEdits: {},
    levelEdits: {},
    handEdits: {},
    speed: 1,
    video: 90, master: 100, lock: false,
    midi: 0,
    click: 54,
    accent: true,
    zoom: 100,
    panels: 43,
    pins: [],
    edits: {},
    offset: 0,
    anchors: [],
    count: 0,
    auto: true,
    camera:'full', preview:0,
    mode:'play',layouts:{},hideBoard:false, chordText:merry?'shape':'real',
    treble:100,bass:100,backing:100,
    ramp:false, begin:50, goal:100, increment:5, every:3, rest:0, countRepeat:false,
  };
  try {
    Object.assign(cfg, JSON.parse(localStorage.getItem(settingsKey) || '{}'));
  } catch {}
  const modes={play:'跟练',watch:'观摩',read:'读谱'};
  if(!modes[cfg.mode])cfg.mode='play';
  if(view.compact)cfg.mode='read';
  else if(cfg.mode==='read')cfg.mode='play';
  function storeLayout(){cfg.layouts[cfg.mode]={zoom:cfg.zoom,panels:cfg.panels};}
  function displayMode(){
    $('layoutName').textContent=modes[cfg.mode];
    document.body.classList.toggle('noBoard',view.compact && cfg.hideBoard);
  }
  const undoKeys = ['anchors','offset','edits','handEdits','pickEdits','levelEdits','pins'];
  const capture = () => JSON.stringify(Object.fromEntries(undoKeys.map(k => [k,cfg[k]])));
  const undoStack = [], redoStack = [];
  let snapshot = capture(), lastOffsetTime = 0, failedAt = 0;
  function historyChange(redo) {
    if (modal.open || drag) return;
    const from = redo ? redoStack : undoStack;
    if (!from.length) return toast(redo ? '没有可重做的操作' : '没有可撤销的操作');
    endCount(); v.pause(); closePop();
    (redo ? undoStack : redoStack).push(snapshot);
    snapshot = from.pop();
    const old = pos;
    Object.assign(cfg, JSON.parse(snapshot));
    lastOffsetTime = 0;
    rebuildTime(); refreshNotes(); renderLoop();
    if (!fresh) seek(time(old),{keep:true});
    toast(redo ? '已重做' : '已撤销 · 按 ⇧⌘Z 可重做');
  }
  window.addEventListener('practice-history',e => historyChange(!!e.detail));
  function save() {
    storeLayout();
    const next = capture();
    if (next !== snapshot) {
      const prev = JSON.parse(snapshot);
      const adjusting = prev.offset !== cfg.offset && JSON.stringify(prev.anchors) === JSON.stringify(cfg.anchors);
      if (!adjusting || Date.now()-lastOffsetTime>550) undoStack.push(snapshot);
      lastOffsetTime = adjusting ? Date.now() : 0;
      if (undoStack.length>40) undoStack.shift();
      redoStack.length=0;
      snapshot=next;
    }
    try {
      localStorage.setItem(settingsKey, JSON.stringify(lab?.original?{...cfg,speed:lab.original.speed,camera:lab.original.camera}:lessonReturn?{...cfg,speed:lessonReturn.speed}:cfg));
    } catch {
      failedAt=Date.now(); toast('未能保存设置，本次调整仅在窗口内生效');
    }
  }
  let toastId;
  function toast(msg) {
    if (Date.now()-failedAt<1000) msg='未能保存设置，本次调整仅在窗口内生效';
    clearTimeout(toastId);
    $('toast').textContent = msg;
    $('toast').hidden = false;
    toastId = setTimeout(() => ($('toast').hidden = true), 2300);
  }
  const act = (id, on) => {
    $(id).classList.toggle('on', on);
    $(id).setAttribute('aria-pressed', on ? 'true' : 'false');
  };
  function rangePaint(z) {
    z.style.setProperty('--val', (100 * (+z.value - (+z.min || 0))) / (+z.max - (+z.min || 0)) + '%');
  }
  function indexAt(arr, x, fn) {
    let a = 0,
      b = arr.length;
    while (a < b) {
      const m = (a + b) >> 1;
      if (fn(arr[m]) <= x) a = m + 1;
      else b = m;
    }
    return Math.max(0, a - 1);
  }
  function lerp(arr, x, inv = false) {
    const k = inv ? 1 : 0,
      j = 1 - k;
    if (x <= arr[0][k]) return arr[0][j];
    const i = indexAt(arr, x, (y) => y[k]),
      a = arr[i],
      b = arr[i + 1];
    return b ? a[j] + ((x - a[k]) / (b[k] - a[k])) * (b[j] - a[j]) : a[j];
  }
  let map = [];
  function rebuildTime() {
    // Within four bars, taper a manual correction back to the recorded timing.
    const points = [[0, 0]];
    cfg.anchors.forEach(([q, d], i) => {
      const t = lerp(timeline, q),
        prev = cfg.anchors[i - 1]?.[0] ?? -Infinity,
        next = cfg.anchors[i + 1]?.[0] ?? Infinity;
      if (q >= 16 && q - prev > 32) points.push([lerp(timeline, q - 16), 0]);
      points.push([t, d]);
      if (q <= total - 16 && next - q > 32) points.push([lerp(timeline, q + 16), 0]);
    });
    points.push([filmLength, 0]);
    // The last two measures include the tail of the recording. Keep their
    // end inside the file even when an offset shifts the rest of the piece.
    const endTime = timeline.at(-1)[1],
      lastNote = lerp(timeline, total - 7);
    map = timeline.map(([q, t]) => {
      const delta = cfg.offset + lerp(points, t);
      const trim = hotel && t > lastNote ? (Math.max(0, delta) * (t - lastNote)) / (endTime - lastNote) : 0;
      return [q, t + delta - trim];
    });
  }
  rebuildTime();
  const time = (q) => lerp(map, q),
    quarter = (t) => lerp(map, t, true),
    barAt = (q) => indexAt(bars, q + 1e-7, (b) => b.start);
  const beats = [],
    downbeats = new Set(bars.map((b) => b.start));
  const neighboringBar = (d) => bars[clip(currentBar.n - 1 + d, 0, bars.length - 1)].start;
  function neighboringBeat(d) {
    const n = indexAt(beats, pos + 0.002, (x) => x);
    // During playback the cursor has almost always moved past the beat.
    // Step from its index, even for repeated key presses while seeking.
    return beats[clip(n + d, 0, beats.length - 1)];
  }
  const events = [],
    grid = [],
    openMidi = [64, 59, 55, 50, 45, 40],
    names = ['E', 'B', 'G', 'D', 'A', 'E'];
  const byTick = new Map();
  function indexScore() {
    bars = canon && !cfg.review ? piece.originalBars : piece.bars;
    beats.length = grid.length = events.length = 0;
    byTick.clear();
    for (const b of bars) {
      const pulseQ = Array.from({ length: b.num }, (_, i) => i * b.unit);
      beats.push(...pulseQ.map((g) => g + b.start));
      b.coords = b.notes.map(([t, x]) => [t / 960 - b.start, x / b.w]);
      b.coords.push([b.beats, 1]);
      b.high = Math.max(12, ...b.notes.flatMap((r) => r[2] || []).filter(Number.isInteger));
      for (const [tick, x, f, d] of b.notes)
        if (f)
          events.push({
            tick,
            q: tick / 960,
            x: x / b.w,
            f,
            d,
            b,
            tech: canon && !cfg.review ? undefined : piece.tech?.[tick],
            original: canon && !cfg.review,
            base: piece.positions?.[tick],
          });
      b.grid = [...new Set([...b.coords.slice(0, -1).map((p) => p[0]), ...pulseQ])].sort((a, b) => a - b);
      grid.push(...b.grid.map((q) => b.start + q));
    }
    grid.push(total);
    for (const e of events) byTick.set(e.tick, e);
  }
  indexScore();
  const nextGrid = (q) => grid[Math.min(grid.length - 1, indexAt(grid, q + 1e-5, (x) => x) + 1)];
  const here = (q) => events[indexAt(events, q + 0.0001, (e) => e.q)];
  const fmtQ = (q) => {
    if (q >= total) return '曲终';
    const measure = bars[barAt(q)],
      beat = (q - measure.start) / measure.unit + 1;
    return barAt(q) + 1 + ' 小节 · ' + Number(beat.toFixed(2)) + ' 拍';
  };
  let leadStart = -1;
  let duration = filmLength,
    pos = 0,
    rawTime = 0,
    fresh = true,
    loop = null,
    looping = false,
    metro = false,
    countIn = false,
    drag = null;
  let suspendScroll = false,
    currentBar,
    lastBeat = -1,
    lastDraw = -1,
    lastBoard = '',
    frameID = 0;
  let zoom = 1,
    panX = 0,
    panY = 0,
    lastVol = cfg.master || 90;
  const camera=window.handCamera(v,window.HandViews[song],$('camera'));
  function changeCamera(value, persist=true) {
    if(value!=='full' && zoom!==1) zoomAt(1);
    cfg.camera=value;
    camera.set(value);
    window.onlinePicture.refresh();
    $('bigHand').textContent=$('camera').selectedOptions[0].textContent;
    if(persist) save();
  }
  $('camera').onchange=e=>{if(fresh)seekQ(0);changeCamera(e.target.value);};
  $('bigHand').onclick=()=>{
    if(fresh)seekQ(0);
    changeCamera($('camera').options[($('camera').selectedIndex+1)%4].value);
  };
  const positionKey = 'xianpai.position.'+song;
  const statsKey=positionKey+'.stats';
  const day=()=>new Date().toLocaleDateString('sv-SE');
  const stats={seconds:0,today:0,day:day(),laps:0,measures:{}};
  try{Object.assign(stats,JSON.parse(localStorage.getItem(statsKey)||'{}'));}catch{}
  function checkDay(){const today=day();if(stats.day!==today){stats.today=0;stats.day=today;}}
  checkDay();
  let playedFrom=null;
  function countPractice(t){
    const delta=playedFrom===null?0:(t-playedFrom)/cfg.speed;
    playedFrom=t;
    if(delta<=0||delta>1.5)return;
    stats.seconds+=delta;stats.today+=delta;
    const bar=barAt(quarter(t))+1;
    stats.measures[bar]=(stats.measures[bar]||0)+delta;
  }
  function statsText(){
    checkDay();
    const peak=Object.entries(stats.measures).sort((a,b)=>b[1]-a[1])[0];
    return '本曲今日 '+clock(stats.today)+' · 累计 '+clock(stats.seconds)+' · 循环 '+stats.laps+' 次'+(peak?'<br>练得最多　'+Number(peak[0])+' 小节 · '+clock(peak[1]):'');
  }
  let restored = false, storedAt = 0, cannotStore = false;
  function remember(force=false) {
    if (!restored || drag || (!force && Date.now()-storedAt<1100)) return;
    storedAt = Date.now();
    try {
      checkDay();localStorage.setItem(statsKey,JSON.stringify(stats));
      localStorage.setItem(positionKey,JSON.stringify({t:rawTime,fresh,loop:lab?.original?lab.original.loop:lessonReturn?lessonReturn.loop:loop,looping:lab?.original?lab.original.looping:lessonReturn?lessonReturn.looping:looping,metro}));
    } catch {
      if (!cannotStore) toast('播放位置只会保留到本次关闭窗口');
      cannotStore=true;
    }
  }
  window.addEventListener('pagehide',()=>remember(true));
  document.addEventListener('visibilitychange',()=>{if(document.hidden) remember(true);});
  function rangeText(a,b) {
    const short = q => {
      const i=barAt(q), bar=bars[i];
      return (i+1)+'·'+Number((1+(q-bar.start)/bar.unit).toFixed(2));
    };
    const end=grid[indexAt(grid,b-0.00001,x=>x)];
    return short(a)+(end>a+0.00001?' – '+short(end):'')+' 拍';
  }
  const cursor = node('div');
  cursor.id = 'cursor';
  const hoverLine = node('div', 'hoverline');
  let override = {};
  function altered(tick) {
    return cfg.review && (cfg.edits[tick] || revisions[tick]);
  }
  function fingers(e) {
    return altered(e.tick) || e.f;
  }
  function length(e, s) {
    if (fingers(e)[s] === 'X') return 69;
    return e.d[s] > 70 ? e.d[s] : Math.max(...e.d, 120);
  }
  const hand = window.LeftHand;
  let handPlan, gripAt;
  function computeHandPlan(edits, manual) {
    const fretAt = (e) => edits[e.tick] || e.f;
    const heldLength = (e, s) => (fretAt(e)[s] === 'X' ? 69 : e.d[s] > 70 ? e.d[s] : Math.max(...e.d, 120));
    return hand.plan(events, fretAt, heldLength, manual);
  }
  const right = window.RightHand;

  let picking;
  function levels(e, notes = fingers(e), manual = cfg.review ? cfg.levelEdits[e.tick] : null) {
    const original = window.INTENSITY[song]?.[e.tick] || [];
    const mean = original.filter(Boolean);
    const common = mean.length ? Math.round(mean.reduce((a, b) => a + b, 0) / mean.length) : 76;
    return notes.map((v, s) => (v === null ? 0 : manual?.[s] || original[s] || common));
  }
  function strengthFor(e, notes, strength, n, row, k) {
    let skip = 0;
    for (let j = 1; j < k; j += 2) if (Math.abs(row[j]) === n) skip++;
    let selected = 0;
    for (let i = 0; i < 6; i++) {
      if (notes[i] === null) continue;
      if ((notes[i] === 'X' ? 0 : pitch(e, i, notes[i])) === n && skip-- <= 0) {
        selected = strength[i];
        break;
      }
    }
    return right.gain(selected || Math.max(1, ...strength)) * Math.pow((row.length - 1) / 2, -0.26);
  }
  function gainFor(tick, n, row, k) {
    const e = byTick.get(tick);
    if (!e) return;
    return strengthFor(e, fingers(e), levels(e), n, row, k);
  }
  function guide(e, rest, sustain) {
    const el = $('pickGuide');
    el.replaceChildren();
    const f = fingers(e),
      row = picking.digits[e.tick],
      strength = levels(e);
    const value = rest || sustain ? 0 : Math.max(...strength);
    const tier = right.tier(value);
    const badge = $('strength');
    badge.disabled = !value;
    $('levelName').textContent = value ? right.steps[tier] : '—';
    $('levelWord').textContent = value ? right.words[tier] : '';
    badge.title = value
      ? '相对力度 ' + value + '/127 · ' + right.words[tier] + '，点击逐弦调整 MIDI 试听'
      : sustain
        ? '延音，无需重拨'
        : '休止';
    badge.setAttribute('aria-label', badge.title);
    $('meter').innerHTML = Array.from(
      { length: 6 },
      (_, i) => '<i class="' + (value && i <= tier ? 'filled' : '') + '"></i>',
    ).join('');
    if (!cfg.showPicks) return;
    node('span', 'handSource', el).textContent = cfg.review && cfg.pickEdits[e.tick] ? '右手 · 自定' : '右手';
    if (rest || sustain) {
      node('span', '', el).textContent = sustain ? '延音，无需重拨' : '休止';
      return;
    }
    const actions = new Map();
    for (let s = 5; s >= 0; s--)
      if (f[s] !== null) {
        const k = row[s];
        if (!actions.has(k)) actions.set(k, []);
        actions.get(k).push(s);
      }
    for (const [code, strings] of actions) {
      const chip = node('span', 'pluck', el);
      const label =
        strings.length > 2 && strings[0] - strings.at(-1) === strings.length - 1
          ? code === 'u'
            ? strings.at(-1) + 1 + '–' + (strings[0] + 1)
            : strings[0] + 1 + '–' + (strings.at(-1) + 1)
          : (code === 'u' ? [...strings].reverse() : strings).map((s) => s + 1).join('、');
      chip.append(label + '弦');
      node('b', '', chip).textContent =
        row.includes('g') && row.includes('f') && ['g', 'f'].includes(code)
          ? code === 'g'
            ? '中指拨'
            : '无名指拨'
          : right.labels[code];
      const lvl = Math.max(...strings.map((s) => strength[s]));
      const dyn = node('small', '', chip);
      dyn.textContent = right.steps[right.tier(lvl)];
      chip.title = strings
        .map((s) => s + 1 + '弦 · ' + right.labels[code] + ' · ' + strength[s] + '/127')
        .join('，');
    }
    if (!actions.size) node('span', '', el).textContent = '休止';
  }
  function handMode() {
    act('handMode', cfg.showHands);
    $('handMode').innerHTML = (cfg.showHands ? icon('Check') : '') + '左手指法';
    $('handGuide').hidden = $('gripKey').hidden = !cfg.showHands;
    act('pickMode', cfg.showPicks);
    $('pickMode').innerHTML = (cfg.showPicks ? icon('Check') : '') + '右手指法';
    $('pickGuide').hidden = !cfg.showPicks;
  }
  $('pickMode').onclick = () => {
    cfg.showPicks = !cfg.showPicks;
    handMode();
    save();
    drawBoard(pos, true);
  };
  $('handMode').onclick = () => {
    cfg.showHands = !cfg.showHands;
    handMode();
    save();
    drawBoard(pos, true);
  };
  function pitch(e, s, f) {
    // At bar 68 the fretted harmonic is accompanied by an ordinary bass.
    const harmonic = (e.tech === 'AH' && s < 3) || (e.tech === 'NH' && (merry ? f === 5 : s < 2));
    const h = harmonic ? (merry ? 19 : 12) : 0;
    return openMidi[s] + f + h;
  }
  let voices;
  function voiceFor(tick,n,row,k) {
    const melody=voices.get(tick);
    if (melody && melody.midi===n+(merry?3:0) && !row.slice(1,k).some((v,i)=>i%2===0&&Math.abs(v)===n))return 'treble';
    if(n && n<=54 && !row.some((v,i)=>i%2===1 && v && Math.abs(v)<n))return 'bass';
    return 'backing';
  }
  function makeOverrides() {
    voices=window.Melody.plan(song,events,fingers,pitch,piece.links);
    handPlan = computeHandPlan(
      cfg.review ? { ...revisions, ...cfg.edits } : {},
      cfg.review ? cfg.handEdits : {},
    );
    picking = right.plan(events, fingers, cfg.review ? cfg.pickEdits : {}, song, (q) => lerp(timeline, q));
    gripAt = window.Grips.plan(
      events,
      fingers,
      length,
      handPlan.digits,
      picking.digits,
      song,
      cfg.review ? cfg.edits : {},
      cfg.review ? cfg.handEdits : {},
      bars,
    );
    handMode();
    override = !canon || cfg.review ? { ...piece.performance } : {};
    function makeRow(e, skip = -1) {
      const row = [e.tick],
        f = fingers(e);
      let muted = false;
      for (let s = 5; s >= 0; s--)
        if (s !== skip && f[s] !== null) {
          if (f[s] === 'X') {
            if (!muted) row.push(0, 69);
            muted = true;
          } else row.push(pitch(e, s, f[s]), length(e, s));
        }
      return row;
    }
    for (const e of events) if (cfg.review && cfg.edits[e.tick]) override[e.tick] = makeRow(e);
    if (hotel)
      for (const [dest, links] of Object.entries(piece.links || {})) {
        if (!Object.values(links).includes('s')) continue;
        const t = +dest,
          src = t - 240;
        if (!altered(t) && !altered(src) && !(cfg.review && (cfg.pickEdits[t] || cfg.levelEdits[t]))) continue;
        const a = byTick.get(src),
          b = byTick.get(t),
          fa = fingers(a),
          fb = fingers(b);
        const row = [src],
          end = [t];
        row.bends = {};
        for (let s = 5; s >= 0; s--) {
          const x = fa[s],
            y = fb[s];
          const glide =
            picking.digits[t][s] === 's' && Number.isInteger(x) && Number.isInteger(y) && x > 0 && y > 0;
          if (x !== null) {
            const n = x === 'X' ? 0 : pitch(a, s, x);
            row.push(n, glide ? 240 + length(b, s) : length(a, s));
            if (glide) {
              row.bends[n] = [
                [120, 0],
                [240, y - x],
              ];
              if (cfg.levelEdits[t]?.[s]) {
                row.swells ??= {};
                row.swells[row.length - 2] = {
                  at: b.q,
                  ratio: right.gain(levels(b)[s]) / right.gain(levels(a)[s]),
                };
              }
            }
          }
          if (y !== null && !glide) end.push(y === 'X' ? 0 : pitch(b, s, y), length(b, s));
        }
        override[src] = row;
        override[t] = end;
      }
    // A notated slide has two selectable positions and one pluck. Rebuild
    // both sides together, including the remaining decay on a mid-slide seek.
    if (merry)
      for (const [dest, src] of Object.entries(piece.slideEnds)) {
        const a = byTick.get(src),
          b = byTick.get(+dest);
        if (!altered(src) && !altered(dest) && !(cfg.review && (cfg.levelEdits[dest] || cfg.pickEdits[dest])))
          continue;
        const s = picking.digits[dest].indexOf('s'),
          fa = fingers(a)[s],
          fb = fingers(b)[s];
        const row = makeRow(a);
        override[src] = row;
        row.bends = {};
        if (s < 0 || !Number.isInteger(fa) || !Number.isInteger(fb)) {
          override[dest] = makeRow(b);
          continue;
        }
        const n = pitch(a, s, fa),
          span = b.tick - a.tick;
        const k =
          1 +
          2 *
            fingers(a)
              .slice(s + 1)
              .filter((x) => Number.isInteger(x)).length +
          (fingers(a)
            .slice(s + 1)
            .includes('X')
            ? 2
            : 0);
        row[k + 1] = span + length(b, s);
        row.bends[n] = [
          [span / 2, 0],
          [span, fb - fa],
        ];
        if (cfg.review && cfg.levelEdits[dest]?.[s]) {
          row.swell = { k, at: b.q, ratio: right.gain(levels(b)[s]) / right.gain(levels(a)[s]) };
        }
        override[dest] = makeRow(b, s);
      }
    if (synth) synth.overrides = override;
  }
  function fingerSummary(active, e, grip) {
    const list = active
      .map((a, i) => (a && hand.pressed(a.f) ? { ...a, s: i + 1 } : null))
      .filter(Boolean)
      .concat((grip?.under || []).map((a) => ({ ...a, s: a.s + 1 })))
      .sort((a, b) => b.s - a.s || a.f - b.f);
    const parts = [];
    const barre = list.filter((a) => a.d === 1);
    const bar = grip?.barre;
    for (const a of list) {
      if (bar && bar[3] === a.d && bar[0] === a.f) {
        const group = list.filter((v) => v.d === a.d && v.f === a.f);
        if (a !== group[0]) continue;
        parts.push({
          text: bar[1] + '–' + bar[2] + '弦' + bar[0] + '品',
          name: hand.labels[a.d] + (a.d === 3 ? '小横按' : '横按'),
          dim: group.every((v) => !v.lit),
        });
      } else if (merry && a.d === 3 && list.filter((v) => v.d === 3).length > 1) {
        const mini = list.filter((v) => v.d === 3);
        if (a !== mini[0]) continue;
        parts.push({
          text: mini.map((v) => v.s).join('、') + '弦' + a.f + '品',
          name: '无名指小横按',
          dim: mini.every((x) => !x.lit),
        });
      } else if (a.d === 1 && barre.length > 1) {
        if (a !== barre[0]) continue;
        parts.push({
          text: barre.map((x) => x.s).join('、') + '弦' + a.f + '品',
          name: '食指横按',
          dim: barre.every((x) => !x.lit),
        });
      } else parts.push({ text: a.s + '弦' + a.f + '品', name: hand.labels[a.d] || '待定', dim: !a.lit });
    }
    const el = $('handGuide');
    el.title = grip?.note || '浅色位置根据相邻音和可保持的手型推断。';
    el.replaceChildren();
    const desc = parts.map((p) => (p.dim ? '按住 ' : '') + p.text + ' ' + p.name);
    const playing = active.flatMap((a, i) => (a?.lit ? [i + 1] : []));
    if (playing.length) desc.unshift('当前 ' + playing.join('、') + '弦');
    if (e.tech === 'NH') {
      const tip =
        '自然泛音 · 轻触' +
        list
          .filter((a) => (merry ? a.f === 5 : a.s <= 2))
          .map((a) => a.s + '弦' + a.f + '品')
          .join('、') +
        '的品丝上方';
      node('span', 'techTip', el).textContent = tip;
      $('board').setAttribute('aria-label', tip);
      return;
    }
    if (!parts.length) {
      const open = active.some((a) => a?.f === 0),
        mute = active.some((a) => a?.f === 'X');
      node('span', 'handSource', el).textContent = '左手';
      const text = open ? (mute ? '空弦与闷音' : '空弦，无需按品') : mute ? '闷音，轻触琴弦' : '此处无需按弦';
      node('span', '', el).textContent = text;
      desc.push(text);
    } else {
      const label = list.some((a) => a.custom) ? '左手 · 自定' : '左手';
      node('span', 'handSource', el).textContent = label;
      for (const p of parts) {
        const chip = node('span', p.dim ? 'finger hold' : 'finger', el);
        chip.append(p.text);
        node('b', '', chip).textContent = p.name;
      }
    }
    const touch = active.find((a, s) => s < 3 && a?.lit && typeof a.f === 'number');
    const tip =
      (canon && cfg.review && piece.roll?.[e.tick] ? '分解 · 低音先响' : null) ??
      {
        AH: touch ? '人工泛音 · 右手食指轻触第 ' + (12 + touch.f) + ' 品' : '',
        B: '推弦',
        'sl.': '滑音',
        H: '击弦',
        P: '勾弦',
      }[e.tech];
    if (tip) {
      node('span', 'techTip', el).textContent = tip;
      desc.push(tip);
    }
    $('board').setAttribute('aria-label', desc.join('，'));
  }
  // Tied notes keep the assignment from their initial pluck.

  function drawBoard(q, force = false) {
    const e = here(q),
      active = Array(6).fill(null),
      tick = q * 960,
      used = new Set();
    const carried = q >= e.b.end - 0.00001;
    const ended = tick >= e.tick + Math.max(...e.d, 100) - 0.01 && !fingers(e).includes('X');
    for (let k = indexAt(events, q + 0.0001, (e) => e.q); k >= 0 && events[k].q >= q - 8; k--) {
      const a = events[k];
      fingers(a).forEach((f, s) => {
        if (f === null || used.has(s)) return;
        used.add(s);
        const lit = a === e && !carried && !ended;
        if (lit || tick < a.tick + length(a, s) - 0.01)
          active[s] = {
            f,
            lit,
            d: handPlan.digits[a.tick][s],
            custom: !!(cfg.review && cfg.handEdits[a.tick]?.[s]),
          };
      });
    }
    const rest = !active.some(Boolean);
    const sustain = !rest && (carried || ended);
    const grip = !rest && cfg.showHands ? gripAt(e, q) : null;
    if (grip) for (const a of grip.extra) if (!active[a.s]) active[a.s] = a;
    const future=[];
    if(cfg.showHands && cfg.preview) {
      const seen=new Set();
      let ahead=0, cursorQ=q;
      for(let j=indexAt(events,q+.0001,n=>n.q)+1;j<events.length;j++){
        const next=events[j];
        while(cursorQ<next.q-.00001){
          const bar=bars[barAt(cursorQ+.00001)], to=Math.min(next.q,bar.end);
          if(to<=cursorQ)break;
          ahead+=(to-cursorQ)/bar.unit;cursorQ=to;
        }
        if(ahead>cfg.preview+.00001 || (looping && q>=loop[0] && q<loop[1] && next.q>=loop[1]))break;
        fingers(next).forEach((f,s)=>{
          if(f===null || seen.has(s))return;
          seen.add(s);
          if(!Number.isInteger(f) || f<=0 || active[s]?.f===f || grip?.under.some(a=>a.s===s && a.f===f))return;
          future.push({f,s,d:handPlan.digits[next.tick]?.[s],tick:next.tick});
        });
      }
    }
    const key = JSON.stringify(future) + JSON.stringify(active) + '/' + e.tick + '/' + rest + '/' + grip?.at;
    if (lastBoard === key && !force) return;
    if (view.melody) {
      const current = rest || sustain ? null : melodyLabels.get(e.tick);
      if (current !== activeMelody) {
        activeMelody?.classList.remove('sounding');
        current?.classList.add('sounding');
        activeMelody = current;
      }
    }
    if (engrave || cfg.review) highlightHotel(rest || sustain ? -1 : e.tick);
    lastBoard = key;
    if (rest) {
      $('handGuide').title = '';
      $('handGuide').textContent = '左手　放松';
      $('board').setAttribute('aria-label', '休止');
    } else fingerSummary(active, e, grip);
    guide(e, rest, sustain);
    const info=lessonInfo(e,grip);
    $('lesson').textContent=rest?'休止':info[0];
    $('lesson').title='动作拆解 · '+info[2];
    $('lesson').setAttribute('aria-label',$('lesson').title);
    $('lesson').disabled=rest;
    const rightNow = picking.digits[e.tick],
      vel = levels(e);
    const side = cfg.showPicks ? 545 : 603;
    const marks = active.concat(grip?.under || []);
    const n = Math.max(12, ...marks.map((a) => +a?.f || 0)),
      base = engrave
        ? Math.max(
            n - 12,
            Math.min((e.b.high || 12) - 12, ...marks.filter((a) => a?.f > 0).map((a) => a.f - 1)),
          )
        : n - 12;
    const w = 620,
      x0 = 61,
      dx = (side - x0) / 12,
      cy = (s) => 19 + s * 22;
    let svg =
      '<svg viewBox="0 0 620 162" xmlns="http://www.w3.org/2000/svg" font-family="-apple-system, sans-serif" text-anchor="middle">';
    if (cfg.showPicks)
      svg +=
        '<path d="M556 10v128" stroke="#556885" opacity=".65"/><text x="587" y="152" fill="#87dfcf" font-size="12.5">右手</text>';
    for (let i = 0; i <= 12; i++) {
      const x = x0 + dx * i,
        f = i + base;
      svg +=
        '<path d="M' +
        x +
        ' 16v116" stroke="' +
        (i ? '#8693a8' : '#e3e8f0') +
        '" stroke-opacity="' +
        (i ? 0.48 : 0.92) +
        '" stroke-width="' +
        (i ? 1.35 : 4) +
        '"/>';
      if (i) {
        const center = x - dx / 2;
        svg += '<text x="' + center + '" y="152" fill="#b8c5da" font-size="12.5">' + f + '</text>';
        if ([0, 3, 5, 7, 9].includes(f % 12))
          for (const y of f % 12 ? [74] : [52, 96])
            svg += '<circle cx="' + center + '" cy="' + y + '" r="4.2" fill="#66768c" opacity=".68"/>';
      }
    }
    const fretX = (f) => x0 + dx * (f - base - 0.5);
    if (grip?.barre) {
      const [f, low, high, d] = grip.barre;
      const x = fretX(f),
        top = cy(high - 1),
        bottom = cy(low - 1);
      svg +=
        '<g class="barre" data-fret="' +
        f +
        '"><title>' +
        hand.labels[d] +
        '横按 ' +
        low +
        ' 至 ' +
        high +
        ' 弦 ' +
        f +
        ' 品</title>' +
        '<rect x="' +
        (x - 7) +
        '" y="' +
        (top - 7) +
        '" width="14" height="' +
        (bottom - top + 14) +
        '" rx="7" fill="#88b8ff" fill-opacity=".28" stroke="#aacfff" stroke-opacity=".58"/></g>';
    }
    function dot(a, s) {
      const touch = e.tech === 'NH' && (merry ? a.f === 5 : s < 2);
      const label = touch ? '轻触' : hand.labels[a.d],
        short = touch ? '触' : label[0];
      const title = s + 1 + '弦' + a.f + '品 · ' + label + ' · ' + (a.lit ? '当前音' : '预按或保持，无需再拨');
      return (
        '<g class="fingerDot" data-string="' +
        (s + 1) +
        '" data-fret="' +
        a.f +
        '" data-finger="' +
        a.d +
        '" data-state="' +
        (a.lit ? 'active' : a.state || 'held') +
        '" transform="translate(' +
        fretX(a.f) +
        ' ' +
        cy(s) +
        ')"><title>' +
        title +
        '</title>' +
        '<rect class="fretBody" x="-19.4" y="-9.7" width="38.8" height="19.4" rx="6.5"/>' +
        '<text class="fretNo" x="-9.3" y="4.7" font-size="13.6" font-weight="650">' +
        a.f +
        '</text>' +
        '<rect class="fingerBody" x=".5" y="-8.3" width="17.5" height="16.6" rx="5"/>' +
        '<text class="fingerName" x="9.2" y="4.7" font-size="13" font-weight="700">' +
        short +
        '</text></g>'
      );
    }
    for (let s = 0; s < 6; s++) {
      const y = cy(s),
        a = active[s];
      svg +=
        '<text x="15.5" y="' +
        (y + 4.6) +
        '" fill="#d3dded" font-size="13" font-weight="550">' +
        (s+1)+' '+names[s] +
        '</text><path d="M35 ' +
        y +
        'H' +
        side +
        '" stroke="#c3cee0" opacity=".74" stroke-width="' +
        (0.84 + s * 0.2) +
        '"/>';
      if (cfg.showPicks && a?.lit && rightNow[s]) {
        const code = rightNow[s],
          velLabel = right.steps[right.tier(vel[s])];
        const pickColor = ['s', 'l', 'h', 'n'].includes(code) ? '#d3d9ec' : '#84e2ca';
        const text = right.tags[code],
          letter = ['p', 'i', 'm', 'a'].includes(code) ? code.toUpperCase() + ' ' : '';
        svg +=
          '<g class="pickDot" data-string="' +
          (s + 1) +
          '" data-pick="' +
          code +
          '" transform="translate(587 ' +
          y +
          ')"><title>' +
          (s + 1) +
          '弦 · ' +
          right.labels[code] +
          ' · ' +
          velLabel +
          ' ' +
          vel[s] +
          '</title><rect x="-23" y="-9.4" width="46" height="18.8" rx="6" fill="' +
          pickColor +
          '"/><text fill="#0e3b40" y="4.8" font-weight="700" font-size="13.6">' +
          letter +
          text +
          '</text></g>';
      }
      if (a) {
        const x = a.f === 'X' || a.f === 0 ? 42 : x0 + dx * (a.f - base - 0.5);
        if (cfg.showHands && a.d) {
          svg += dot(a, s);
          continue;
        }
        svg +=
          '<g transform="translate(' +
          x +
          ' ' +
          y +
          ')" opacity="' +
          (a.lit ? 1 : 0.7) +
          '"><circle r="10" fill="' +
          (a.lit ? '#3779ff' : '#526b94') +
          '" stroke="' +
          (a.lit ? '#d9e7ff' : '#7992bb') +
          '" stroke-width="1.4"/><text fill="white" y="4.6" font-size="13" font-weight="650">' +
          a.f +
          '</text></g>';
      }
    }
    if (grip) for (const a of grip.under) svg += dot(a, a.s);
    let outside=[];
    for(const {s,f,d} of future){
      if(f<=base || f>base+12){outside.push((s+1)+'弦'+f+'品');continue;}
      const digit=['','食','中','无','小','拇'][d]||'';
      svg+='<g class="nextContact" transform="translate('+fretX(f)+' '+cy(s)+')"><title>即将按下 '+(s+1)+'弦'+f+'品 '+(hand.labels[d]||'')+'</title><rect x="-18" y="-9" width="36" height="18" rx="6" fill="#422d20" stroke="#ffc071" stroke-dasharray="4 2" stroke-width="1.5"/><text y="4.3" font-size="12" font-weight="600" fill="#ffd195">'+f+digit+'</text></g>';
    }
    if(outside.length)svg+='<text x="310" y="11" fill="#ffc071" font-size="11">将换把 · '+outside.join(' ')+'</text>';
    $('board').innerHTML = svg + '</svg>';
  }
  const marked = new Map();
  const melodyLabels = new Map();
  let tune, activeMelody;
  let activeChord;
  function updateChordControl() {
    act('chordMode', view.chords);
    const title = view.chords ? '隐藏和弦  C' : '显示和弦走向（推定）  C';
    $('chordMode').title = title;
    $('chordMode').setAttribute('aria-label',title);
  }
  $('chordMode').onclick = () => {
    view.chords = !view.chords;
    saveView();
    updateChordControl();
    layout();
  };
  const chordAt = (b, local) => {
    if (!view.chords) return null;
    const chords = b.chords;
    const chord = chords[indexAt(chords, local + 1e-6, c => c.local)];
    return chord && chord.local <= local + 1e-6 ? chord : null;
  };
  const chordText=chord=>!merry || cfg.chordText==='real' ? chord.name : cfg.chordText==='both'?chord.shape+' · '+chord.name:chord.shape;
  let stopAudition;
  function chordCard(b,chord,index=0) {
    closePop();opener=chord.el;opened='diagram';
    const variations=window.Chords.variations(song,b.n,chord);
    const voice=variations[index];
    if(!voice)return;
    const frets=voice.frets, start=Math.max(1,Math.max(...frets)-3);
    const first= Math.min(start,...frets.filter(n=>n>0));
    const rows=Math.max(4,Math.max(...frets)-first+1);
    let art='<svg class="chordMap" viewBox="0 0 240 '+(64+rows*25)+'" role="img" aria-label="六弦至一弦 '+frets.map(f=>f===null?'不弹':f+'品').join('、')+'">';
    for(let f=0;f<=rows;f++){
      const y=32+25*f;
      art+='<path d="M37 '+y+'h165" stroke="currentColor" stroke-width="'+(f===0 && first===1?4:1)+'"/>';
      if(f<rows)art+='<text x="18" y="'+(y+17)+'">'+(first+f)+'</text>';
    }
    frets.forEach((f,i)=>{
      const x=37+i*33, y=32+(f-first+.5)*25;
      art+='<path d="M'+x+' 32v'+rows*25+'" stroke="currentColor"/><text x="'+x+'" y="'+(52+rows*25)+'">'+(6-i)+'弦</text>';
      if(!f)art+='<text x="'+x+'" y="21" font-size="17">'+(f===null?'×':'○')+'</text>';
      else art+='<circle cx="'+x+'" cy="'+y+'" r="10" fill="#265ce5"/><text x="'+x+'" y="'+(y+4)+'" style="fill:white">'+f+'</text>';
    });
    box(merry?'按 '+chord.shape+' · 实音 '+chord.name:chord.name+' · 参考按法',
      '<div class="lessonTag">构成音　'+chord.tones.map(t=>t.name).join('　')+(chord.bass?' · 低音 '+chord.bass:'')+'</div>'+art+'</svg>'+
      small('○ 空弦　× 不弹　数字为'+(merry?'夹三品后的相对':'')+'品位。示范完整和弦，实际分解以指板为准。')+
      '<div class="multi">'+btn('hearChord','试听和弦','primary')+btn('closeChord','回到谱面')+'</div>');
    if(variations.length>1){
      const list=node('div','multi',pop);
      variations.forEach((_,i)=>{
        const el=node('button',i===index?'on':'',list);el.textContent=i?'按法 '+(i+1):'常用';
        el.onclick=()=>chordCard(b,chord,i);
      });
    }
    $('hearChord').onclick=()=>{
      unlock();v.pause();endCount();stopAudition?.();
      if(!cfg.master)return toast('当前总音量为零');
      stopAudition=GuitarSynth.audition(ctx,masterBus,voice.notes);
    };
    $('closeChord').onclick=closePop;
    place();
    if(pop.getBoundingClientRect().top<opener.getBoundingClientRect().bottom && pop.getBoundingClientRect().bottom>opener.getBoundingClientRect().top){
      pop.style.left=Math.max(10,opener.getBoundingClientRect().left-pop.offsetWidth-20)+'px';
    }
  }
  function chordRow(row, avail, sum) {
    const ends = [];
    let left = 0;
    const size = clip(Math.round(13 * cfg.zoom / 100), 12, 16);
    for (const b of row) {
      b.chords = view.chords ? window.Chords.forBar(song, b) : [];
      const width = avail * b.w / sum;
      for (const chord of b.chords) {
        const x = lerp(b.coords,chord.local);
        const half = Math.min(width / 2, size * 0.39 * chordText(chord).length + 6);
        // Keep text inside its bar and stagger close changes on narrow staves.
        const center = clip(x * width,half,width - half);
        let lane = 0;
        while (ends[lane] > left + center - half) lane++;
        ends[lane] = left + center + half + 3;
        Object.assign(chord,{ x:center / width, size, top:29 + lane * (size + 9) });
      }
      left += width;
    }
    return ends.length ? ends.length * (size + 9) + 3 : 0;
  }
  function printChords(b) {
    for (const chord of b.chords) {
      const label = node('span','chordLabel',b.el);
      label.dataset.beat = chord.beat;
      label.style.cssText = 'left:' + chord.x * 100 + '%;top:' + chord.top + 'px;font-size:' + chord.size + 'px';
      label.textContent = chordText(chord);
      label.style.maxWidth='100%';
      label.tabIndex=0;label.setAttribute('role','button');
      label.onkeydown=ev=>{
        if(!['Enter',' '].includes(ev.key))return;
        ev.preventDefault();ev.stopPropagation();seekQ(b.start+chord.local);chordCard(b,chord);
      };
      const caption = chord.name + ' · 构成音 ' + chord.tones.map(t => t.name).join('  ') +
        (chord.bass ? ' · 低音 ' + chord.bass : '') + (merry ? ' · 夹 3 品，按 ' + chord.shape + ' 指型' : '') +
        ' · 第 ' + b.n + ' 小节第 ' + chord.beat + ' 拍 · 推定和声';
      label.title = caption;
      label.setAttribute('aria-label',caption);
      chord.el = label;
    }
  }
  function updateMelodyControl() {
    act('melody', view.melody);
    const reference = window.Melody.reference(song, currentBar?.n || 1);
    $('melody').querySelector('span').textContent = view.melody && view.numbered ? '简谱 ' + reference : '旋律音';
    $('melody').title = view.melody ? '隐藏旋律音  T' : '显示推定的主旋律音  T';
    $('melody').setAttribute('aria-label', $('melody').title);
  }
  function setMelody(visible, numbered = view.numbered) {
    view.melody = visible;
    view.numbered = numbered;
    saveView();
    updateMelodyControl();
    layout();
  }
  $('melody').onclick = () => setMelody(!view.melody);
  // Keep note labels on their onset. Use another lane when adjacent labels
  // would collide, even in the original PDF's dense tremolo systems.
  function melodyRow(row, avail, sum, chordHeight) {
    if (!view.melody) return 0;
    const ends = [];
    let offset = 0;
    const size = clip(Math.round(12 * cfg.zoom / 100), 11, 15);
    const height = size + (view.numbered ? 16 : 6);
    for (const b of row) {
      b.melody = [];
      for (const [tick] of b.notes) {
        const note = tune.get(tick);
        if (!note) continue;
        const x = (offset + note.x * b.w) * avail / sum;
        const width = size * (view.numbered ? 1.55 : note.name.length === 2 ? 1.8 : 2.32) + 3;
        let lane = 0;
        while (ends[lane] > x - width / 2) lane++;
        ends[lane] = x + width / 2;
        b.melody.push({note, size, top:29 + chordHeight + lane * height + height / 2});
      }
      offset += b.w;
    }
    return ends.length ? ends.length * height + 9 : 0;
  }
  function printMelody(b) {
    const ref = window.Melody.reference(song,b.n);
    if (view.numbered && (b.n === 1 || ref !== window.Melody.reference(song,b.n - 1))) {
      node('span', 'keyChange', b.el.querySelector('.mLabel')).textContent = ref;
    }
    for (const { note, size, top } of b.melody) {
      const label = node('span', 'melodyNote', b.el);
      label.style.cssText = 'left:' + note.x * 100 + '%;top:' + top + 'px;font-size:' + size + 'px';
      label.dataset.tick = note.tick;
      label.dataset.string = note.s + 1;
      label.textContent = view.numbered ? note.degree : note.name;
      if (view.numbered && note.octave) {
        label.dataset.dots = Array(Math.abs(note.octave)).fill('•').join('\n');
        label.classList.add(note.octave > 0 ? 'octaveUp' : 'octaveDown');
      }
      const octave = !note.octave ? '' : (note.octave > 0 ? '高' : '低') + Math.abs(note.octave) + '个八度';
      const caption = note.name + ' · ' + ref + ' · ' + note.degree + octave + ' · ' +
        (note.s + 1) + '弦' + note.fret + '品' + (merry ? '（夹 3 品）' : '') + ' · 推定旋律';
      const chord = chordAt(b,note.tick / 960 - b.start);
      label.title = caption + (chord ? ' · ' + chord.name +
        (chord.tones.some(t => t.pc === note.midi % 12) ? ' 和弦内音' : ' 和弦外音') : '');
      label.setAttribute('aria-label',label.title);
      melodyLabels.set(note.tick,label);
    }
  }
  let highlighted = -1;
  // Each string is laid out against the original engraved note centres.
  // Resize the staff, retaining the proportions of the characters.
  function printHotel(b, h, off, pixels) {
    const gap = (b.gap * h) / b.h,
      xScale = pixels / b.w;
    for (const [tick, x, f] of b.notes) {
      if (!f) continue;
      const curr = fingers({ tick, f }),
        group = [];
      const tech = piece.tech?.[tick];
      if (tech) {
        const tag = node('span', 'articulation', b.el);
        tag.style.cssText =
          'left:' +
          (x / b.w) * 100 +
          '%;top:' +
          (off + (24 * h) / b.h) +
          'px;font-size:' +
          Math.min(gap * 0.75, Math.max(9, xScale * 39)) +
          'px';
        tag.textContent = tech === 'AH' ? 'A.H.' : tech === 'NH' ? 'N.H.' : tech;
      }
      for (let i = 0; i < 6; i++) {
        const fret = curr[i];
        if (fret === null && f[i] === null) continue;
        const cell = node('span', 'hotelNote', b.el);
        const y = off + ((b.top + i * b.gap) * h) / b.h;
        const size = Math.min(gap * 1.05, Math.max(12, xScale * (fret >= 10 ? 54 : 58)));
        cell.style.cssText = 'left:' + (x / b.w) * 100 + '%;top:' + y + 'px;font-size:' + size + 'px';
        cell.dataset.string = i + 1;
        cell.dataset.tick = tick;
        if (tune?.get(tick)?.s === i) cell.classList.add('melodyFret');
        if (canon && cfg.review && revisions[tick] && piece.oldFrets[tick]?.[i] !== fret)
          cell.classList.add('revisedNote');
        if (canon && piece.links?.[tick]?.[i] === 'n' && fret === f[i]) {
          cell.style.fontSize = size * 0.74 + 'px';
          cell.textContent = '(' + fret + ')';
          group.push(cell);
          continue;
        }
        if (fret !== f[i]) {
          cell.classList.add('personal');
          if (fret === null) {
            cell.classList.add('removed');
            cell.style.width = (f[i] >= 10 ? 75 : 50) * xScale + 'px';
            continue;
          }
        }
        cell.textContent = fret;
        group.push(cell);
      }
      marked.set(tick, group);
    }
  }
  function highlightHotel(tick) {
    if (highlighted === tick) return;
    marked.get(highlighted)?.forEach((el) => el.classList.remove('now'));
    highlighted = tick;
    marked.get(highlighted)?.forEach((el) => el.classList.add('now'));
  }
  function addEdits(b, h, off) {
    // Keep tremolo digits the same size even when an entire PDF system fits into a narrow pane.
    const tremolo = b.n >= 169 && b.n <= 184;
    for (const [tick, x, f] of b.notes)
      if (f && (tremolo || altered(tick))) {
        const modified = altered(tick) || f;
        for (let s = 0; s < 6; s++)
          if (f[s] !== modified[s] || (tremolo && f[s] != null)) {
            const cell = node('span', f[s] === modified[s] ? 'tabDigit' : 'correction', b.el),
              y = ((b.top + s * b.gap) / b.h) * h + off;
            cell.style.cssText =
              'top:' + y + 'px;left:' + (x / b.w) * 100 + '%;font-size:' + ((h * b.gap) / b.h) * 0.99 + 'px';
            if (modified[s] === null) cell.classList.add('erased');
            else cell.textContent = modified[s];
            const two = Math.max(+f[s] || 0, +modified[s] || 0) >= 10;
            const relativeWidth = (100 * (two ? 90 : 64)) / b.w;
            if (modified[s] === null) cell.style.width = relativeWidth + '%';
            else
              cell.style.width =
                'max(' +
                ((two ? 1.85 : tremolo ? 1.03 : 1.24) * h * b.gap) / b.h +
                'px,' +
                (100 * (two ? 70 : 34)) / b.w +
                '%)';
          }
      }
  }
  function layout() {
    const engrave = !canon || cfg.review;
    document.body.classList.toggle('hotel', engrave);
    const padX = parseFloat(getComputedStyle(lines).paddingRight);
    const avail = Math.floor(paper.clientWidth - 2 * padX - 17);
    if (avail < 50) return;
    // At 100% leave room for all six strings even in the shortest tile.
    // Preserve horizontal beat positions and honour manual zoom.
    const heightLimit = Math.max(10, paper.clientHeight / 6.15) * cfg.zoom / 100 / 42.276;
    let gap = (15.7 * cfg.zoom) / 100,
      rows = [],
      start = 0;
    while (start < bars.length) {
      let width = 0,
        stop = start;
      while (stop < bars.length) {
        const b = bars[stop],
          den = (!engrave && b.n >= 169 && b.n <= 184 ? 1900 : b.w) / b.gap;
        if (stop > start && ((width + den) * gap > avail * 1.16 || (!engrave && b.n >= 169 && b.n <= 185)))
          break;
        width += den;
        stop++;
      }
      rows.push(bars.slice(start, stop));
      start = stop;
    }
    if(lab?.focus){rows=lab.focusRows(rows);gap=Math.min(28,gap*1.45);}
    const root = document.createDocumentFragment();
    highlighted = -1;
    lastBoard = '';
    marked.clear();
    melodyLabels.clear();
    activeMelody = null;
    activeChord = null;
    if (!view.melody) tune = null;
    else tune ??= voices;
    for (const row of rows) {
      const r = node('div', 'line', root),
        sum = row.reduce((s, b) => s + b.w, 0);
      const dense = !engrave && row[0].n >= 169 && row[0].n <= 184;
      const unit = Math.min(heightLimit, dense
        ? Math.min(gap, avail / 19) / 42.276
        : clip(avail / sum, (gap / 42.276) * 0.87, (gap / 42.276) * 1.12));
      if (!engrave && row[0].n === 185)
        r.style.maxWidth = Math.min(avail, Math.round(sum * unit * 1.12)) + 'px';
      const tall = engrave || row.some((b) => b.n >= 18 && b.n <= 184),
        h = unit * 456,
        chordHeight = chordRow(row,avail,sum),
        extra = chordHeight + melodyRow(row, avail, sum, chordHeight),
        off = (engrave ? 28 : 22) + extra,
        rowH = Math.round(off + h * (tall ? 0.98 : 0.75) + 10);
      r.style.height = rowH + 'px';
      if (extra) {
        r.classList.add('withMelody');
        r.style.setProperty('--melody-offset', extra + 'px');
      }
      for (let i = 0; i < 6; i++) {
        const label = node('div', 'tune', r);
        label.style.top = off + (72 + i * 42.276) * unit - 5.5 + 'px';
        label.textContent = names[i];
      }
      for (const b of row) {
        const el = node('div', 'measure', r);
        b.el = el;
        el.dataset.n = b.n;
        el.style.width = (b.w / sum) * 100 + '%';
        el.setAttribute('aria-label', '第 ' + b.n + ' 小节');
        const im = node('img', '', el);
        im.src =
          (engrave ? song + '-tabs/' : 'tabs/') + String(b.n).padStart(3, '0') + (engrave ? '.svg' : '.png');
        im.draggable = false;
        im.alt = '';
        im.style.height = h + 'px';
        im.style.top = off + 'px';
        if (!tall) im.style.clipPath = 'inset(0 0 26% 0)';
        const label = node('div', 'mLabel', el),
          bpm = merry ? b.bpm : (hotel ? { 1: 69, 81: 77 } : { 1: 138, 184: 100, 185: 80, 186: 70 })[b.n];
        label.innerHTML = b.n + (bpm ? ' <span>谱面 ♩ = ' + bpm + '</span>' : '');
        if ((hotel && b.n >= 113 && b.n <= 119) || (merry && b.n >= 138 && b.n <= 143))
          node('span', '', label).textContent = '重奏';
        const marks = node('div', 'beatMarks', el);
        for (let beat = 0; beat < b.num; beat++) {
          const m = node('span', '', marks);
          m.style.left = lerp(b.coords, beat * b.unit) * 100 + '%';
          m.style.bottom = '8px';
          m.textContent = beat + 1;
        }
        if (engrave) printHotel(b, h, off, (avail * b.w) / sum);
        else addEdits(b, h, off);
        if (view.chords) printChords(b);
        if (view.melody) printMelody(b);
      }
    }
    lines.replaceChildren(root);lab?.decorate();
    currentBar = null;
    lastBeat = -1;
    renderLoop();
    draw(rawTime, true);
    bringIntoView(false);
    $('scale').textContent = cfg.zoom + '%';
    $('larger').disabled = cfg.zoom >= 150;
    $('smaller').disabled = cfg.zoom <= 70;
  }
  function bringIntoView(smooth = false) {
    if (!currentBar) return;
    const row = currentBar.el.parentElement,
      top = row.offsetTop,
      bottom = top + row.offsetHeight,
      y = paper.scrollTop;
    if (top < y - 4 || bottom > y + paper.clientHeight + 3) {
      // In short tiles the title, chords and rhythm can take more than one
      // viewport. Keep the strings visible first, including on the last line.
      const labels = row.querySelectorAll('.tune');
      const margin = Math.min(90, paper.clientHeight * .14);
      const start = row.offsetHeight > paper.clientHeight && labels.length===6
        ? top + (labels[0].offsetTop + labels[5].offsetTop + labels[0].offsetHeight - paper.clientHeight)/2
        : top - Math.min(margin,paper.clientHeight - row.offsetHeight);
      paper.scrollTo({
        top: Math.max(0,start),
        behavior: smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'instant',
      });
    }
  }
  function checkBack() {
    if (!currentBar) return;
    const r = currentBar.el.getBoundingClientRect(),
      p = paper.getBoundingClientRect();
    $('back').hidden = r.bottom > p.top + 34 && r.top < p.bottom - 34;
  }
  paper.onscroll = checkBack;
  function followState(paused) {
    suspendScroll = !!(cfg.auto && paused);
    act('follow',cfg.auto && !suspendScroll);
    $('follow').classList.toggle('waiting',suspendScroll);
    $('followLabel').textContent=suspendScroll ? '恢复跟随' : '跟随';
    $('follow').title = suspendScroll ? '手动浏览中，点此返回当前小节并恢复跟随' : (cfg.auto?'关闭自动跟随':'开启自动跟随');
    $('follow').setAttribute('aria-label',$('follow').title);
  }
  for (const ev of ['wheel','touchmove']) paper.addEventListener(ev,()=>followState(true),{passive:true});
  $('back').onclick = () => {followState(false);bringIntoView(true);};
  $('follow').onclick = () => {
    cfg.auto = suspendScroll || !cfg.auto;
    followState(false);
    if (cfg.auto) bringIntoView(true);
    save();
  };
  function changeScale(x) {
    cfg.zoom = clip(x, 70, 150);
    save();
    layout();
  }
  $('smaller').onclick = () => changeScale(cfg.zoom - 10);
  $('larger').onclick = () => changeScale(cfg.zoom + 10);
  $('scale').onclick = () => changeScale(100);
  function spot(ev, edge = false) {
    let el = document
      .elementFromPoint(clip(ev.clientX, 0, innerWidth - 1), clip(ev.clientY, 0, innerHeight - 1))
      ?.closest('.measure');
    if (!el) return null;
    const b = bars[+el.dataset.n - 1],
      r = el.getBoundingClientRect(),
      x = (ev.clientX - r.left) / r.width;
    let q = b.grid.reduce((a, c) =>
      Math.abs(lerp(b.coords, c) - x) < Math.abs(lerp(b.coords, a) - x) ? c : a,
    );
    const hit = ev.target.closest('.chordLabel');
    if (hit && !edge && el.contains(hit)) q = (+hit.dataset.beat - 1) * b.unit;
    if (edge && x > 0.99) q = b.grid.at(-1);
    return { b, chord:hit && b.chords.find(c=>c.el===hit), q: q + b.start, x: lerp(b.coords, q), label: ev.target.closest('.mLabel') !== null };
  }
  // Loop intervals are half-open. Both grips snap to actual boundaries, so
  // revisiting the same boundary never extends the loop by an extra note.
  const loopHint = node('div', 'loopHint', document.body);
  loopHint.hidden = true;
  function addGrip(container, edge) {
    const grip = node('span', 'loopGrip', container);
    grip.dataset.edge = edge;
    grip.title = edge ? '拖动调整循环终点' : '拖动调整循环起点';
  }
  addGrip($('cycle'), 0);
  addGrip($('cycle'), 1);
  function startResize(ev) {
    const grip = ev.target.closest('.loopGrip');
    if (!grip || !looping || !loop) return false;
    if(lessonReturn){toast('请先结束动作慢练，再调整循环');return true;}
    ev.preventDefault();
    const edge = +grip.dataset.edge;
    const host = ev.currentTarget;
    // The band can move to another bar and be replaced mid-drag. Capture
    // on the persistent container, never on the disposable grip.
    if (ev.isTrusted) host.setPointerCapture(ev.pointerId);
    drag = { host, edge, id: ev.pointerId, oldLoop: loop, x: ev.clientX, y: ev.clientY,
      select: false, resume: false, scroll: 0 };
    hoverLine.remove();
    $('hoverTime').hidden = true;
    return true;
  }
  function scoreBoundary(x, y) {
    const bounds = paper.getBoundingClientRect();
    const hit = document.elementFromPoint(
      clip(x, bounds.left + 1, bounds.right - 12),
      clip(y, bounds.top + 1, bounds.bottom - 1),
    );
    let el = hit?.closest('.measure');
    if (!el) {
      // Take the nearest bar when the pointer is in the margin of a row.
      const row = document.elementFromPoint(bounds.left + bounds.width / 2,
        clip(y, bounds.top + 1, bounds.bottom - 1))?.closest('.line');
      if (!row) return null;
      el = x < bounds.left + bounds.width / 2 ? row.querySelector('.measure') : row.lastElementChild;
    }
    const bar = bars[+el.dataset.n - 1], r = el.getBoundingClientRect();
    const ratio = (x - r.left) / r.width;
    const at = (q) => lerp(bar.coords, q);
    const closest = bar.grid.reduce((a, q) =>
      Math.abs(at(q) - ratio) < Math.abs(at(a) - ratio) ? q : a, bar.beats);
    return bar.start + closest;
  }
  function resizeAtPointer() {
    const { edge, host, oldLoop, px, py } = drag;
    let q;
    if (host === lines) {
      q = scoreBoundary(px, py);
      if (q === null) return;
    } else {
      const t = time(oldLoop[edge]) + (px - drag.x) * duration / host.getBoundingClientRect().width;
      const n = indexAt(grid, quarter(t), (v) => v);
      q = grid[n];
      if (n + 1 < grid.length && time(grid[n + 1]) - t < t - time(q)) q = grid[n + 1];
    }
    const [a, b] = oldLoop;
    q = edge ? Math.max(q, nextGrid(a)) : Math.min(q, grid[indexAt(grid, b - 0.00001, (v) => v)]);
    if (q !== loop[edge]) {
      loop = edge ? [a, q] : [q, b];
      renderLoop();
    }
    const last = grid[indexAt(grid, loop[1] - 0.00001, (v) => v)];
    loopHint.textContent = fmtQ(loop[0]) + '  至  ' + fmtQ(last);
    loopHint.hidden = false;
    const half = loopHint.offsetWidth / 2 + 8;
    loopHint.style.left = clip(px, half, innerWidth - half) + 'px';
    loopHint.style.top = clip(py - 46, 8, innerHeight - 42) + 'px';
  }
  function scrollResize() {
    const r = paper.getBoundingClientRect(), y = drag.py;
    const dy = clip(y - clip(y, r.top + 20, r.bottom - 20), -12, 12);
    drag.scroll = 0;
    if (!dy) return;
    const before = paper.scrollTop;
    paper.scrollTop += dy;
    if (paper.scrollTop === before) return;
    resizeAtPointer();
    drag.scroll = requestAnimationFrame(scrollResize);
  }
  function finishResize(cancel) {
    const d = drag;
    drag = null;
    cancelAnimationFrame(d.scroll);
    if (d.host.hasPointerCapture(d.id)) d.host.releasePointerCapture(d.id);
    document.body.classList.remove('resizingLoop');
    loopHint.hidden = true;
    if (!d.select) return;
    if (cancel) {
      loop = d.oldLoop;
      renderLoop();
    } else if (loop[0] !== d.oldLoop[0] || pos < loop[0] || pos >= loop[1]) {
      seekQ(loop[0]);
    }
    renderLoop();
    if (d.resume) v.play().catch(() => toast('已暂停，按空格继续'));
  }
  function cancelResize() {
    if (drag?.host) finishResize(true);
  }
  window.addEventListener('blur', cancelResize);
  for (const host of [lines, $('track')]) {
    host.addEventListener('lostpointercapture', (e) => {
      if (drag?.host === host && e.pointerId === drag.id) cancelResize();
    });
  }
  lines.onpointerdown = (ev) => {
    if (ev.button !== 0 || drag || startResize(ev)) return;
    const z = spot(ev);
    if (!z) return;
    hoverLine.remove();
    drag = { from: z, to: z, x: ev.clientX, y: ev.clientY, select: false, oldLoop: loop, oldOn: looping };
    if (ev.pointerType !== 'touch') ev.preventDefault();
  };
  lines.onpointermove = (ev) => {
    const z = spot(ev);
    if (z && !drag) {
      z.b.el.append(hoverLine);
      hoverLine.style.left = z.x * 100 + '%';
    }
  };
  lines.onpointerleave = () => hoverLine.remove();
  document.addEventListener('pointermove', (ev) => {
    if (!drag) return;
    if (drag.host) {
      if (ev.pointerId !== drag.id) return;
      if (!drag.select) {
        if (Math.hypot(ev.clientX - drag.x, ev.clientY - drag.y) < 2) return;
        drag.select = true;
        drag.resume = !v.paused;
        endCount();
        v.pause();
        document.body.classList.add('resizingLoop');
      }
      drag.px = ev.clientX;
      drag.py = ev.clientY;
      resizeAtPointer();
      if (drag.host === lines && !drag.scroll) drag.scroll = requestAnimationFrame(scrollResize);
      return;
    }
    if (!drag.select && Math.hypot(ev.clientX - drag.x, ev.clientY - drag.y) < 6) return;
    const z = spot(ev, true);
    if (!z) return;
    if (!drag.select) {
      if(lessonReturn)finishLesson();
      endCount();
      v.pause();
      hoverLine.remove();
      drag.select = true;
    }
    drag.to = z;
    const whole = drag.from.label || ev.shiftKey;
    let a = Math.min(z.q, drag.from.q),
      b = Math.max(z.q, drag.from.q);
    loop = whole ? [bars[barAt(a)].start, bars[barAt(b)].end] : [a, nextGrid(b)];
    looping = true;
    renderLoop();
  });
  document.addEventListener('pointerup', (ev) => {
    if (!drag) return;
    if (drag.host) {
      if (ev.pointerId === drag.id) finishResize(false);
      return;
    }
    const { select, from } = drag;
    drag = null;
    if (select) {
      if(cfg.ramp)rate(cfg.begin/100);
      renderLoop();seekQ(loop[0]);
      toast('循环已选中，按空格播放');
    } else {
      seekQ(from.label ? from.b.start : from.q);
      if(from.chord)chordCard(from.b,from.chord);
    }
  });
  document.addEventListener('pointercancel', (ev) => {
    if (drag?.host) {
      if (ev.pointerId === drag.id) cancelResize();
      return;
    }
    if (drag) {
      loop = drag.oldLoop;
      looping = drag.oldOn;
      drag = null;
      renderLoop();
    }
  });
  let lessonReturn=null;
  function finishLesson(){
    if(!lessonReturn)return;
    v.pause();endCount();
    const old=lessonReturn;lessonReturn=null;
    $('returnLesson').hidden=true;
    loop=old.loop;looping=old.looping;renderLoop();rounds=old.rounds;rate(old.speed);remember(true);
  }
  $('returnLesson').onclick=finishLesson;
  let rounds=0, lastSpan='';
  function showRound() {
    $('round').hidden=!looping;
    $('round').textContent=(cfg.lock?'锁定 · ':'')+'第 '+(rounds+1)+' 轮'+(cfg.ramp ? (cfg.speed*100>=cfg.goal?' · 达标':' · ↗'+cfg.goal+'%'):'');
  }
  function renderLoop() {
    lab?.training?.checkRange();lab?.filter();
    const span=looping&&loop ? loop.join(',') : '';
    if(span!==lastSpan && !drag){rounds=0; lastSpan=span;}
    showRound();
    lines.querySelectorAll('.loopband').forEach((e) => e.remove());
    act('loop', looping);
    remember(true);
    $('loopLabel').classList.toggle('long',looping);
    $('loopLabel').textContent = '循环';
    $('loop').title = '循环当前小节或所选片段  L';
    const cy = $('cycle');
    cy.style.display = 'none';
    if (!looping || !loop) { $('loop').setAttribute('aria-label',$('loop').title);return; }
    const [a, b] = loop,
      first = barAt(a) + 1,
      last = barAt(b - 0.0001) + 1;
    $('loopLabel').textContent = rangeText(a,b);

    $('loop').title=(cfg.lock?'锁定循环 · ':'循环 · ')+fmtQ(a)+' 至 '+fmtQ(grid[indexAt(grid,b-0.00001,x=>x)])+'（含）';
    $('loop').setAttribute('aria-label',$('loop').title);
    for (let n = first; n <= last; n++) {
      const bar = bars[n - 1],
        s = bar.start,
        el = node('div', 'loopband', bar.el);
      el.style.left = (a <= s ? 0 : lerp(bar.coords, a - s) * 100) + '%';
      el.style.right = (b >= bar.end ? 0 : 100 - lerp(bar.coords, b - s) * 100) + '%';
      el.classList.toggle('a', n === first);
      el.classList.toggle('b', n === last);
      if (n === first) addGrip(el, 0);
      if (n === last) addGrip(el, 1);
    }
    cy.style.display = 'block';
    cy.style.left = (time(a) / duration) * 100 + '%';
    cy.style.width = ((time(b) - time(a)) / duration) * 100 + '%';
  }
  // The video clock drives notation, the synthesizer and the click, including tempo changes.
  let ctx,
    masterBus, clickBus,
    midiBus,
    synth,
    scheduled = null,
    timer = 0,
    delayed = 0,
    rolling = false,
    clicks = new Set(),
    lastSeek = -1,
    requested = null, pendingSeek = null, retrySeek=0, recovering=false;
  // WebKit can drop seeked when several identical video seeks overlap.
  // Draw the latest score position immediately, then decode only the last target.
  function requestFrame(t){
    requested=t;
    if(v.readyState<1)return;
    if(v.seeking){pendingSeek=t;return;}
    pendingSeek=null;
    if(Math.abs(t-v.currentTime)<.0001){requested=null;return;}
    v.currentTime=t;
    clearTimeout(retrySeek);
    // A pause in the same event as a seek can stall AVFoundation.
    // Reload a stalled local decoder once. Metadata restores the latest target.
    if(!recovering)retrySeek=setTimeout(()=>{
      if(!v.seeking || requested===null || !v.paused || countIn || recovering)return;
      recovering=true; pendingSeek=null;v.load();
    },850);
  }
  function unlock() {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
      masterBus = ctx.createGain(); masterBus.gain.value=cfg.master/100; masterBus.connect(ctx.destination);
      clickBus = ctx.createGain();
      clickBus.connect(masterBus);
      midiBus = ctx.createGain();
      midiBus.connect(masterBus);
      synth = new GuitarSynth(ctx, midiBus);
      synth.part=voiceFor;synth.levels=cfg;
      synth.strength = gainFor;
      synth.currentFrets = (t) => (byTick.has(t) ? fingers(byTick.get(t)) : null);
      synth.articulations = (t) => picking.digits[t];
      synth.overrides = override;
      clickBus.gain.value = cfg.click / 100;
      midiBus.gain.value = cfg.midi / 100;
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => toast('请再点一次播放以启用音频'));
  }
  function silence() {
    synth?.stop();
    scheduled = null;
    for (const n of clicks)
      try {
        n.stop();
      } catch {}
    clicks.clear();
  }
  function pulse(t, strong) {
    const o = ctx.createOscillator(),
      a = ctx.createGain();
    o.connect(a);
    a.connect(clickBus);
    const start = Math.max(t, ctx.currentTime);
    o.frequency.setValueAtTime(strong ? 1510 : 1000, start);
    o.frequency.exponentialRampToValueAtTime(strong ? 1140 : 750, start + 0.04);
    a.gain.setValueAtTime(0.0001, start);
    a.gain.exponentialRampToValueAtTime(strong ? 0.43 : 0.33, start + 0.001);
    a.gain.exponentialRampToValueAtTime(0.0001, start + 0.06);
    o.start(start);
    o.stop(start + 0.065);
    clicks.add(o);
    o.onended = () => {
      clicks.delete(o);
      o.disconnect();
      a.disconnect();
    };
  }
  function schedule() {
    if (
      !ctx ||
      (!metro && !lab?.training?.active && !cfg.midi) ||
      !rolling ||
      v.paused ||
      v.seeking ||
      countIn ||
      ctx.state !== 'running'
    )
      return;
    const t = v.currentTime,
      r = v.playbackRate,
      now = ctx.currentTime;
    if (t + 0.13 * r < time(0) || t > time(total) + 0.05) return;
    const at = (q) => now + (time(q) - t) / r;
    let a = scheduled ?? quarter(t - Math.min(0.042, 0.055 * r)) - 0.00002;
    if (looping) a = Math.max(loop[0] - 0.00002, a);
    const end = Math.min(quarter(t + 0.118 * r), looping ? loop[1] - 0.000001 : total);
    if (a >= end) return;
    if (metro || lab?.training?.active) {
      for (let j = indexAt(beats, a, (x) => x); j < beats.length && beats[j] < end; j++) {
        const q = beats[j];
        if (q >= a && !lab?.training?.skip(q) && (!merry || q < 666.5)) pulse(at(q), cfg.accent && downbeats.has(q));
      }
    }
    if (cfg.midi) {
      if (scheduled === null && a > 0) synth.resumeAt(a, at);
      synth.schedule(a, end, at);
    }
    scheduled = end;
  }
  function rate(n) {
    endCount();
    n = clip(Math.round(n * 100) / 100, 0.25, 2);
    cfg.speed = n;
    v.defaultPlaybackRate = n;
    v.playbackRate = n;
    v.preservesPitch = true;
    if ('webkitPreservesPitch' in v) v.webkitPreservesPitch = true;
    $('speed').textContent = rateText(n);showRound();
    silence();
    lastBeat = -1;
    draw(rawTime);
    save();
  }
  function mix() {
    v.volume = lab?.training?.quiet ? 0 : cfg.video * cfg.master / 10000;
    $('mute').innerHTML = icon(!cfg.master ? 'VolumeX' : cfg.master <= 40 ? 'Volume1' : 'Volume2');
    $('mute').title = cfg.master ? '全部静音' : '恢复总音量';
    $('mute').setAttribute('aria-label',$('mute').title);
    $('volume').value = cfg.master;
    rangePaint($('volume'));
    act('mix', cfg.midi > 0);
    if (ctx) {
      for(const [part,bus] of Object.entries(synth?.group?.parts || {}))bus.gain.setTargetAtTime(cfg[part]/100,ctx.currentTime,.012);
      masterBus.gain.setTargetAtTime(cfg.master/100,ctx.currentTime,0.006);
      midiBus.gain.setTargetAtTime(lab?.training?.quiet ? 0 : cfg.midi / 100, ctx.currentTime, 0.012);
      clickBus.gain.setTargetAtTime(cfg.click / 100, ctx.currentTime, 0.012);
    }
  }
  $('volume').oninput = (e) => {
    cfg.master = +e.target.value;
    mix();
    save();
  };
  $('mute').onclick = () => {
    if (cfg.master) {
      lastVol = cfg.master;
      cfg.master = 0;
    } else cfg.master = lastVol;
    mix();
    save();
  };
  const nightMode = $('nightMode');
  const mode = () => document.documentElement.dataset.appearance;
  const dark = () => document.documentElement.dataset.theme === 'dark';
  const themeLabels = { system: '跟随系统', light: '日间模式', dark: '夜间模式' };
  function showAppearance() {
    nightMode.setAttribute('aria-pressed', String(dark()));
    nightMode.title = (mode() === 'system' ? '切换到固定' : '切换到') + (dark() ? '日间' : '夜间') + '模式  N';
    const hint = '外观设置 · ' + themeLabels[mode()];
    $('appearance').title = hint;
    $('appearance').setAttribute('aria-label', hint);
    if ($('systemTone'))
      $('systemTone').textContent = window.appearanceSettings.systemDark() ? '当前为夜间' : '当前为日间';
  }
  function chooseAppearance(value) {
    try {
      window.appearanceSettings.choose(value);
    } catch {
      toast('未能保存外观，下次打开时将沿用之前的设置');
    }
  }
  showAppearance();
  window.addEventListener('xianpai-appearance', (event) => {
    showAppearance();
    if (event.detail.changed) paintWave(rawTime / duration, true);
  });
  nightMode.onclick = () => chooseAppearance(dark() ? 'light' : 'dark');
  const chapters=merry?[[1,'前奏'],[25,'快板'],[31,'自然泛音'],[125,'7/8 拍'],[138,'重奏'],[222,'尾奏']]:
    hotel?[[1,'前奏'],[17,'主歌'],[33,'副歌'],[65,'人工泛音'],[81,'独奏'],[97,'自然泛音'],[105,'分解和弦'],[113,'重奏'],[120,'尾奏']]:
    [[1,'前奏'],[17,'主题'],[65,'变奏'],[106,'双音击弦'],[137,'和弦变奏'],[169,'轮指'],[185,'尾奏']];
  function drawChapters(){
    const el=$('chapters');el.replaceChildren();
    const w=el.clientWidth;
    if(!w)return;
    const items=chapters.map(([bar,description])=>{
      const b=bars[bar-1], button=node('button','',el);
      button.textContent=description;button.dataset.bar=bar;
      button.title=description+' · 第 '+bar+' 小节';button.setAttribute('aria-label',button.title);
      button.onpointerdown=ev=>ev.stopPropagation();
      button.onclick=ev=>{ev.stopPropagation();seekQ(b.start);};
      return {button,x:time(b.start)/duration*w};
    });
    let bound=w;
    for(const item of items.reverse()){
      item.x=Math.min(item.x,bound-item.button.offsetWidth);
      bound=item.x-3;
    }
    let left=0;
    for(const {button,x} of items.reverse()){
      const at=Math.max(left,x);
      button.style.left=at+'px';left=at+button.offsetWidth+3;
    }
    highlightSection();
  }
  function highlightSection(){
    const all=[...$('chapters').children], active=all.filter(el=>+el.dataset.bar<=(currentBar?.n||1)).at(-1);
    for(const el of all)el.classList.toggle('on',el===active);
  }
  let waveCache = null;
  function paintWave(p, reset = false) {
    const c = $('wave'),
      d = window.devicePixelRatio || 1,
      box = c.getBoundingClientRect(),
      w = Math.round(box.width * d),
      h = Math.round(box.height * d);
    if (!w || !h) return;
    if (reset || !waveCache || c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
      const base = document.createElement('canvas');
      base.width = w;
      base.height = h;
      const brush = base.getContext('2d');
      brush.fillStyle = dark() ? '#536582' : '#c9d1df';
      const steps = Math.floor(w / d / 3.25);
      for (let i = 0; i < steps; i++) {
        const start = Math.floor((i * wave.length) / steps),
          end = Math.floor(((i + 1) * wave.length) / steps);
        const height = (Math.max(...wave.slice(start, end)) / 100) * (h - 5 * d) + 2 * d;
        brush.fillRect(
          Math.round((i * w) / steps),
          Math.round((h - height) / 2),
          Math.max(1, Math.round(1.8 * d)),
          Math.round(height),
        );
      }
      waveCache = base;drawChapters();
    }
    const brush = c.getContext('2d');
    brush.clearRect(0, 0, w, h);
    brush.drawImage(waveCache, 0, 0);
    brush.globalCompositeOperation = 'source-atop';
    brush.fillStyle = dark() ? '#89b3ff' : '#306bf6';
    brush.fillRect(0, 0, p * w, h);
    brush.globalCompositeOperation = 'source-over';
    $('playhead').style.left = p * 100 + '%';
    $('track').setAttribute('aria-valuenow', Math.round(p * duration));
  }
  function draw(t, force = false) {
    rawTime = t;
    camera.render(force);
    if (!v.paused) remember();
    const renderTime = t >= leadStart - 0.025 && t < leadStart ? leadStart : t;
    pos = quarter(renderTime + 0.00055);
    const b = bars[barAt(pos)],
      local = clip(pos - b.start, 0, b.beats - 0.000001);
    if (!b.el) return;
    const beat = Math.min(b.num - 1, Math.floor(local / b.unit + 0.0000001)),
      changed = b !== currentBar;
    if (changed) {
      currentBar?.el.classList.remove('active');
      currentBar?.el.querySelectorAll('.beatMarks span.hit').forEach((n) => n.classList.remove('hit'));
      currentBar = b;highlightSection();
      if (view.melody && view.numbered) updateMelodyControl();
      if ($('beats').childElementCount !== b.num) $('beats').innerHTML = '<b></b>'.repeat(b.num);
      b.el.classList.add('active');
      b.el.append(cursor);
      $('barNo').textContent = b.n;
      if (cfg.auto && !suspendScroll && !drag) bringIntoView(!v.paused && !force);
      checkBack();
    }
    cursor.style.left = lerp(b.coords, local) * 100 + '%';
    if (view.chords) {
      const next = chordAt(b,local);
      if (activeChord !== next) {
        activeChord?.el.classList.remove('sounding');
        next?.el.classList.add('sounding');
        activeChord = next;
      }
    }
    if (lastBeat !== beat || force || changed) {
      const bpm = ((60 * b.beats) / (time(b.end) - time(b.start))) * cfg.speed;
      $('posText').textContent =
        '第 ' + b.n + ' 小节 · 第 ' + (beat + 1) + ' 拍' + (merry ? ' · ' + b.num + '/' + b.den : '');
      $('tempo').innerHTML = icon('Music2') + '实速 ' + Math.round(bpm) + ' BPM';
      [...$('beats').children].forEach((c, i) => c.classList.toggle('hit', beat === i));
      b.el.querySelectorAll('.beatMarks span').forEach((c, i) => c.classList.toggle('hit', beat === i));
      lastBeat = beat;
    }
    drawBoard(pos, force);
    $('precise').textContent = $('bigTime').textContent = clock(t, true);
    $('elapsed').textContent = clock(t);
    $('total').textContent = clock(duration);
    if (Math.abs(t - lastDraw) > 0.032 || force) {
      paintWave(t / duration);
      lastDraw = t;
    }
  }
  function endCount() {
    if (countIn) {
      clearTimeout(delayed);
      countIn = false;
      silence();
      $('movieMsg').hidden = true;
      $('play').innerHTML = icon('Play');
    }
  }
  function reveal() {
    fresh = false;
    $('cover').hidden = true;
    $('screen').classList.add('played');
  }
  function seek(t, opts = {}) {
    playedFrom=null;
    t = clip(t, 0, duration - 0.001);
    if(!opts.keep)lab?.outside(t);
    endCount();
    silence();
    reveal();
    leadStart = opts.lead ?? -1;
    if(lessonReturn && !opts.keep && (t<time(loop[0])-.002 || t>=time(loop[1])-.001)) finishLesson();
    if (looping && !opts.keep && (t < time(loop[0]) - 0.002 || t >= time(loop[1]) - 0.001)) {
      if (cfg.lock) {
        v.pause();
        if (!scrubbing) toast('正在查看区间外 · 播放时回到锁定起点');
      } else {
        looping = false;
        renderLoop();
      }
    }
    lastSeek=t;requestFrame(t);
    draw(t, true);
    remember(true);
    if (opts.show !== false) {
      followState(false);
      bringIntoView(false);
    }
  }
  function seekQ(q) {
    seek(time(clip(q, 0, total)));
  }
  function stepFrame(n) {
    v.pause();
    const base = fresh ? time(0) : rawTime;
    seek((Math.floor(base * fps + 0.00001) + n + 0.35) / fps, { keep: true });
  }
  function toggleLoop() {
    if(lab?.training?.active){lab.training.stop();return;}
    if(lab?.queued){lab.cancel();return;}
    endCount();
    if(lessonReturn){finishLesson();return;}
    if (looping) {
      looping = false;
      renderLoop();
      silence();
      return;
    }
    const q = currentBar.start;
    if (!loop || pos < loop[0] || pos >= loop[1]) loop = [q, currentBar.end];
    if(cfg.ramp) rate(cfg.begin/100);
    looping = true;
    renderLoop();
    seekQ(loop[0]);
  }
  function startPlayer(repeat=false) {
    if (countIn || !v.paused) {
      endCount();
      v.pause();
      return;
    }
    unlock();
    followState(false);
    if (looping && (pos < loop[0] || pos >= loop[1] || fresh)) seekQ(loop[0]);
    else if (fresh || v.ended || rawTime >= duration - 0.04) seekQ(0);
    reveal();
    bringIntoView(false);
    const run = () => {
      countIn = false;
      $('movieMsg').hidden = true;
      if (
        lastSeek >= time(0) - 0.002 &&
        Math.abs(time(grid[indexAt(grid, quarter(lastSeek + 0.001), (x) => x)]) - lastSeek) < 0.0018
      ) {
        leadStart = lastSeek;
        requestFrame(Math.max(0, lastSeek - 0.016));
      }
      lastSeek = -1;
      v.play().catch((e) => {
        if (e.name !== 'AbortError') toast('播放失败，请检查本地视频');
      });
    };
    const pulses = lessonReturn ? 0 : repeat===true ? (cfg.countRepeat ? (cfg.count ? (merry ? cfg.count*currentBar.num : cfg.count) : currentBar.num) : 0) : (merry ? cfg.count*currentBar.num : cfg.count);
    if (pulses) {
      countIn = true;
      $('play').innerHTML = icon('Pause');
      $('movieMsg').hidden = false;
      const unit = (time(currentBar.end) - time(currentBar.start)) / currentBar.num / cfg.speed;
      let n = 0;
      const tick = () => {
        if (!countIn) return;
        if (n >= pulses) {
          run();
          return;
        }
        $('movieMsg').textContent = '预备　' + (pulses - n);
        pulse(ctx.currentTime, cfg.accent && n % currentBar.num === 0);
        n++;
        delayed = setTimeout(tick, 1000 * unit);
      };
      tick();
    } else run();
  }
  function nextRound(ended=false) {
    if(lab?.round())return;
    if(lessonReturn && !lessonReturn.repeat){finishLesson();return;}
    rounds++;stats.laps++;
    if(!lessonReturn && cfg.ramp && rounds%cfg.every===0 && cfg.speed*100<cfg.goal)
      rate(Math.min(cfg.goal,Math.round(cfg.speed*100)+cfg.increment)/100);
    showRound();
    if((!lessonReturn && (cfg.rest>0 || cfg.countRepeat)) || ended) {
      v.pause(); seekQ(loop[0]);
      if(!cfg.rest) {startPlayer(true);return;}
      let left=cfg.rest;
      countIn=true;
      $('play').innerHTML=icon('Pause');
      $('movieMsg').hidden=false;
      const wait=()=>{
        if(!countIn)return;
        if(left<=0){ countIn=false; startPlayer(true);return; }
        $('movieMsg').textContent='休息 '+left+' 秒 · 第 '+(rounds+1)+' 轮';
        left--;delayed=setTimeout(wait,1000);
      };
      wait();
    } else {
      seek(time(loop[0])-.015,{keep:true,lead:time(loop[0])});
      lastSeek=-1;
    }
  }
  function update() {
    if (v.paused) return;
    if (!v.seeking && pendingSeek===null) {
      const t = v.currentTime;
      countPractice(t);
      if (looping && t >= time(loop[1]) - 0.008 * cfg.speed) {
        nextRound();
      } else {
        draw(t);
        schedule();
      }
    }
  }
  function raf() {
    update();
    if (!v.paused) frameID = requestAnimationFrame(raf);
  }
  v.onloadedmetadata = () => {
    duration = v.duration || filmLength;drawChapters();
    if (requested !== null) requestFrame(requested);
    if (recovering) {v.playbackRate=cfg.speed;if(!v.seeking)recovering=false;}
    draw(rawTime, true);
    renderLoop();
  };
  v.ontimeupdate = () => {
    if (document.hidden && !v.paused) update();
  };
  v.onplay = () => {
    reveal();
    $('play').innerHTML = icon('Pause');
    clearInterval(timer);
    timer = setInterval(update, 24);
    cancelAnimationFrame(frameID);
    raf();
  };
  v.onplaying = () => {
    rolling = true;
    schedule();
  };
  v.onseeking = () => {
    silence();
  };
  v.onwaiting = () => {
    rolling = false;
    silence();
  };
  v.onseeked = () => {
    clearTimeout(retrySeek);
    if(pendingSeek!==null){
      const target=pendingSeek;
      pendingSeek=null;
      if(Math.abs(v.currentTime-target)>.0009){requestFrame(target);return;}
    }
    recovering=false;requested = null;
    if (!v.paused && v.readyState >= 3) rolling = true;
    draw(v.currentTime, true);
    schedule();
  };
  v.onpause = () => {
    playedFrom=null;
    if (!v.paused) return;
    rolling = false;
    clearInterval(timer);
    cancelAnimationFrame(frameID);
    $('play').innerHTML = icon(countIn?'Pause':'Play');
    if (!countIn) silence();
    if (!v.seeking && pendingSeek===null && !recovering) draw(v.currentTime, true);
    remember(true);
  };
  v.onended = () => {
    if (looping && !countIn && v.ended) nextRound(true);
  };
  v.onerror = () => {
    $('movieMsg').textContent = '无法读取内置视频';
    $('movieMsg').hidden = false;
  };
  $('play').onclick = startPlayer;
  $('previous').onclick = () => seekQ(neighboringBar(-1));
  $('next').onclick = () => seekQ(neighboringBar(1));
  $('loop').onclick = toggleLoop;
  $('metro').onclick = () => {
    unlock();
    metro = !metro;
    act('metro', metro); remember(true);
    silence();
  };
  function skipSeconds(amount) {
    const base = requested ?? (v.readyState ? v.currentTime : rawTime);
    seek(base + amount);
  }
  $('rewind10').onclick = $('bigPrev').onclick = () => skipSeconds(-10);
  $('forward10').onclick = $('bigNext').onclick = () => skipSeconds(10);
  function videoMode(compact, choice=compact?'read':cfg.lastVideo||'play') {
    const changed=choice!==cfg.mode;
    if(changed) {
      storeLayout();
      if(cfg.mode!=='read')cfg.lastVideo=cfg.mode;
      cfg.mode=choice;
      const saved=cfg.layouts[choice] || {zoom:100,panels:choice==='watch'?56:43};
      cfg.zoom=saved.zoom;cfg.panels=saved.panels;ratio(cfg.panels);
    }
    view.compact = compact;
    displayMode();save();
    $('screen').classList.remove('big');
    document.body.classList.toggle('compactVideo', compact);
    $('screen').inert = compact;
    $('screen').setAttribute('aria-hidden', String(compact));
    saveView();
    if (!compact) {setTransform();camera.render(true);}
    if(changed)layout();
    requestAnimationFrame(() => bringIntoView(false));
  }
  $('hideVideo').onclick = () => videoMode(true);
  $('showVideo').onclick = () => videoMode(false);
  function magnify() {
    zoomAt(zoom<1.5 ? 1.5 : zoom<2 ? 2 : zoom<3 ? 3 : 1);
  }
  $('screen').addEventListener('wheel',e=>{
    if(view.compact || !e.deltaY) return;
    e.preventDefault();
    const r=$('screen').getBoundingClientRect();
    zoomAt(clip(Math.round(zoom*Math.exp(-e.deltaY*(e.ctrlKey?0.014:0.003))*100)/100,1,5),
      e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2);
  },{passive:false});
  function zoomAt(value,x=0,y=0) {
    if(cfg.camera!=='full' && value>1)changeCamera('full');
    if (fresh) seekQ(0);
    panX=x-(x-panX)*value/zoom; panY=y-(y-panY)*value/zoom;
    zoom=value;
    setTransform();
    $('magnify').innerHTML =
      icon(zoom === 1 ? 'ZoomIn' : 'ZoomOut') + '<span>' + (zoom === 1 ? '放大' : zoom + '×') + '</span>';
    act('magnify', zoom > 1);
    $('screen').classList.toggle('zooming', zoom > 1);
    if (zoom === 1.5) toast('拖动画面查看手部，再点倍率可继续放大');
  }
  function setTransform() {
    if (view.compact) return;
    const w = v.clientWidth,
      h = v.clientHeight,
      maxX = Math.max(0, (Math.min(w, (h * 16) / 9) * zoom - w) / 2),
      maxY = Math.max(0, (Math.min(h, (w * 9) / 16) * zoom - h) / 2);
    panX = clip(panX, -maxX, maxX);
    panY = clip(panY, -maxY, maxY);
    v.style.transform = 'translate(' + panX + 'px,' + panY + 'px) scale(' + zoom + ')';
    window.onlinePicture.refresh();
  }
  $('magnify').onclick = $('bigZoom').onclick = magnify;
  function big() {
    if (view.compact) videoMode(false);
    $('screen').classList.toggle('big');camera.render(true);
    setTransform();
  }
  $('expand').onclick = $('leave').onclick = big;
  let grab = null;
  $('screen').onpointerdown = (e) => {
    if (e.button !== 0 || e.target.closest('button:not(#screenPlay)')) return;
    grab = { x: e.clientX, y: e.clientY, panX, panY, moved: false };
    $('screen').setPointerCapture(e.pointerId);
  };
  $('screen').onpointermove = (e) => {
    if (!grab || zoom === 1) return;
    const dx = e.clientX - grab.x,
      dy = e.clientY - grab.y;
    if (Math.hypot(dx, dy) > 4) grab.moved = true;
    panX = grab.panX + dx;
    panY = grab.panY + dy;
    setTransform();
  };
  $('screen').onpointerup = () => {
    if (grab && !grab.moved) startPlayer();
    grab = null;
  };
  $('screen').onpointercancel = () => (grab = null);
  $('screenPlay').onclick = (e) => {
    if (!e.detail) startPlayer();
  };
  let scrubbing = false;
  function scrub(e) {
    if (drag) return;
    const r = $('track').getBoundingClientRect(),
      p = clip((e.clientX - r.left) / r.width, 0, 1),
      t = p * duration;
    $('hoverTime').hidden = false;
    $('hoverTime').textContent = clock(t) + ' · ' + (barAt(quarter(t)) + 1) + ' 小节';
    $('hoverTime').style.left = clip(p * r.width, 44, r.width - 44) + 'px';
    if (scrubbing) seek(t);
  }
  $('track').onpointerdown = (e) => {
    if (e.button !== 0 || drag || startResize(e)) return;
    scrubbing = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    scrub(e);
  };
  $('track').onpointermove = scrub;
  $('track').onpointerup = $('track').onpointercancel = () => {
    scrubbing = false;
    $('hoverTime').hidden = true;
  };
  $('track').onpointerleave = () => {
    $('hoverTime').hidden = true;
  };
  const split = $('resizer');
  const ratio = (n) => document.documentElement.style.setProperty('--left', n + '%');
  ratio(cfg.panels);
  split.onpointerdown = (e) => {
    split.setPointerCapture(e.pointerId);
    split.classList.add('moving');
  };
  split.onpointermove = (e) => {
    if (split.hasPointerCapture(e.pointerId)) {
      const min = Math.max(33, 29000 / innerWidth);
      cfg.panels = clip((e.clientX / innerWidth) * 100, min, Math.max(min, Math.min(62, 100 - 39700 / innerWidth)));
      ratio(cfg.panels);
    }
  };
  split.onlostpointercapture = () => {
    split.classList.remove('moving');
    save();
  };
  split.ondblclick = () => {
    ratio((cfg.panels = 43));
    save();
  };
  // Practice menus and local, reversible adjustments.
  let opened = '',
    opener = null;
  function closePop() {
    stopAudition?.();stopAudition=null;
    if (opened === 'notation') $('melodyOptions').setAttribute('aria-expanded', 'false');
    if (opened === 'appearance') $('appearance').setAttribute('aria-expanded', 'false');
    pop.hidden = true;
    pop.replaceChildren();
    opened = '';
    opener = null;
  }
  function place() {
    if (!opener || pop.hidden) return;
    const r = opener.getBoundingClientRect(),
      h = pop.offsetHeight;
    pop.style.left =
      clip(r.left + (r.width - pop.offsetWidth) / 2, 10, innerWidth - pop.offsetWidth - 10) + 'px';
    pop.style.top =
      clip(r.top > innerHeight / 2 ? r.top - h - 12 : r.bottom + 11, 10, innerHeight - h - 10) + 'px';
  }
  function box(title, body, asDialog = false) {
    const el = asDialog ? modal : pop;
    if (Date.now()-failedAt>=1000) $('toast').hidden = true;
    el.innerHTML =
      '<div class="pophead"><h3>' +
      title +
      '</h3><div class="flex"></div><button aria-label="关闭" id="closePopup">' +
      icon('X') +
      '</button></div>' +
      body;
    if (asDialog) {
      if (!modal.open) modal.showModal();
    } else {
      pop.hidden = false;
      place();
    }
    $('closePopup').onclick = asDialog ? () => modal.close() : closePop;
    el.querySelectorAll('input[type=range]').forEach(rangePaint);
    el.querySelectorAll('input[type=range]').forEach((z) => z.addEventListener('input', () => rangePaint(z)));
  }
  const small = (s) => '<p class="help">' + s + '</p>';
  const btn = (id, s, c = '') => '<button class="' + c + '" id="' + id + '">' + s + '</button>';
  const slider = (id, value, min = 0, max = 100, step = 1) =>
    '<input type="range" aria-labelledby="' +
    id +
    'Label" id="' +
    id +
    '" min="' +
    min +
    '" max="' +
    max +
    '" step="' +
    step +
    '" value="' +
    value +
    '">';
  const volumeSlider = (id, txt, n) =>
    '<div class="cell"><label id="' +
    id +
    'Label" for="' +
    id +
    '">' +
    txt +
    '</label>' +
    slider(id, n) +
    '<output id="' +
    id +
    'Value">' +
    n +
    '%</output></div>';
  function bindVolume(id, name) {
    $(id).oninput = (e) => {
      const was = cfg[name];
      cfg[name] = +e.target.value;
      $(id + 'Value').textContent = e.target.value + '%';
      if (name === 'midi' && !was) silence();
      mix();
      save();
    };
  }
  function lessonInfo(e, grip) {
    const row=picking.digits[e.tick]||[];
    const custom=cfg.review && [cfg.edits,cfg.handEdits,cfg.pickEdits,cfg.levelEdits].some(m=>m[e.tick]);
    const source=custom?'含个人修改':grip?.note && !/推定|推测|可能|猜|估计/.test(grip.note)?'有手型标注 · 拨指推定':'按谱面和前后动作推定';
    let key=e.tech;
    if(row.includes('x'))key=row.some(c=>['i','m','a','d','u'].includes(c))?'dual':'slap';
    else if(row.includes('c') || fingers(e).includes('X'))key='mute';
    else if(canon && e.b.n>=169 && e.b.n<=184)key='tremolo';
    else if(!key)key=row.includes('h')?'H':row.includes('l')?'P':row.includes('s')?'sl.':grip?.barre?'barre':'plain';
    const tips={
      dual:['拍拨同奏','拇指侧面轻落在低音弦，同时让食指或中指向外弹过目标高音弦。先分开练，合起来只听到一次起音。高音拨指是建议，可用慢放对照。'],
      slap:['拇拍','拇指放松，用侧面短促碰低音弦，让弦撞品后停住。先练出清楚的拍点，再加上旋律。'],
      mute:['闷音','左手放松压力，保留轻触。右手按标注扫过或点触，让声音短而干净。'],
      AH:['人工泛音','左手照常按品，右手食指轻触高十二品的品丝上方，同时用无名指或中指拨同一根弦，触弦指马上离开。'],
      NH:['自然泛音','在标注品丝正上方轻触，不压到指板。拨响后立刻抬起触弦指，让泛音延长。'],
      H:['击弦','先拨低音，另一指垂直落到同弦更高品，让第二音靠左手发声。'],
      P:['勾弦','预先按好较低品，高品手指轻向掌心带弦再离开，下一个音不重拨。'],
      'sl.':['滑音','保持弦上的压力沿琴颈移动，到目标品时停稳，听中间有没有断音。'],
      B:['推弦','让相邻手指一起支撑，用手腕带动推弦，先听目标音再对准音高。'],
      tremolo:['轮指','拇指管低声部，其余手指按绿色提示交替弹旋律。先把连续音的音量和间距练匀。'],
      barre:['横按','让食指侧缘靠近品丝，先逐弦试音。其余手指落下时，食指保留在原位。'],
      plain:['拆解','先看左手的浅色保留位，再按绿色提示拨响当前弦。换把时观察哪根手指可以留在原位。']
    };
    return [...(tips[key]||tips.plain),source];
  }
  const menus = {
    layoutMode(){
      box('练习布局','<div class="multi">'+Object.entries(modes).map(([id,label])=>btn('mode-'+id,label,id===cfg.mode?'on':'')).join('')+'</div>'+
        small('三种布局各自记住分栏和谱面大小。观摩放大演奏，跟练兼顾指板，读谱收起视频。')+
        '<label class="checkLine"><input type="checkbox" id="hideBoard">读谱时也收起指板</label>'+
        '<div class="cell"><label for="leadNotes">左手预看</label><select id="leadNotes"><option value="0">关</option><option value="0.5">提前半拍</option><option value="1">提前 1 拍</option><option value="2">提前 2 拍</option></select></div>'+
        small('亮蓝是当前音，浅蓝是保留手型，橙色虚线是下一处按弦。')+
        (merry?'<p class="intro">夹 3 品 · 和弦标记</p><div class="multi">'+btn('shape','指型')+btn('real','实音')+btn('both','同显')+'</div>'+small('例如按 Am，听到 Cm。选择后显示和弦。'):''));
      for(const id of Object.keys(modes))$('mode-'+id).onclick=()=>{videoMode(id==='read',id);menus.layoutMode();};
      $('hideBoard').checked=cfg.hideBoard;
      $('hideBoard').onchange=e=>{cfg.hideBoard=e.target.checked;displayMode();save();};
      $('leadNotes').value=String(cfg.preview);
      $('leadNotes').onchange=e=>{cfg.preview=+e.target.value;if(cfg.preview)cfg.showHands=true;handMode();save();drawBoard(pos,true);};
      if(merry)for(const option of ['shape','real','both']){
        act(option,cfg.chordText===option);
        $(option).onclick=()=>{cfg.chordText=option;view.chords=true;save();saveView();updateChordControl();layout();menus.layoutMode();};
      }
    },
    lesson() {
      endCount();v.pause();
      const e=here(pos), grip=gripAt(e,pos), [label,tip,source]=lessonInfo(e,grip);
      const picks=(picking.digits[e.tick]||[]).map((c,i)=>c?(i+1)+'弦 '+right.labels[c]:'').filter(Boolean).join(' · ');
      box(label+' · '+fmtQ(e.q),'<span class="lessonTag">'+source+'</span><div class="tipBody">'+tip+'</div>'+
        small((grip?.note||'')+(picks?'　'+picks:''))+
        '<div class="multi">'+btn('slowLesson','慢放一次')+btn('loopLesson','循环动作','primary')+'</div>'+
        '<div class="cell"><label for="preview">预看左手</label><select id="preview"><option value="0">关</option><option value=".5">提前半拍</option><option value="1">提前 1 拍</option><option value="2">提前 2 拍</option></select></div>'+
        small('橙色虚线是即将按的位置，不会提前发声。亮蓝为当前音，浅蓝为保留手型。'));
      $('preview').value=cfg.preview===.5?'.5':String(cfg.preview);
      $('preview').onchange=e=>{cfg.preview=+e.target.value;if(cfg.preview)cfg.showHands=true;handMode();save();drawBoard(pos,true);};
      const playLesson=repeat=>{
        closePop();
        const start=grid[indexAt(grid,Math.max(0,e.q-.5*e.b.unit),x=>x)];
        const end=grid[Math.min(grid.length-1,indexAt(grid,e.q+e.b.unit-.00001,x=>x)+1)];
        if(view.compact)videoMode(false);
        lessonReturn={loop,looping,speed:cfg.speed,rounds,from:start,to:end,repeat};
        loop=[start,end];looping=true;rounds=0;
        renderLoop();rate(.5);seekQ(start);startPlayer();
        $('returnLesson').hidden=false;
      };
      $('slowLesson').onclick=()=>playLesson(false);
      $('loopLesson').onclick=()=>playLesson(true);
    },
    notation() {
      $('melodyOptions').setAttribute('aria-expanded','true');
      const ref = window.Melody.reference(song,currentBar.n);
      box('旋律音', '<div class="notationList">' +
        btn('noteNames', '音名 <span>如 C4、F♯4</span>') +
        btn('noteDegrees', '首调简谱 <span>当前 ' + ref + '</span>') +
        btn('noteOff', '关闭') + '</div>' +
        small('点绿色标注可跳到对应音，悬停可同时看音名和简谱。主旋律与调性根据谱面乐句推定，分解和弦取上声部。' +
          (merry ? '音名按夹 3 品后的实音显示，换调处标出新的 1。' : '') +
          '简谱以大调主音为 1，小调主音为 6。上、下点表示高、低八度。'));
      for (const [id, visible, numbered] of [['noteNames',true,false], ['noteDegrees',true,true], ['noteOff',false,view.numbered]]) {
        act(id, visible === view.melody && numbered === view.numbered);
        $(id).onclick = () => { closePop(); setMelody(visible,numbered); };
      }
      place();
    },
    appearance() {
      $('appearance').setAttribute('aria-expanded', 'true');
      box('外观', '<div id="themeList" role="group" aria-label="外观选项"></div>');
      for (const [id, label] of Object.entries(themeLabels)) {
        const row = node('button', 'themeChoice', $('themeList'));
        row.id = 'theme-' + id;
        if (id === 'system') {
          row.innerHTML =
            '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 0 0 18Z" fill="currentColor" stroke="none"/></svg>';
        } else row.append(nightMode.querySelector(id === 'light' ? '.sun' : '.moon').cloneNode(true));
        node('span', '', row).textContent = label;
        if (id === 'system') node('small', 'sub', row).id = 'systemTone';
        node('span', 'flex', row);
        if (mode() === id) row.insertAdjacentHTML('beforeend', icon('Check'));
        act(row.id, mode() === id);
        row.onclick = () => {
          closePop();
          chooseAppearance(id);
          $('appearance').focus({ preventScroll: true });
        };
      }
      showAppearance();
      place();
    },
    speed() {
      const rates = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2];
      box(
        '播放速度',
        '<div class="cell"><label id="factorLabel">保持音高</label><output id="factorText">' +
          rateText(cfg.speed) +
          '</output></div><div class="multi">' +
          btn('slower', icon('Minus')) +
          slider('factor', Math.round(cfg.speed * 100), 25, 200, 5) +
          btn('faster', icon('Plus')) +
          '</div><div class="pattern">' +
          rates.map((r, i) => btn('r' + i, Number(r) + '×', cfg.speed === r ? 'on' : '')).join('') +
          '</div>',
      );
      const set = (n) => {
        rate(n);
        $('factor').value = Math.round(cfg.speed * 100);
        rangePaint($('factor'));
        $('factorText').textContent = rateText(cfg.speed);
        rates.forEach((r, i) => act('r' + i, cfg.speed === r));
      };
      $('factor').oninput = (e) => set(e.target.value / 100);
      $('slower').onclick = () => set(cfg.speed - 0.05);
      $('faster').onclick = () => set(cfg.speed + 0.05);
      rates.forEach((r, i) => ($('r' + i).onclick = () => set(r)));
    },
    mix() {
      box(
        '混音',
        '<div class="multi">' +
          btn('soloVideo', '视频原声') +
          btn('soloMidi', '只听 MIDI') +
          btn('together', '叠加') +
          '</div>' +
          volumeSlider('volV', '视频', cfg.video) +
          volumeSlider('volM', 'MIDI', cfg.midi) +
          '<p class="intro">合成吉他 · 分声部</p>'+
          volumeSlider('treble','旋律',cfg.treble)+volumeSlider('bass','低音',cfg.bass)+volumeSlider('backing','伴奏',cfg.backing)+
          '<div class="multi">'+btn('melodyOnly','只听旋律')+btn('minusMelody','去旋律')+btn('allVoices','全部声部')+'</div>'+
          small('按当前谱面推定，拍弦归入伴奏。分声部只影响 MIDI，原声保持完整。'),
      );
      bindVolume('volV', 'video');
      bindVolume('volM', 'midi');
      for(const name of ['treble','backing','bass'])bindVolume(name,name);
      for(const [id,treble,other] of [['melodyOnly',100,0],['minusMelody',0,100],['allVoices',100,100]]) {
        $(id).onclick=()=>{Object.assign(cfg,{treble,bass:other,backing:other});set(0,cfg.midi||85);};
      }
      const set = (video, midi) => {
        unlock();
        silence();
        Object.assign(cfg, { video, midi });
        mix();
        save();
        menus.mix();
      };
      $('soloVideo').onclick = () => set(90, 0);
      $('soloMidi').onclick = () => set(0, 90);
      $('together').onclick = () => set(60, 65);
    },
    metro() {
      box(
        '节拍器',
        '<div class="multi">' +
          btn('switchMetro', metro ? '已开启' : '已关闭', metro ? 'on' : '') +
          btn('strong', '首拍重音', cfg.accent ? 'on' : '') +
          '</div>' +
          volumeSlider('clickVol', '音量', cfg.click) +
          '<div class="cell"><label>播放前预备</label><select id="count"><option value="0">无</option>' +
          (merry
            ? '<option value="1">1 小节</option><option value="2">2 小节</option>'
            : '<option value="4">4 拍</option><option value="8">8 拍</option>') +
          ' </select></div>' +
          small('节拍器跟随现场演奏的快慢。如需每轮都数拍，在循环训练中勾选每轮预备拍。'),
      );
      bindVolume('clickVol', 'click');
      $('count').value = cfg.count;
      $('count').onchange = (e) => {
        cfg.count = +e.target.value;
        save();
      };
      $('switchMetro').onclick = () => {
        $('metro').click();
        menus.metro();
      };
      $('strong').onclick = () => {
        cfg.accent = !cfg.accent;
        act('strong', cfg.accent);
        save();
      };
    },
    library() {
      box('本地曲目', '<div id="choices"></div>');
      for (const [id, name, count, len] of [
        ['canon', 'Canon (2025)', 186, '05:50'],
        ['hotel', 'Hotel California', 122, '06:39'],
        ['merry', 'Merry Go Round', window.MERRY.bars.length, '05:16'],
      ]) {
        const row = node('button', 'songRow' + (id === song ? ' on' : ''), $('choices'));
        row.id = 'play-' + id;
        const col = node('span', 'songInfo', row);
        node('strong', '', col).textContent = name;
        node('small', '', col).textContent = count + ' 小节 · ' + len;
        if (id === song) row.insertAdjacentHTML('beforeend', icon('Check'));
        row.onclick = () => {
          if (id === song) return closePop();
          v.pause();
          endCount();
          silence();
          save();
          try {
            sessionStorage.setItem(
              'xianpai.position.' + song,
              JSON.stringify({ t: rawTime, fresh, loop, looping, metro }),
            );
          } catch {}
          let stored = false;
          try {
            localStorage.setItem('xianpai.lastSong', id);
            stored = true;
          } catch {}
          if (stored && !location.search) location.reload();
          else location.search = '?song=' + id;
        };
      }
      place();
    },
    jump() {
      box(
        '跳转到小节',
        '<form id="go" class="multi"><input type="number" min="1" max="' +
          bars.length +
          '" id="jumpNo" required aria-label="小节序号" value="' +
          currentBar.n +
          '"><span class="sub"> / ' +
          bars.length +
          ' 小节</span><div class="flex"></div><button class="primary" type="submit">跳转</button></form><div class="pattern">' +
          (merry
            ? [1, 17, 31, 47, 65, 81, 97, 113, 125, 138, 147, 163, 179, 193, 209, 222]
            : hotel
              ? [1, 9, 17, 25, 33, 41, 49, 57, 65, 73, 81, 89, 97, 105, 113, 120]
              : [1, 17, 33, 49, 65, 81, 97, 113, 129, 145, 161, 177]
          )
            .map((n) => btn('jump' + n, n + ''))
            .join('') +
          '</div>',
      );
      {
        const quick = node('div', 'quickSpots', pop);
        for(const [n,title] of chapters){
          const shortcut = node('button', '', quick);
          shortcut.textContent = title;
          shortcut.title = '第 ' + n + ' 小节';
          shortcut.onclick = () => go(n);
        }
        place();
      }
      const go = (n) => {
        closePop();
        seekQ(bars[n - 1].start);
      };
      $('go').onsubmit = (e) => {
        e.preventDefault();
        go(+$('jumpNo').value);
      };
      pop.querySelectorAll('.pattern button').forEach((b) => (b.onclick = () => go(+b.textContent)));
      $('jumpNo').focus();
      $('jumpNo').select();
    },
    loop() {
      let [a, b] = loop || [currentBar.start, currentBar.end];
      const pick = (id, label, q, end) =>
        '<div class="cell"><label for="' +
        id +
        'No">' +
        label +
        '</label><input type="number" min="1" max="' +
        bars.length +
        '" id="' +
        id +
        'No" value="' +
        (barAt(q - (end ? 0.0001 : 0)) + 1) +
        '"><span class="sub">小节</span><select aria-label="' +
        label +
        '拍位" id="' +
        id +
        'Beat"></select></div>';
      box(
        '循环区间',
        pick('a', '起点', a, false) +
          pick('b', '终点', b, true) +
          small('含终点音。小节·拍位。拖动谱面或波形手柄可调整区间。') +
          '<label class="checkLine"><input type="checkbox" id="lockLoop">锁定区间，查看别处后播放自动返回</label>' +
          '<details id="training"><summary>循环训练 · '+(cfg.ramp?'渐进提速':'提速与间歇')+'</summary>'+
          '<label class="checkLine"><input type="checkbox" id="ramp">自动提速</label><div class="stepGrid">'+
          [['begin','起速 %',25,200],['goal','目标 %',25,200],['increment','每次加 %',1,50],['every','每几轮加速',1,50],['rest','轮间休息（秒）',0,60]].map(([k,l,min,max])=>
            '<label>'+l+'<input type="number" id="'+k+'" min="'+min+'" max="'+max+'" required value="'+cfg[k]+'"></label>').join('')+
          '<label class="checkLine"><input type="checkbox" id="countRepeat">每轮预备拍</label></div>'+
          small('点开始循环应用参数。每轮预备沿用节拍器设置，未设时数一小节。')+'</details>' +
          '<div class="acts">' +
          btn('clearLoop', '清除') +
          btn('oneBar', '当前小节') +
          btn('applyLoop', '开始循环', 'primary') +
          '</div>',
      );
      $('training').ontoggle=place;
      $('ramp').checked=cfg.ramp;
      $('countRepeat').checked=cfg.countRepeat;
      $('lockLoop').checked=cfg.lock;
      $('lockLoop').onchange=e=>{cfg.lock=e.target.checked;save();renderLoop();};
      function fill(id, q, end) {
        const n = clip(Number($(id + 'No').value) || 1, 1, bars.length),
          m = bars[Math.floor(n) - 1],
          z = $(id + 'Beat');
        z.innerHTML = m.grid
          .map((g, i) => {
            const value = end ? m.start + (m.grid[i + 1] ?? m.beats) : m.start + g;
            return '<option value="' + value + '">第 ' + Number((g / m.unit + 1).toFixed(2)) + ' 拍</option>';
          })
          .join('');
        z.selectedIndex = end ? z.length - 1 : 0;
        for (const o of z.options) if (Math.abs(+o.value - q) < 0.0001) o.selected = true;
      }
      for (const id of ['a', 'b']) {
        fill(id, id === 'a' ? a : b, id === 'b');
        $(id + 'No').oninput = () => fill(id, -1, id === 'b');
      }
      function go(a, b) {
        if (!(a < b)) return toast('终点应在起点之后');
        const options={ramp:$('ramp').checked,countRepeat:$('countRepeat').checked};
        for (const k of ['begin','goal','increment','every','rest']){
          if(!$(k).checkValidity()) { $('training').open=true;$(k).reportValidity();return; }
          options[k]=+$(k).value;
        }
        if(options.ramp && options.goal<options.begin)return toast('目标速度不能低于起速');
        Object.assign(cfg,options);rounds=0;
        if(cfg.ramp)rate(cfg.begin/100);else save();
        loop = [a, b];
        looping = true;
        renderLoop();
        seekQ(a);
        closePop();
        if (v.paused) startPlayer();
      }
      $('oneBar').onclick = () => go(currentBar.start, currentBar.end);
      $('applyLoop').onclick = () => {
        if (['aNo', 'bNo'].some((id) => !$(id).checkValidity() || !$(id).value))
          return toast('请输入 1 至 ' + bars.length + ' 的小节号');
        go(+$('aBeat').value, +$('bBeat').value);
      };
      $('clearLoop').onclick = () => {
        endCount();silence();loop = null;
        looping = false;
        renderLoop();
        closePop();
      };
    },
    saved() {
      const [a, b] = looping ? loop : [currentBar.start, currentBar.end];
      box(
        '练习片段',
        '<div class="multi"><input id="pinTitle" type="text" maxlength="36" placeholder="片段名称（可选）">' +
          btn('addPin', '保存', 'primary') +
          '</div>' +
          small('保存' + (looping ? '当前循环' : '当前小节') + '和速度。也可以在谱面上拖选音符后再保存。') +
          '<div id="practiceStats">'+statsText()+'</div><div class="list" id="pins"></div><div class="historyRow"><span>本次操作</span>'+btn('undoPractice','撤销 ⌘Z')+btn('redoPractice','重做 ⇧⌘Z')+'</div>',
      );
      $('undoPractice').disabled=!undoStack.length;
      $('redoPractice').disabled=!redoStack.length;
      $('undoPractice').onclick=()=>{historyChange(false);openMenu($('saved'));};
      $('redoPractice').onclick=()=>{historyChange(true);openMenu($('saved'));};
      const title = (a, b) =>
        '第 ' +
        (barAt(a) + 1) +
        (barAt(a) === barAt(b - 0.0001) ? '' : '–' + (barAt(b - 0.0001) + 1)) +
        ' 小节';
      if (!cfg.pins.length) $('pins').innerHTML = small('还没有片段。拖选几拍后，可以在这里命名并保存。');
      cfg.pins.forEach((p, i) => {
        const li = node('div', '', $('pins')),
          jump = node('button', 'item', li);
        node('span', '', jump).textContent = p.name;
        node('span', 'sub', jump).textContent =
          rangeText(p.a,p.b)+' · '+rateText(p.speed);
        jump.onclick = () => {
          loop = [p.a, p.b];
          looping = true;
          rate(p.speed);
          renderLoop();
          seekQ(p.a);
          closePop();
        };
        const manage=node('button','manage',li);
        manage.textContent='编辑';manage.title='重命名、调整区间或排序';
        manage.onclick=()=>{
          box('编辑片段','<div class="multi"><input type="text" id="newTitle" maxlength="36" aria-label="片段名称"></div>'+
            '<div id="pinBounds"><select id="pinA" aria-label="起点"></select><span>至</span><select id="pinB" aria-label="终点（含）"></select></div>'+
            small('小节·拍位，包含所选的最后一个音。')+
            '<div class="multi">'+btn('useRange',looping?'采用当前循环':'采用当前小节')+btn('useSpeed','采用当前速度')+'</div>'+
            '<div class="multi">'+btn('moveUp','上移')+btn('moveDown','下移')+btn('pinSave','保存','primary')+'</div>');
          $('newTitle').value=p.name;
          let speed=p.speed;
          const fill=(from,to)=>{
            for(const [id,q] of [['pinA',from],['pinB',to-.00001]]){
              const select=$(id);select.replaceChildren();
              const idx=indexAt(grid,q,x=>x);
              const items=document.createDocumentFragment();
              for(let k=0;k<grid.length-1;k++){
                const option=node('option','',items),m=bars[barAt(grid[k])];
                option.textContent=m.n+'·'+Number((1+(grid[k]-m.start)/m.unit).toFixed(2));
                option.value=grid[id==='pinA'?k:k+1];option.selected=k===idx;
              }
              select.append(items);
            }
          };
          fill(p.a,p.b);
          $('useRange').onclick=()=>fill(a,b);
          $('useSpeed').onclick=()=>{speed=cfg.speed;$('useSpeed').textContent=rateText(speed);};
          $('moveUp').disabled=i===0;$('moveDown').disabled=i===cfg.pins.length-1;
          const update=step=>{
            const start=+$('pinA').value, end=+$('pinB').value;
            if(end<=start)return toast('终点应在起点之后');
            Object.assign(p,{a:start,b:end,speed,name:$('newTitle').value.trim()||title(start,end)});
            cfg.pins.splice(i,1);cfg.pins.splice(i+step,0,p);save();menus.saved();
          };
          $('moveUp').onclick=()=>update(-1);$('moveDown').onclick=()=>update(1);$('pinSave').onclick=()=>update(0);
          place();$('newTitle').focus();$('newTitle').select();
        };
        const del = node('button', 'remove', li);
        del.title = '移除收藏';
        del.innerHTML = icon('Trash2');
        del.onclick = () => {
          cfg.pins.splice(i, 1);
          save();
          menus.saved();
        };
      });
      $('addPin').onclick = () => {
        cfg.pins.unshift({ a, b, name: $('pinTitle').value.trim() || title(a, b), speed: cfg.speed });
        save();
        menus.saved();
        toast('已保存练习片段');
      };
      $('pinTitle').onkeydown = (e) => {
        if (e.key === 'Enter') $('addPin').click();
      };
      place();
    },
    align() {
      if (view.compact) videoMode(false);
      v.pause();
      endCount();
      if (fresh || rawTime < time(0)) seekQ(0);
      const q = grid.reduce((a, b) => (Math.abs(b - pos) < Math.abs(a - pos) ? b : a));

      box(
        '同步校准',
        '<div class="cell"><label id="offsetLabel">全曲视频偏移</label><output id="offsetText"></output></div><div class="multi">' +
          btn('early', '−10') +
          slider('offset', Math.round(cfg.offset * 1000), -1500, 1500, 10) +
          btn('late', '+10') +
          '</div><div class="cell"><strong>' +
          fmtQ(q) +
          '</strong><span class="sub" id="localTime"></span></div><div class="pattern">' +
          btn('earlier', '前一帧') +
          btn('later', '后一帧') +
          btn('pinBeat', '对齐此帧') +
          '</div>' +
          small('逐帧找到拨弦瞬间，然后点「对齐此帧」。局部校准会在相邻校准点之间平滑过渡。') +
          '<div class="acts"><span class="sub" id="adjustments"></span><div class="flex"></div>' +
          btn('resetSync', '恢复自动同步') +
          '</div>',
      );
      function refresh() {
        const n = Math.round(cfg.offset * 1000);
        $('offset').value = n;
        rangePaint($('offset'));
        $('offsetText').textContent = (n > 0 ? '+' : '') + n + ' ms';
        $('localTime').textContent = clock(rawTime, true);
        $('adjustments').textContent = cfg.anchors.length + ' 个校准点';
      }
      const move = (n) => {
        cfg.offset = clip(n, -1500, 1500) / 1000;
        rebuildTime();drawChapters();
        seek(time(q), { keep: true });
        save();
        renderLoop();
        refresh();
      };
      $('offset').oninput = (e) => move(+e.target.value);
      $('early').onclick = () => move(Math.round(cfg.offset * 1000) - 10);
      $('late').onclick = () => move(Math.round(cfg.offset * 1000) + 10);
      $('earlier').onclick = () => {
        stepFrame(-1);
        refresh();
      };
      $('later').onclick = () => {
        stepFrame(1);
        refresh();
      };
      $('pinBeat').onclick = () => {
        const old = cfg.anchors,
          offset = rawTime - cfg.offset - lerp(timeline, q);
        if (Math.abs(offset) > 2) return toast('单个拍位最多微调 2 秒，请先跳到要校准的拍位');
        cfg.anchors = [...old.filter((p) => p[0] !== q), [q, offset]].sort((a, b) => a[0] - b[0]);
        rebuildTime();
        if (map.some((p, i) => i && p[1] <= map[i - 1][1]) || map.at(-1)[1] >= duration || map[0][1] < 0) {
          cfg.anchors = old;
          rebuildTime();
          return toast('该帧会使相邻拍点交叉，请缩小调整量');
        }
        save();
        seekQ(q);
        renderLoop();
        refresh();
        toast('已保存此拍的同步位置');
      };
      $('resetSync').onclick = () => {
        lastOffsetTime = 0;
        cfg.anchors = [];
        move(0);
        lastOffsetTime = 0;
        toast('已恢复自动同步 · ⌘Z 可撤销');
      };
      refresh();
    },
    help() {
      const keys = [
        ['播放 / 暂停', '空格'],
        ['撤销 / 重做修改', '⌘Z / ⇧⌘Z'],
        ['前后移动一拍', '←　→'],
        ['上一小节 / 下一小节', 'Shift + ←　→'],
        ['上一帧 / 下一帧', ',　.'],
        ['后退 / 前进 10 秒', 'J　K'],
        ['收起 / 显示视频', 'V'],
        ['显示 / 隐藏旋律音', 'T'],
        ['显示 / 隐藏和弦', 'C'],
        ['上一音 / 下一音', '[　]'],
        ['减速 / 加速', '−　+'],
        ['循环 / 节拍器', 'L　M'],
        ['跳转小节 / 放大视频', 'G　F'],
        ['编辑指法 / 帮助', 'E　?'],
        ['手动切换日间 / 夜间', 'N'],
      ];
      box(
        '练习指南',
        small('按 C 显示推定和弦，按 T 对照旋律。点击和弦名可跳到换和弦的位置，悬停查看构成音。和弦按实音标注，变调夹指型见提示。') +
        small(
          '点击谱上的数字或拍位看对应画面。拖选音符即可循环，从小节号拖动可按整小节选取。拖动谱面或波形的蓝色手柄调整首尾，松手后恢复原来的播放状态，拖动中按 Esc 可取消。',
        ) +
          small(
            '右手绿色标记表示本次拨弦。P 拇指、I 食指、M 中指、A 无名指。左手击、勾、滑的目标音通常不重拨。亮蓝是当前音，浅蓝是预按或保持的手指，无需重拨。双手指法来自演奏画面、前后动作与谱面推断。',
          ) +
          small(
            '力度从弱到强为 pp、p、mp、mf、f、ff。和弦显示其中最强一弦。结合原声和谱面估计，同响各弦的轻重仅供参考。点力度可逐弦调整，改变合成吉他试听，保留视频原声。',
          ) +
          small(
            '指板数字表示品位，食、中、无、小、拇表示左手手指。0 是空弦，浅色连线表示横按。悬停在左手说明上可查看手型依据。指法综合画面与把位推断，可在「编辑指法」中修改。谱上速度取自原稿，实速是当前小节的平均速度。',
          ) +
          small('点右上角外观图标旁的下拉箭头可选「跟随系统」。点击月亮、太阳或按 N 会切回手动模式。') +
          keys
            .map(([label, key]) => '<div class="keyrow"><span>' + label + '</span><kbd>' + key + '</kbd></div>')
            .join('') +
          small(
            merry
              ? '夹第 3 品，0 代表变调夹后的空弦。拍点和节拍器会跟随拍号。N.H. 为自然泛音，轻触品丝。第 138–143 小节是实际弹出的反复段。'
              : hotel
                ? '首音在 00:01.796。第 65–72 小节的 AH 为人工泛音，左手按谱面品位，右手在高 12 品处轻触。NH 为自然泛音。H、P、B、sl. 分别表示击弦、勾弦、推弦和滑音。'
                : '首个和弦在 00:07.700。默认从这里开始，拖动底部波形可看完整片头。演奏视频有切镜，部分段落看不到手。',
          ),
        true,
      );
    },
    edit() {
      endCount();
      v.pause();
      const e = here(pos);
      seekQ(e.q);
      const current = fingers(e);
      const fields = names
        .map(
          (name, i) =>
            '<label>' +
            (i + 1) +
            ' 弦 ' +
            name +
            '<select id="str' +
            i +
            '">' +
            [null, 'X', ...Array.from({ length: 21 }, (_, i) => i)]
              .map((f) => '<option value="' + (f ?? '') + '">' + (f ?? '—') + '</option>')
              .join('') +
            '</select></label>',
        )
        .join('');
      const manual = cfg.review ? cfg.handEdits[e.tick] || [] : [];
      const choices = names
        .map(
          (name, s) =>
            '<label><select id="finger' +
            s +
            '" aria-label="' +
            (s + 1) +
            ' 弦左手手指"><option value="0">自动</option>' +
            hand.labels
              .map((label, id) =>
                id && (id !== 5 || s === 5) ? '<option value="' + id + '">' + label + '</option>' : '',
              )
              .join('') +
            '</select></label>',
        )
        .join('');
      box(
        '指法与力度 · ' + fmtQ(e.q),
        '<div class="fretfields">' +
          fields +
          '</div><div class="cell"><strong>左手手指</strong>' +
          btn('autoFingers', '恢复自动') +
          '</div><div class="fretfields handfields">' +
          choices +
          '</div><div class="cell pickTitle"><strong>右手拨弦</strong>' +
          btn('autoPicks', '恢复自动') +
          '</div><div class="fretfields handfields">' +
          names
            .map(
              (_, s) =>
                '<label><select id="pick' +
                s +
                '" aria-label="' +
                (s + 1) +
                ' 弦右手动作"><option value="">自动</option>' +
                Object.entries(right.labels)
                  .map(([id, txt]) => '<option value="' + id + '">' + txt + '</option>')
                  .join('') +
                '</select></label>',
            )
            .join('') +
          '</div><div class="cell"><strong>力度 <span class="sub">1–127</span></strong>' +
          btn('autoLevel', '恢复估计') +
          '</div><div class="fretfields levelFields">' +
          names
            .map(
              (_, s) =>
                '<label><input id="force' +
                s +
                '" type="number" min="1" max="127" step="1" aria-label="' +
                (s + 1) +
                ' 弦力度"><span id="forceLabel' +
                s +
                '"></span></label>',
            )
            .join('') +
          '</div><div class="levelControl"><label id="allForceLabel">整体轻重</label>' +
          slider('allForce', 80, 1, 127) +
          '<output id="forceValue"></output></div>' +
          '<div id="handWarning" role="alert" hidden></div>' +
          small(
            '0 为空弦，X 为闷音，横线表示不弹。指法与分弦力度为建议值。改力度影响合成吉他，原视频音量由混音调节。',
          ) +
          '<div class="acts">' +
          btn('restoreFret', '还原此音') +
          btn('previewFret', icon('Volume2') + '试听') +
          '<div class="flex"></div>' +
          btn('saveFret', '应用', 'primary') +
          '</div>',
        true,
      );
      const set = (f) => f.forEach((v, i) => ($('str' + i).value = v ?? ''));
      const get = () =>
        names.map((_, i) => {
          const x = $('str' + i).value;
          return x === '' ? null : x === 'X' ? 'X' : +x;
        });
      set(current);
      const readManual = () => names.map((_, s) => (hand.pressed(get()[s]) ? +$('finger' + s).value : 0));
      const rawPicks = cfg.review ? cfg.pickEdits[e.tick] || [] : [];
      const rawForce = levels(e);
      const readPick = () => get().map((f, s) => (f === null ? '' : $('pick' + s).value));
      const readForce = () =>
        get().map((f, s) => (f === null ? 0 : clip(Math.round(+$('force' + s).value || 1), 1, 127)));
      let scales = [];
      const showForce = (capture = true) => {
        const v = readForce(),
          peak = Math.max(...v, 1);
        if (capture) scales = v.map((a) => a / peak);
        v.forEach((x, s) => ($('forceLabel' + s).textContent = x ? right.steps[right.tier(x)] : ''));
        $('allForce').value = peak;
        rangePaint($('allForce'));
        $('allForce').disabled = !v.some(Boolean);
        $('forceValue').textContent =
          right.steps[right.tier(peak)] + ' ' + right.words[right.tier(peak)] + ' · ' + peak;
      };
      const setForce = (v) => {
        get().forEach((f, s) => ($('force' + s).value = f === null ? '' : v[s] || 76));
        showForce();
      };
      $('allForce').oninput = () => {
        const main = +$('allForce').value;
        get().forEach((f, s) => {
          if (f !== null) $('force' + s).value = clip(Math.round(main * (scales[s] || 1)), 1, 127);
        });
        showForce(false);
      };
      $('autoLevel').onclick = () => setForce(levels(e, get(), null));
      $('autoPicks').onclick = () => {
        names.forEach((_, s) => ($('pick' + s).value = ''));
        previewHands();
      };
      names.forEach((_, s) => {
        const field = $('force' + s);
        field.oninput = () => showForce();
        field.onchange = () => {
          field.value = readForce()[s];
          showForce();
        };
        $('pick' + s).value = rawPicks[s] || '';
        $('pick' + s).onchange = () => previewHands();
      });
      setForce(rawForce);
      function previewHands() {
        const mapped = { ...cfg.handEdits, [e.tick]: readManual() };
        const trial = computeHandPlan({ ...revisions, ...cfg.edits, [e.tick]: get() }, mapped);
        const focus = get();
        const testPick = right.plan(
          events,
          (ev) => (ev.tick === e.tick ? focus : cfg.edits[ev.tick] || revisions[ev.tick] || ev.f),
          { ...cfg.pickEdits, [e.tick]: readPick() },
          song,
          (q) => lerp(timeline, q),
        );
        const badPick = testPick.conflicts.length > 0;
        const failed = trial.conflicts.length > 0 || badPick;
        $('handWarning').hidden = !failed;
        $('handWarning').textContent = failed
          ? '这组指法与同时按住的音冲突。请调整手指，或点「恢复自动」。'
          : '';
        if (badPick) $('handWarning').textContent = '同一手指不能同时分拨两根弦。请换指，或指定扫弦、顺拨。';
        $('saveFret').disabled = failed;
        get().forEach((v, s) => {
          const pick = $('pick' + s);
          pick.disabled = v === null;
          $('force' + s).disabled = v === null;
          if (v === null) {
            $('force' + s).value = '';
            pick.value = '';
          }
          if (v !== null && !$('force' + s).value) $('force' + s).value = levels(e, focus, null)[s];
          const code = testPick.digits[e.tick][s];
          pick.options[0].textContent = pick.disabled ? '—' : '荐·' + (right.tags[code] || '—');
          const sel = $('finger' + s);
          sel.disabled = !hand.pressed(v);
          if (sel.disabled) sel.value = '0';
          const d = trial.digits[e.tick][s];
          sel.options[0].textContent = sel.disabled ? '—' : d ? '荐·' + hand.labels[d][0] : '自动';
        });
        showForce();
      }
      const resetHands = () => {
        names.forEach((_, s) => ($('finger' + s).value = '0'));
        previewHands();
      };
      names.forEach((_, s) => {
        $('finger' + s).value = String(manual[s] || 0);
        $('finger' + s).onchange = previewHands;
        $('str' + s).onchange = () => {
          $('finger' + s).value = '0';
          $('pick' + s).value = '';
          previewHands();
        };
      });
      previewHands();
      $('autoFingers').onclick = resetHands;
      $('restoreFret').onclick = () => {
        const original = revisions[e.tick] || e.f;
        set(original);
        names.forEach((_, s) => ($('pick' + s).value = ''));
        resetHands();
        setForce(levels(e, original, null));
      };
      $('previewFret').onclick = () => {
        unlock();
        silence();
        const notes = get(),
          row = [e.tick];
        // Keep the preview in the same bass-to-treble order as the timed roll.
        const order = canon && cfg.review && piece.roll?.[e.tick] ? [5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5];
        for (const i of order) {
          const f = notes[i];
          if (f !== null) row.push(f === 'X' ? 0 : pitch(e, i, f), 1100);
        }
        const oldPart=synth.part;synth.part=null;
        const oldStrength = synth.strength,
          values = readForce();
        synth.strength = (t, n, r, k) => strengthFor(e, notes, values, n, r, k);
        const prev = synth.overrides;
        synth.overrides = { [e.tick]: row };
        midiBus.gain.cancelScheduledValues(ctx.currentTime);
        midiBus.gain.value = 0.75;
        synth.schedule(e.q, e.q + 0.001, (q) => ctx.currentTime + 0.02 + (q - e.q) * 0.6);
        synth.overrides = prev;
        synth.strength = oldStrength;synth.part=oldPart;
      };
      $('saveFret').onclick = () => {
        const f = get();
        const choices = readManual(),
          picks = readPick(),
          vel = readForce(),
          auto = levels(e, f, null);
        if (picks.some(Boolean)) cfg.pickEdits[e.tick] = picks;
        else delete cfg.pickEdits[e.tick];
        const changed = vel.map((v, s) => (v !== auto[s] ? v : 0));
        if (changed.some(Boolean)) cfg.levelEdits[e.tick] = changed;
        else delete cfg.levelEdits[e.tick];
        if (choices.some(Boolean)) cfg.handEdits[e.tick] = choices;
        else delete cfg.handEdits[e.tick];
        cfg.review = true;
        if (String(f) === String(revisions[e.tick] || e.f)) delete cfg.edits[e.tick];
        else cfg.edits[e.tick] = f;
        modal.close();
        refreshNotes();
        toast('指法与力度已保存在本机');
      };
    },
  };
  function revisionLabel() {
    $('revision').innerHTML =
      '<span class="' +
      (cfg.review ? 'review' : '') +
      '">' +
      (cfg.review ? working : original) +
      '</span>' +
      icon('ChevronDown');
  }
  function refreshNotes() {
    tune = null;
    save();
    silence();
    indexScore();
    makeOverrides();
    revisionLabel();
    lastBoard = '';
    layout();
  }
  function fingerLine(f) {
    return (
      f
        .map((v, i) => (v === null ? '' : i + 1 + '弦' + v))
        .filter(Boolean)
        .join(' ') || '休止'
    );
  }
  menus.revision = () => {
    const builtins = hotel ? piece.corrections : revisions;
    const candidates = events.slice();
    const included = new Set(events.map((e) => e.tick));
    for (const t of [...Object.keys(builtins || {}).map(Number), ...(piece.omitted || [])]) {
      if (included.has(t)) continue;
      candidates.push({
        tick: t,
        b: bars[barAt(t / 960)],
        q: t / 960,
        f: piece.oldFrets?.[t] || Array(6).fill(null),
      });
    }
    candidates.sort((a, b) => a.tick - b.tick);
    const list = candidates.filter(
        (e) =>
          builtins?.[e.tick] ||
          piece.omitted?.includes(e.tick) ||
          cfg.edits[e.tick] ||
          cfg.handEdits[e.tick] ||
          cfg.pickEdits[e.tick] ||
          cfg.levelEdits[e.tick],
      ),
      picks = new Map();
    for (const e of list) if (!picks.has(e.b.n)) picks.set(e.b.n, e);
    box(
      '谱面版本',
      '<div class="multi">' +
        btn('revOn', working, cfg.review ? 'on' : '') +
        btn('revOff', original, cfg.review ? '' : 'on') +
        '</div>' +
        small(
          merry
            ? '参考 Guitar Pro、MIDI 与原声。夹第 3 品，品位相对变调夹计数。第 138–143 小节按演奏展开反复。选择基础谱可暂时隐藏个人改动。'
            : hotel
              ? '按画面与原声校订。第 113–119 小节按第二遍实弹单独处理。逐音对照可查本次校订与个人改动，基础谱保留内置校订。'
              : '蓝色品位表示改动。内置修订涉及 ' +
                Object.keys(revisions).length +
                ' 处，另撤去 6 处原起音。第 106、107、113 小节按实弹重排。H 是击弦，P 是勾弦。切换版本同步更新节奏、指板与试听。',
        ) +
        '<div class="cell"><strong>跳到修订处</strong><span class="sub">' +
        picks.size +
        ' 个小节</span></div><div class="pattern" id="revList"></div><div class="acts">' +
        btn('diff', '逐音对照') +
        '<div class="flex"></div>' +
        btn('resetNotes', '撤销个人改动') +
        '</div>',
    );
    $('revOn').onclick = () => {
      cfg.review = true;
      refreshNotes();
      closePop();
    };
    $('revOff').onclick = () => {
      cfg.review = false;
      refreshNotes();
      closePop();
    };
    for (const [n, e] of picks) {
      const b = node('button', '', $('revList'));
      b.textContent = n;
      b.onclick = () => {
        closePop();
        seekQ(e.q);
      };
    }
    const personalCount = new Set([
      ...Object.keys(cfg.edits),
      ...Object.keys(cfg.handEdits),
      ...Object.keys(cfg.pickEdits),
      ...Object.keys(cfg.levelEdits),
    ]).size;
    $('diff').disabled = !list.length;
    $('resetNotes').disabled = !personalCount;
    $('resetNotes').onclick = () => {
      box(
        '撤销个人改动',
        small('将清除本机保存的 ' + personalCount + ' 处个人指法和力度设置。内置校订会保留。') +
          '<div class="acts">' +
          btn('cancelEdits', '取消') +
          btn('doReset', '确认清除', 'primary') +
          '</div>',
      );
      $('cancelEdits').onclick = menus.revision;
      $('doReset').onclick = () => {
        cfg.edits = {};
        cfg.handEdits = {};
        cfg.pickEdits = {};
        cfg.levelEdits = {};
        refreshNotes();
        closePop();
      };
    };
    $('diff').onclick = () => {
      closePop();
      box(
        original + '与' + working,
        small('点击一行即可跳转。数字表示弦号和品位，X 表示闷音。') +
          '<div class="list" id="diffs" style="max-height:54vh"></div>',
        true,
      );
      for (const e of list) {
        const item = node('button', 'item', $('diffs'));
        item.style.width = '100%';
        node('span', '', item).textContent =
          fmtQ(e.q) +
          '　' +
          clock(time(e.q), true) +
          (cfg.edits[e.tick] || cfg.handEdits[e.tick] || cfg.levelEdits[e.tick] || cfg.pickEdits[e.tick]
            ? '　个人'
            : '');
        node('span', 'sub', item).textContent =
          (piece.omitted?.includes(e.tick)
            ? fingerLine(piece.oldFrets[e.tick]) + ' → 取消此处起音'
            : (builtins?.[e.tick]
                ? (piece.oldFrets?.[e.tick] ? fingerLine(piece.oldFrets[e.tick]) : '原位置无音') +
                  ' → ' +
                  fingerLine(builtins[e.tick])
                : fingerLine(e.f)) + (cfg.edits[e.tick] ? ' → ' + fingerLine(cfg.edits[e.tick]) : '')) +
          (cfg.handEdits[e.tick]
            ? ' · ' +
              cfg.handEdits[e.tick]
                .map((d, s) => (d ? s + 1 + '弦' + hand.labels[d] : ''))
                .filter(Boolean)
                .join(' ')
            : '') +
          (cfg.pickEdits[e.tick]
            ? ' · 右手 ' +
              cfg.pickEdits[e.tick]
                .map((d, i) => (d ? i + 1 + '弦' + right.labels[d] : ''))
                .filter(Boolean)
                .join(' ')
            : '') +
          (cfg.levelEdits[e.tick]
            ? ' · 力度 ' +
              cfg.levelEdits[e.tick]
                .map((v, i) => (v ? i + 1 + '弦' + v : ''))
                .filter(Boolean)
                .join(' ')
            : '');
        item.onclick = () => {
          modal.close();
          seekQ(e.q);
        };
      }
    };
    place();
  };
  function openMenu(b) {
    const name = b.dataset.open,
      old = opened;
    closePop();
    if (old === name) return;
    if(lab?.training?.active && ['loop','lesson','saved','library','align','edit'].includes(name))lab.training.stop();
    if(lab?.queued && ['loop','lesson','saved','library','align','edit'].includes(name))lab.cancel();
    if(lessonReturn && ['lesson','loop','saved','library','speed','align'].includes(name)) finishLesson();
    if (name !== 'help' && name !== 'edit') {
      opener = b;
      opened = name;
    }
    menus[name]();
  }
  document.querySelectorAll('[data-open]').forEach((b) => (b.onclick = () => openMenu(b)));
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (!pop.hidden && !pop.contains(e.target) && !e.target.closest('[data-open]')) closePop();
    },
    true,
  );
  modal.addEventListener('click', (e) => {
    const r = modal.getBoundingClientRect();
    if (e.target === modal && (e.x < r.left || e.x > r.right || e.y < r.top || e.y > r.bottom)) modal.close();
  });
  modal.onclose = () => {
    if ($('previewFret')) {
      silence();
      mix();
    }
    modal.replaceChildren();
  };
  window.addEventListener('resize', place);
  document.addEventListener('keydown', (e) => {
    if($('sources').open || $('lab').open || lab?.training?.pedal(e))return;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase()==='z' && !modal.open && !e.target.matches('input,textarea,[contenteditable]')) {
      e.preventDefault();historyChange(e.shiftKey);return;
    }
    if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey || modal.open) return;
    if (drag?.host) {
      if (e.key === 'Escape') cancelResize();
      e.preventDefault();
      return;
    }
    if (e.key === 'Escape') {
      if (!pop.hidden) closePop();
      else if ($('screen').classList.contains('big')) big();
      else if (countIn) endCount();
      else if (looping) toggleLoop();
      return;
    }
    if (e.target.matches?.('input:not([type=range]),select,textarea')) return;
    let k = e.key.toLowerCase();
    if (e.target.matches?.('input[type=range]') && k.startsWith('arrow')) return;
    const actions = {
      ' ': startPlayer,
      m: () => $('metro').click(),
      n: () => nightMode.click(),
      l: toggleLoop,
      g: () => $('jump').click(),
      e: () => $('edit').click(),
      '?': () => $('help').click(),
      f: big,
      j: () => skipSeconds(-10),
      k: () => skipSeconds(10),
      v: () => videoMode(!view.compact),
      t: () => setMelody(!view.melody),
      c: () => $('chordMode').click(),
      ',': () => stepFrame(-1),
      '.': () => stepFrame(1),
      arrowleft: () => seekQ(e.shiftKey ? neighboringBar(-1) : neighboringBeat(-1)),
      arrowright: () => seekQ(e.shiftKey ? neighboringBar(1) : neighboringBeat(1)),
      '[': () => seekQ(here(Math.max(0, pos - 0.006)).q),
      ']': () => seekQ(events[Math.min(events.length - 1, indexAt(events, pos + 0.005, (e) => e.q) + 1)].q),
      '-': () => rate(cfg.speed - 0.05),
      '=': () => rate(cfg.speed + 0.05),
      '+': () => rate(cfg.speed + 0.05),
      home: () => seekQ(0),
      end: () => seekQ(bars.at(-1).start),
    };
    if (actions[k]) {
      e.preventDefault();
      if (!['arrowleft', 'arrowright', ',', '.', '[', ']', '-', '+', '='].includes(k) && e.repeat) return;
      if (!pop.hidden) closePop();
      actions[k]();
    }
  });
  const practiceAPI={
    song,$,v,clip,fmtQ,clock,here,fingers,time,quarter,toast,node,stats,cfg,save,title,closePop,layout,rate,
    pitch,barAt,videoMode,mix,unlock,levels,rangeText,silence,renderLoop,remember,total,beats,grid,
    get events(){return events;}, get bars(){return bars;}, get current(){return currentBar;},
    get pos(){return pos;},get loop(){return looping?loop:null;},get speed(){return cfg.speed;},
    get countdown(){return countIn;},get metro(){return metro;},get view(){return view;},
    get master(){return masterBus;},get ctx(){return ctx;},
    snap:q=>grid[indexAt(grid,q+.000001,x=>x)],after:nextGrid,
    picks:e=>picking.digits[e.tick],digits:e=>handPlan.digits[e.tick],grip:e=>gripAt(e,e.q),
    lesson:e=>lessonInfo(e,gripAt(e,e.q)),endLesson:finishLesson,
    snapshot:()=>({loop,looping,rounds,speed:cfg.speed,camera:cfg.camera,compact:view.compact}),
    restore(o){loop=o.loop;looping=o.looping;renderLoop();rounds=o.rounds;changeCamera(o.camera);if(view.compact!==o.compact)videoMode(o.compact);rate(o.speed);remember(true);},
    seek:seekQ,play:()=>startPlayer(),pause(){endCount();v.pause();},
    camera(value){if(view.compact)videoMode(false);changeCamera(value);},
    setLoop(a,b){loop=[a,b];looping=true;rounds=0;renderLoop();}
  };
  lab=window.Workbench(practiceAPI);
  // Wide, short windows still need room for the full fingering panel.
  const fitStudio=new ResizeObserver(()=>{
    if(view.compact)return;
    const studio=$('studio'),tools=$('moviebar'),panel=$('boardWrap');
    const spacing=getComputedStyle(studio);
    const available=studio.clientHeight-parseFloat(spacing.paddingTop)-parseFloat(spacing.paddingBottom)
      -tools.offsetHeight-parseFloat(getComputedStyle(tools).marginTop)-panel.offsetHeight-2;
    studio.style.setProperty('--fit-video',Math.floor(Math.max(innerHeight < 620 ? 100 : 144,available)*16/9)+'px');
    camera.render(true);
  });
  for(const id of ['studio','boardWrap','moviebar'])fitStudio.observe($(id));
  revisionLabel();
  makeOverrides();
  mix();
  rate(cfg.speed);
  followState(false);
  updateMelodyControl();
  updateChordControl();
  displayMode();
  if (view.compact) videoMode(true);
  new ResizeObserver(() => {
    layout();
    paintWave(rawTime / duration, true);
    setTransform();
  }).observe(paper);
  layout();
  try {
    const state = JSON.parse(sessionStorage.getItem(positionKey) || localStorage.getItem(positionKey) || 'null');
    if (state) {
      if (!state.fresh && Number.isFinite(state.t)) seek(state.t);
      if (Array.isArray(state.loop) && state.loop.every(Number.isFinite) && state.loop[0]>=0 && state.loop[0]<state.loop[1] && state.loop[1]<=total) {
        loop = state.loop;
        looping = state.looping;
        renderLoop();
      }
      metro=!!state.metro; act('metro',metro);
      sessionStorage.removeItem('xianpai.position.' + song);
    }
  } catch {}
  changeCamera(cfg.camera,false);
  restored=true;
  if (v.readyState >= 1) v.onloadedmetadata();
  window.onlinePicture.init({id:song,title,video:v,element:$('screen'),button:$('source'),closePop,
    pause:practiceAPI.pause,clock:()=>requested??v.currentTime,
    camera:()=>({crops:camera.crops(),zoom,x:panX/$('screen').clientWidth||0,y:panY/$('screen').clientHeight||0})});
})();
