'use strict';
global.window={};
require('../site/chords.js');
const chords=window.Chords;
const keys=new Set();
let total=0;
for (const s of ['canon','hotel','merry']) for(let n=1;n<=224;n++){
  for(const chord of chords.forBar(s,{n,unit:1})){
    const voice=chords.voicing(s,n,chord);
    const pcs=new Set(voice?.notes.map(x=>x%12)),tones=chord.tones.map(t=>t.pc);
    if(!voice || voice.notes[0]%12!==chord.bassPC || tones.some(x=>!pcs.has(x)) || [...pcs].some(x=>!tones.includes(x))) {
      console.error('Incorrect voicing',s,n,chord.name,chord.shape,tones,voice?.notes);
      process.exitCode=1;
    }
    keys.add(voice?.frets.join(','));total++;
  }
}
console.log(total,'chord labels and',keys.size,'voicings');
