'use strict';
// Listening/reading guide for these particular arrangements, in concert pitch.
// One token per performed bar. A comma changes harmony at a 1-based beat
// in the local metre. "-" leaves a rest or an unharmonised run unlabelled.
window.Chords = (() => {
  const charts = { canon: [], hotel: [], merry: [] };
  function phrase(song, start, pattern) {
    pattern.trim().split(/\s+/).forEach((bar, i) => { charts[song][start+i] = bar; });
  }

  // Canon. The sixth bass note is normally E under a C shape. Do not
  // reinterpret the alternating bass of the final tremolo as new chords.
  for (let start = 1; start <= 177; start += 8)
    phrase('canon',start,'C G Am Em F C/E F G');
  const c = charts.canon;
  for (const n of [3,11,19,27,35,43,51,59,67,75,83,107,115,123,131,139,147,155,163]) c[n]='Am7';
  for (const n of [18,20,24]) c[n]=n===20 ? 'Em,3:Em7' : 'G,3:G7';
  for (const n of [26,34,42,50,58,66,74,82,106,114,122,130,138,146,154,162]) c[n]='G7';
  c[31]='Dm7';
  for (const n of [32,40]) c[n]='G7sus4,4:G7';
  c[48]='Gsus4,3:G';
  for (const n of [56,64,128]) c[n]='Gsus4,2.5:G';
  for (const n of [62,126,142,150,158,166]) c[n]='C';
  for (const n of [137,145,153,161]) c[n]='C,4:Dm';
  for (const n of [139,147]) c[n]='Am7,4:Dm';
  phrase('canon',185,'C -');

  // Hotel California. Account for the two choruses and the repeated solo.
  const h = charts.hotel;
  for (const start of [1,9,17,25,41,49,65,73,81,89,97,105,113])
    phrase('hotel',start,'Bm F#7 A E7 G D Em7 F#7');
  for (const start of [33,57]) phrase('hotel',start,'G D F#7 Bm G D Em F#7');
  phrase('hotel',1,'Bm F# A,3:Asus4,4:A E9 G D,3:D/F#,4:D Em7 F#,3:F#7');
  h[12]='E';
  h[16]='F#';
  for (const n of [20,28,44,52,76]) h[n]='Eadd9,3:E7';
  for (const n of [18,26,42,50,66,74]) h[n]='F#,2:F#7';
  h[62]='D,3:D/F#';
  h[90]='F#7/E,2:F#7';
  for (const n of [111,119]) h[n]='Em';
  for (const n of [112,120]) h[n]='F#';
  phrase('hotel',121,'Bm -');

  // Merry Go Round. The GP file uses relative frets. The labels here
  // already include capo 3. Reprises use the expanded video numbering.
  const m = charts.merry;
  phrase('merry',1,'- - - D7 D Gm/D');
  phrase('merry',7,'Cm D7 Gm Gm Cm F7 Bbmaj7 Bb');
  phrase('merry',15,'Em7b5 A7 Dm7 C Bb Am7b5 D D7 D7 -');
  phrase('merry',25,'Gm Gm/D Gm Gm/D');
  for (const start of [29,45,98]) {
    phrase('merry',start,'Cm D7 Gm Gm Cm7 F7 Bbmaj7 Bb');
    phrase('merry',start+8,'Em7b5 A7 Dm7 C Bb A7 D D');
  }
  m[42]='Am7b5';
  m[44]='Gm/D';
  m[60]='D';
  phrase('merry',61,'D7 D');
  for (const start of [63,147]) {
    phrase('merry',start,'F7 Fsus4,3:F Bb Bb F7 Fsus4 Bb Bb');
    phrase('merry',start+8,'Dm Dm7 A A Dm7 Dm7 A A');
    phrase('merry',start+16,'D7 D7 Gm Gm C C7 F F');
    phrase('merry',start+24,'E/B E7 Asus4,2:A A7 Cm7 C6 D7 D7 D7');
  }
  m[96]='-';
  m[97]='Gm/D';
  phrase('merry',112,'D5 D5 D5 D5 -');
  phrase('merry',117,'Gm F Gm D7 - - Cm G7 G7 G7b9 G7b9 - Cm/G');
  for (const start of [130,138])
    phrase('merry',start,'Abmaj7 Cm Ab,2:Bb Ebmaj7 D7/A Cm/G,2:F');
  phrase('merry',136,'Eb D,2:Cm/G');
  phrase('merry',144,'Eb,3:D G -');
  phrase('merry',180,'3:D - G#m -');
  for (const start of [184,200]) {
    phrase('merry',start,'Am D7 D7 Am Am/C Dm G7 C C7');
    phrase('merry',start+9,'F#m7b5 B7 Em7 D C Bm7 Em');
  }
  m[214]='B';
  phrase('merry',215,'E5 E5 E B E B E E9 - -');

  // Interval together with its diatonic letter offset, for correctly
  // spelled thirds, sevenths and alterations (F#7 contains A#, not Bb).
  const intervals = {
    '': [0,4,7], m:[0,3,7], '5':[0,7], '6':[0,4,7,9],
    '7':[0,4,7,10], m7:[0,3,7,10], maj7:[0,4,7,11], m7b5:[0,3,6,10],
    sus4:[0,5,7], '7sus4':[0,5,7,10], add9:[0,4,7,14],
    '9':[0,4,7,10,14], '7b9':[0,4,7,10,13],
  };
  const letters = 'CDEFGAB', natural = [0,2,4,5,7,9,11];
  const noteNumber = n => natural[letters.indexOf(n[0])] + (n[1]==='#' ? 1 : n[1]==='b' ? -1 : 0);
  const display = text => text.replaceAll('#','♯').replaceAll('b','♭');
  const shapes = ['C','C#','D','Eb','E','F','F#','G','G#','A','Bb','B'];
  const relative = n => shapes[(noteNumber(n)+9)%12];
  function symbol(text) {
    const [,root,type,bass] = /^([A-G][#b]?)([^/]*)(?:\/([A-G][#b]?))?$/.exec(text);
    const steps = intervals[type];
    const tones = steps.map(step => {
      const offset = step === 0 ? 0 : step >= 13 ? 1 : step >= 10 ? 6 : step === 9 ? 5 :
        step >= 6 ? 4 : step === 5 ? 3 : 2;
      const letter = (letters.indexOf(root[0])+offset)%7;
      const pc = (noteNumber(root)+step)%12;
      const delta = (pc-natural[letter]+18)%12-6;
      return { pc, name:letters[letter] + (delta < 0 ? '♭' : '♯').repeat(Math.abs(delta)) };
    });
    const shape = relative(root) + type + (bass ? '/' + relative(bass) : '');
    return {bassPC:(noteNumber(bass||root)+12)%12,name:display(text),shape:display(shape),tones,bass:bass && display(bass)};
  }
  function forBar(song, bar) {
    const entry = charts[song]?.[bar.n];
    if (!entry || entry === '-') return [];
    return entry.split(',').map(item => {
      const parts = item.split(':'), name = parts.pop(), beat = +(parts[0] || 1);
      return {...symbol(name), beat, local:(beat-1)*bar.unit};
    });
  }
  // One playable reference voicing per chord, string 6 to string 1.
  // These illustrate the complete harmony, not the exact notes of an arpeggio.
  const grips={
    C:'x32010',G:'320003',Am7:'x02010',Em:'022000',F:'133211','C/E':'032010',
    G7:'320001',Em7:'020000',Dm7:'xx0211',G7sus4:'330011',Gsus4:'330013',Am:'x02210',Dm:'xx0231',
    Bm:'x24432','F#':'244322',A:'x02220',Asus4:'x02230',E9:'020102',D:'xx0232','D/F#':'2x0232',
    'F#7':'242322',E:'022100',Eadd9:'024100',E7:'020100','F#7/E':'0x4322',
    B7:'x21202',B:'x24442','Em/B':'x22000',D7:'xx0212',Gmaj7:'320002',
    'C#m7b5':'x4545x',Bm7:'x24232','F#m7b5':'2x221x',Dsus4:'xx0233',A7:'x02020',
    'C#/G#':'446664','C#7':'x46464','F#sus4':'244422',A6:'x02222',B5:'x244xx',
    E7b9:'020101','Am/E':'002210',Fmaj7:'xx3210',Cmaj7:'x32000','B7/F#':'221202',
    Fm:'133111','F#m':'244222','F#m/A':'x04222',Ebm7b5:'x6767x','G#7':'464544',
    'C#m7':'x46454','G#m7':'464444','C#m':'x46654','G#':'466544','C#5':'x466xx',
    'C#':'x46664','C#9':'x43444'
  };
  function voicing(song,n,chord){
    const key=(song==='merry'?chord.shape:chord.name).replaceAll('♯','#').replaceAll('♭','b');
    const shape=(key==='Bm' && song==='hotel' && n===1)?'799777':grips[key];
    if(!shape)return null;
    const pitches=[40,45,50,55,59,64],capo=song==='merry'?3:0;
    const frets=Array.from(shape,t=>t==='x'?null:+t);
    return {frets,notes:frets.flatMap((f,i)=>f===null?[]:[pitches[i]+capo+f])};
  }
  function variations(song,n,chord){
    const base=voicing(song,n,chord);
    if(!base)return [];
    const result=[base], capo=song==='merry'?3:0, open=[40,45,50,55,59,64].map(x=>x+capo);
    const pcs=new Set(chord.tones.map(t=>t.pc)), shapes=[];
    for(let lo=1;lo<=10;lo++){
      const walk=(i,frets,notes)=>{
        if(i===6){
          if(notes.length<Math.max(4,pcs.size) || new Set(notes.map(x=>x%12)).size!==pcs.size)return;
          const used=frets.filter(Boolean), minimum=Math.min(...used);
          if(used.filter(x=>x!==minimum).length+1>4 || Math.max(...used)-minimum>3)return;
          if(String(frets)!==String(base.frets))shapes.push({frets,notes,minimum});
          return;
        }
        if(!notes.length || i===5)walk(i+1,[...frets,null],notes);
        for(let f=lo;f<lo+4;f++){
          const midi=open[i]+f;
          if(!pcs.has(midi%12)||(!notes.length && midi%12!==chord.bassPC))continue;
          walk(i+1,[...frets,f],[...notes,midi]);
        }
      };
      walk(0,[],[]);
    }
    for(const item of shapes.sort((a,b)=>b.notes.length-a.notes.length||a.minimum-b.minimum)){
      if(result.length>=3)break;
      if(result.every(v=>Math.abs(Math.min(...v.frets.filter(Boolean))-item.minimum)>=2))result.push(item);
    }
    return result;
  }
  return {forBar,voicing,variations};
})();
