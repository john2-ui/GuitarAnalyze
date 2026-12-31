'use strict';
// A study guide for these arrangements. The exported tracks merge all voices.
// Select an onset within a phrase first, then choose its leading sounding note.
window.Melody = (() => {
  // The central 1 is near the guitar's melody register. Minor tonic = 6.
  // Keep the reference through secondary dominants and passing chords.
  const keys = {
    canon: [[1, 60]],
    hotel: [[1, 62]],
    merry: [[1, 58], [71, 65], [93, 58], [123, 63], [145, 58],
      [155, 65], [177, 58], [184, 67], [217, 64]],
  };
  const scale = [0, 2, 4, 5, 7, 9, 11];
  const letters = 'CDEFGAB';
  const tonicNames = {58:'B♭', 60:'C', 62:'D', 63:'E♭', 64:'E', 65:'F', 67:'G'};
  function key(song, bar) {
    let tonic = 60;
    for (const [start, base] of keys[song] || []) if (bar >= start) tonic = base;
    return tonic;
  }
  function describe(midi, tonic) {
    const offset = midi - tonic, semitone = (offset % 12 + 12) % 12;
    // Choose the diatonic letter as well as the accidental. For example,
    // B minor's leading tone is A♯ (♯5 in D), not B♭.
    const chromatic = {1:0, 3:2, 6:3, 8:4, 10:6};
    if (tonic === 64) chromatic[8] = 5;
    if (tonic === 60 || tonic === 65 || tonic === 58 || tonic === 63) chromatic[3] = 1;
    const step = chromatic[semitone] ?? scale.indexOf(semitone);
    const letter = (letters.indexOf(tonicNames[tonic][0]) + step) % 7;
    const accidental = (n) => n < 0 ? '♭' : n > 0 ? '♯' : '';
    const delta = (midi - scale[letter] + 18) % 12 - 6;
    return {
      name: letters[letter] + accidental(delta) + (Math.floor((midi - delta) / 12) - 1),
      degree: accidental(semitone - scale[step]) + (step + 1),
      octave: Math.floor(offset / 12),
      reference: '1=' + tonicNames[tonic],
    };
  }
  // First eight bars are arpeggios, not a vocal line. Trace their upper figure.
  // Indices include muted attacks but not empty beat markers.
  const intro = [
    [2,3,5,7,8], [1,2,3,5], [2,3,5,6], [2,3,5],
    [2,3,4,5,6,7], [2,3,4], [2,3,5], [2,3,5],
    [1,2,3,4,5], [0,1,2,3,4,5], [1,2,3,4,5], [2,3,4,5],
    [1,2,3,4,5], [2,3,4,5,6], [1,2,3,4,5,6], [1,2,3,5],
  ];
  function passage(song, bar, i, pitch, chord) {
    if (song === 'hotel') {
      if (bar <= 16) return intro[bar - 1].includes(i);
      if (bar === 101) return i !== 11; // descending solo, including its low notes
      if (bar >= 81) return pitch >= 57;
      if ([36,60].includes(bar) && i >= 7) return true;
      if (bar === 62 && i > 2) return pitch >= 57;
      return pitch >= 58;
    }
    if (song === 'canon') {
      if (bar >= 169 && bar <= 184) return i % 4 !== 0; // tremolo above moving bass
      if (bar >= 97 && bar <= 104) return i === 3; // top of each broken chord
      if (bar >= 65 && bar <= 96) {
        if (bar === 67 || bar === 75 || bar === 83) return i !== 1;
        if (bar === 91 || bar === 92) return true;
        return pitch >= 53;
      }
      if (bar < 25) return i === 0;
      if (bar === 31) return true;
      if (bar >= 137 && bar <= 168) return pitch >= 57 || (chord && pitch >= 55);
      return pitch >= 55;
    }
    if (song === 'merry') {
      if (bar <= 8 || (bar >= 117 && bar <= 129) || bar >= 217) return true;
      if (bar === 24 || bar === 96 || bar === 116) return false;
      if (bar >= 25 && bar <= 27) return chord;
      if ((bar >= 181 && bar <= 184) || bar === 200) return true;
      if ([10,14,32,36,48,52,101,105,188,192,204,208].includes(bar)) return i > 0;
      if ([31,47,100].includes(bar)) return i < 2;
      if ([17,39,40,55,57,69,108,110,153].includes(bar)) return pitch >= 57;
      if (bar >= 59 && bar <= 60) return true;
      if ([66,150].includes(bar)) return i !== 1;
      if ([9,13,20,28,42,44,97,137].includes(bar)) return pitch >= 55;
      if (bar === 145) return i === 0 || i > 1;
      return pitch >= 57 && !(pitch < 60 && !chord &&
        [37,53,106,189,193,195,205,209,211].includes(bar));
    }
    return chord || pitch >= 55;
  }
  function plan(song, events, fingers, pitch, links) {
    const notes = new Map();
    let bar = 0, i = 0;
    for (const e of events) {
      if (bar !== e.b.n) { bar = e.b.n; i = 0; }
      const frets = fingers(e);
      const candidates = [];
      frets.forEach((fret,s) => {
        if (!Number.isInteger(fret) || fret < 0) return;
        if (!e.original && links?.[e.tick]?.[s] === 'n' && fret === e.f[s]) return;
        const midi = pitch(e,s,fret) + (song === 'merry' ? 3 : 0);
        candidates.push({s, fret, midi});
      });
      const best = candidates.sort((a,b) => b.midi - a.midi)[0];
      if (best && passage(song,bar,i,best.midi,candidates.length > 1)) {
        const info = describe(best.midi, key(song,bar));
        notes.set(e.tick, {...best, ...info, tick:e.tick, x:e.x});
      }
      i++;
    }
    return notes;
  }
  return { plan, describe, reference:(song,bar) => '1=' + tonicNames[key(song,bar)] };
})();
