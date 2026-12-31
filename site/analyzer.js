'use strict';
// All times are seconds on the take clock. A weak or masked onset is unscored.
window.TakeAnalyzer=(()=>{
  const freq=n=>440*2**((n-69)/12);
  const pitch=f=>69+12*Math.log2(f/440);
  const label=n=>'C C♯ D D♯ E F F♯ G G♯ A A♯ B'.split(' ')[Math.round(n)%12]+(Math.floor(Math.round(n)/12)-1);
  function attacks(samples,sr){
    const step=Math.round(sr*.005),frames=[];
    let peak=0,clipped=0,activity=0;
    for(let i=0;i<samples.length;i+=step){
      let sum=0,hi=0;
      for(let j=i;j<Math.min(samples.length,i+step);j++){
        const x=samples[j];sum+=x*x;hi+=(x-(samples[j-1]||0))**2;
        if(Math.abs(x)>.995)clipped++;
      }
      const level=Math.sqrt(sum/step),diff=Math.sqrt(hi/step);
      frames.push({level,diff});peak=Math.max(peak,level);
    }
    const floor=Math.max(.0015,peak*.013),hits=[];
    for(let i=0;i<frames.length;i++){
      const f=frames[i];if(f.level<floor)continue;activity++;
      let amp=0,hp=0;
      for(let j=i-8;j<i-1;j++)if(j>=0){amp+=frames[j].level/7;hp+=frames[j].diff/7;}
      const gain=f.level/(amp+floor*.5),edge=f.diff/(hp+floor*.08);
      if(gain<1.4&&edge<1.74)continue;
      const t=i*step/sr,last=hits.at(-1);
      const strength=Math.max(gain,edge*.66);
      if(last&&t-last.t<.064){
        if(strength>last.strength*1.55&&t-last.t>.027)Object.assign(last,{t,i,strength});
        continue;
      }
      hits.push({t,i,strength});
    }
    for(const h of hits){
      let high=0,power=0,tail=0,sustain=0;
      for(let j=h.i;j<Math.min(frames.length,h.i+19);j++){
        const f=frames[j];
        if(j<h.i+8){power=Math.max(power,f.level);high=Math.max(high,f.diff);}
        if(j>=h.i+10){tail=Math.max(tail,f.level);sustain=Math.max(sustain,f.diff);}
      }
      const brightness=high/(power+.00001)*sr;
      h.percussive=brightness>3900 && high>sustain*1.85 && (tail<power*.91||brightness>6100);
      h.level=power;
    }
    const problem=peak<.003||activity<2?'信号太弱':clipped>samples.length*.012?'输入削波，建议减小增益':hits.length===0?'没有清晰起音':'';
    return {hits,problem,peak};
  }
  // Evaluate a narrow band around each expected pitch. Skip short, ambiguous windows.
  function spectrum(samples,sr,notes){
    const n=samples.length;
    if(!n||!notes.length)return [];
    const strength=energyAt(samples,sr);
    return notes.filter(note=>{
      const f=freq(note);
      if(f*n/sr<9||f>=sr*.45)return false;
      const center=Math.max(...[-.16,0,.16].map(d=>strength(freq(note+d))));
      const offset=Math.max(1.2,25*sr/(n*f));
      const side=Math.max(strength(freq(note-offset)),strength(freq(note+offset)));
      const overtone=notes.some(x=>x<note&&Math.abs(f/freq(x)-Math.round(f/freq(x)))<.035);
      return center>.017&&center>side*1.65&&!overtone;
    });
  }
  // Integrate across the stable part of each note, downsampling for the guitar range.
  function energyAt(samples,sr){
    const step=Math.max(1,Math.floor(sr/10500)),n=Math.floor(samples.length/step);
    const data=new Float32Array(n);let energy=0;
    for(let i=0;i<n;i++){
      let x=0;for(let j=0;j<step;j++)x+=samples[i*step+j];
      x=x/step*(.5-.5*Math.cos(2*Math.PI*i/(n-1)));
      data[i]=x;energy+=x*x;
    }
    const at=f=>{
      if(energy<1e-7*n)return 0;
      const coeff=2*Math.cos(2*Math.PI*f*step/sr);
      let a=0,b=0;
      for(let i=0;i<n;i++){const x=data[i]+coeff*a-b;b=a;a=x;}
      return Math.max(0,a*a+b*b-coeff*a*b)/(n*energy);
    };
    at.level=energy/n;
    return at;
  }
  function dominant(samples,sr,before){
    const energy=energyAt(samples,sr),prior=before?.length>sr*.07?energyAt(before,sr):null,ranks=[];
    for(let note=36;note<=90;note++){
      const f=freq(note),fundamental=energy(f);
      if(fundamental<.022||f*samples.length/sr<8)continue;
      const residual=prior?prior(f)*prior.level/energy.level:0;
      if(residual>fundamental*.58)continue;
      ranks.push({note,power:fundamental-residual+.53*energy(2*f)+.28*energy(3*f)});
    }
    ranks.sort((a,b)=>b.power-a.power);
    if(!ranks.length||ranks[0].power<.056)return;
    const [first]=ranks;
    const second=ranks.find(x=>Math.abs(x.note-first.note)>1);
    if(second&&first.power<second.power*1.55)return;
    return first.note;
  }
  function tone(samples,sr,notes,before){
    if(!notes.length||samples.length<sr*.052)return {};
    if(notes.length>1)return {possible:spectrum(samples,sr,notes)};
    const heard=dominant(samples,sr,before);
    if(heard===undefined)return {};
    const f=window.stringPitch(samples,sr),midi=f?pitch(f):null;
    // Apply the same confidence gate before consulting the target note.
    if(midi===null||Math.abs(midi-heard)>.32)return {};
    const diff=heard-notes[0];
    if(diff!==0&&diff%12===0)return {ambiguous:true};
    return {heard,correct:diff===0};
  }
  function assess(data,sr,targets,offset=0){
    const signal=attacks(data,sr),{hits,problem}=signal;
    const results=[];let at=0,correct=0,scored=0,slap=0,slapTargets=0,matched=0,stable=0;
    for(const [i,event] of targets.entries()){
      const t=event.t+offset,prev=targets[i-1],next=targets[i+1];
      if(event.slap)slapTargets++;
      const low=t-Math.min(.18,prev?(event.t-prev.t)/2:.18);
      const high=t+Math.min(.18,next?(next.t-event.t)/2:.18);
      while(at<hits.length&&hits[at].t<low)at++;
      let best;
      while(at<hits.length&&hits[at].t<high){
        const h=hits[at++];
        if(!best||Math.abs(h.t-t)<Math.abs(best.t-t))best=h;
      }
      const r={...event};
      if(best&&!problem){
        const gap=Math.round((best.t-t)*1000);
        const end=Math.min(best.t+.19,(next?.t??Infinity)+offset-.012,hits[at]?.t??Infinity);
        const first=Math.round((best.t+(best.percussive ? .034 : .014))*sr);
        const audio=data.subarray(first,Math.max(first,Math.round(end*sr)));
        Object.assign(r,{gap,percussive:best.percussive,level:best.level},tone(audio,sr,event.notes,data.subarray(Math.max(0,Math.round((best.t-.14)*sr)),Math.max(0,Math.round((best.t-.01)*sr)))));
        matched++;if(Math.abs(gap)<=60)stable++;
        if(event.slap&&best.percussive)slap++;
        if(r.correct!==undefined){scored++;if(r.correct)correct++;}
      }
      results.push(r);
    }
    return {results,correct,scored,slap,slapTargets,matched,stable,problem,peaks:hits.length};
  }
  return {attacks,assess,pitch,label,freq,tone};
})();
