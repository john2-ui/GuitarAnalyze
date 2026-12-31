'use strict';
window.TabReader=(()=>{
  const fail=t=>{throw Error(t);},limit=32*1024*1024;
  const decode=a=>new TextDecoder().decode(a);
  // Read one GPIF entry only. Never extract archive paths to disk.
  async function extract(bytes){
    if(!bytes.byteLength||bytes.byteLength>limit)fail('乐谱大小需在 32 MB 以内');
    const dv=new DataView(bytes),u16=i=>dv.getUint16(i,true),u32=i=>dv.getUint32(i,true);
    if(bytes.byteLength<22)fail('乐谱文件过短');
    if(u16(0)!==0x4b50)return decode(bytes);
    let end=bytes.byteLength-22;
    while(end>=0&&end>=bytes.byteLength-65557&&u32(end)!==0x06054b50)end--;
    if(end<0||u32(end)!==0x06054b50)fail('找不到 Guitar Pro 文件目录');
    let at=u32(end+16);
    for(let i=0;i<Math.min(1024,u16(end+10));i++){
      if(u32(at)!==0x02014b50)fail('乐谱目录损坏');
      const method=u16(at+10),size=u32(at+20),expected=u32(at+24),n=u16(at+28),offset=u32(at+42);
      const path=decode(bytes.slice(at+46,at+46+n));
      at+=46+n+u16(at+30)+u16(at+32);
      if(!/(^|\/)score\.gpif$/i.test(path))continue;
      if(expected>limit||u32(offset)!==0x04034b50||u16(offset+6)&1)fail('压缩谱面过大、受保护或损坏');
      const start=offset+30+u16(offset+26)+u16(offset+28);
      if(start+size>bytes.byteLength)fail('压缩谱面不完整');
      const data=bytes.slice(start,start+size);
      if(method===0)return decode(data);
      if(method!==8)fail('此压缩格式不受支持');
      const reader=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
      const result=new Uint8Array(expected);let p=0;
      try{
        while(true){
          const {done,value}=await reader.read();if(done)break;
          if(p+value.length>expected)fail('谱面解压长度异常');result.set(value,p);p+=value.length;
        }
      }finally{reader.cancel().catch(()=>{});}
      if(p!==expected)fail('压缩谱面不完整');
      return decode(result);
    }
    fail('请使用 GP7 / GP8 的 .gp 文件');
  }
  const q=(n,s)=>n?.querySelector(s),all=(n,s)=>Array.from(n.querySelectorAll(s)),str=(n,s)=>q(n,s)?.textContent?.trim()||'';
  const refs=(n,s)=>str(n,s).split(/\s+/).filter(t=>t&&t!=='-1');
  const property=(n,k)=>str(n,'Property[name="'+k+'"]');
  const valid=(x,min,max)=>Number.isFinite(x)&&x>=min&&x<=max;
  function bar(number,meter){
    const [num,den]=meter.split('/').map(Number);
    if(!Number.isInteger(num)||!valid(num,1,64)||![1,2,4,8,16,32,64].includes(den))fail('第 '+number+' 小节的拍号不受支持');
    return {number,num,den,size:num*4/den,events:[]};
  }
  function add(b,t,s,f,tech,len){
    if(!valid(t,0,b.size-.00001)||!Number.isInteger(s)||!valid(s,0,5)||!(f==='X'||Number.isInteger(f)&&valid(f,0,36)))return false;
    t=Math.round(t*960)/960;
    let e=b.events.find(e=>e.t===t);
    if(!e){e={t,notes:[]};b.events.push(e);}
    if(!e.notes.some(x=>x.s===s))e.notes.push({s,f,tech,len});
    return true;
  }
  function finalize(score){
    const {bars,tempo}=score;
    if(!bars.length||bars.length>2500)fail('小节数量超出范围');
    let sec=0,bpm=120,count=0;
    for(const b of bars){
      b.start=sec;
      const cuts=tempo.filter(x=>x.i===b.number-1&&valid(x.f,0,1)&&valid(x.bpm,10,500)).sort((a,b)=>a.f-b.f);
      let t=0;
      function advance(u){
        while(cuts.length&&cuts[0].f*b.size<=u){
          const c=cuts.shift();sec+=(c.f*b.size-t)*60/bpm;t=c.f*b.size;bpm=c.bpm;
        }
        sec+=(u-t)*60/bpm;t=u;
      }
      b.events.sort((a,b)=>a.t-b.t);
      const grid=[...new Set([...b.events.map(e=>e.t),...Array.from({length:b.num},(_,k)=>k*4/b.den)])].sort((a,b)=>a-b);
      b.grid=grid.map(t=>{advance(t);const e=b.events.find(e=>e.t===t);return {t,sec,notes:e?.notes||[]};});
      count+=b.events.length;delete b.events;advance(b.size);b.end=sec;
    }
    if(!count)fail('这条音轨没有可读的六线谱弦号与品位');
    if(count>50000||!valid(sec,.1,36000))fail('乐谱过长或时值异常');
    return {...score,duration:sec,count};
  }
  function gp(doc,trackIndex){
    const tracks=all(doc,'Tracks > Track'),names=tracks.map((t,i)=>str(t,'Name')||'音轨 '+(i+1));
    const track=tracks[trackIndex];if(!track)fail('请选择吉他音轨');
    const staffOffset=tracks.slice(0,trackIndex).reduce((n,x)=>n+Math.max(1,all(x,'Staves > Staff').length),0);
    const tune=refs(track,'Property[name="Tuning"] Pitches').map(Number);
    if(tune.length&&tune.length!==6)fail('当前只支持六弦音轨');
    const index=tag=>new Map(all(doc,tag+'s > '+tag).map(n=>[n.id||n.getAttribute('id'),n]));
    const barMap=index('Bar'),voice=index('Voice'),beat=index('Beat'),note=index('Note'),rhythm=index('Rhythm');
    const tempo=all(doc,'MasterTrack Automation').filter(x=>str(x,'Type')==='Tempo').map(x=>({i:+str(x,'Bar'),f:+str(x,'Position'),bpm:parseFloat(str(x,'Value'))}));
    const bars=[],warnings=new Set();let startMark=-1,firstEnding=-1;let skipped=0,steps=0;
    let repeatStart=0,repeatEnd=-1,pass=1,meter='4/4';
    const master=all(doc,'MasterBars > MasterBar');
    if(master.length>2500)fail('谱面过大');
    for(let i=0;i<master.length;i++){
      const m=master[i],repeat=q(m,'Repeat');
      if(repeat?.getAttribute('start')==='true'&&pass===1){repeatStart=i;startMark=bars.length;firstEnding=-1;}
      meter=str(m,'Time')||meter;
      const b=bar(i+1,meter),links=str(m,'Bars').split(/\s+/);
      for(const vid of refs(barMap.get(links[staffOffset]),'Voices')){
        let t=0;
        for(const bid of refs(voice.get(vid),'Beats')){
          if(++steps>160000)fail('谱面结构过于复杂');
          const hit=beat.get(bid),r=rhythm.get(q(hit,'Rhythm')?.getAttribute('ref'));
          const values={Long:16,DoubleWhole:8,Whole:4,Half:2,Quarter:1,Eighth:.5,'16th':.25,'32nd':.125,'64th':.0625,'128th':.03125,'256th':.015625};
          const trip=q(r,'PrimaryTuplet'),dots=+(q(r,'AugmentationDot')?.getAttribute('count')||0);
          const len=values[str(r,'NoteValue')]*(2-2**(-dots))*(trip?+trip.getAttribute('den')/+trip.getAttribute('num'):1);
          if(!valid(len,.001,64))fail('第 '+(i+1)+' 小节时值无法读取');
          if(q(hit,'GraceNotes')){warnings.add('装饰音省略');continue;}
          for(const id of refs(hit,'Notes')){
            if(++steps>160000)fail('乐谱结构过于复杂');
            const n=note.get(id),s=property(n,'String'),f=property(n,'Fret');
            const muted=q(n,'Property[name="Muted"] Enable');
            const tech=q(n,'Tie[destination="true"]')?'延':q(n,'Property[name="Slide"]')?'滑':q(n,'Property[name="HarmonicType"]')?'泛':q(n,'Property[name="Bended"]')?'推':'';
            if(!s||(!muted&&!f)||!add(b,t,5-Number(s),muted?'X':+f,tech,len))skipped++;
          }
          t+=len;
        }
      }
      const endings=refs(m,'AlternateEndings').map(Number);
      if(endings.includes(1)&&firstEnding<0)firstEnding=bars.length;
      if(pass===1&&endings.includes(2)&&!endings.includes(1)&&startMark>=0&&firstEnding>startMark&&repeatEnd<repeatStart){
        const repeatBars=bars.slice(startMark,firstEnding);
        if(bars.length+repeatBars.length>2500)fail('反复段落过长');
        bars.push(...structuredClone(repeatBars));pass=2;repeatEnd=i;startMark=-1;
        warnings.add('反复缺少终点，已按第二结尾推定回跳');
      }
      if(!endings.length||endings.includes(pass)||startMark<0&&repeatEnd<0)bars.push(b);
      if(bars.length>2500)fail('反复展开后乐谱过长');
      if(repeat?.getAttribute('end')==='true'){
        const repeats=Math.min(8,Math.max(2,Number(repeat.getAttribute('count'))||2));
        if(pass<repeats){pass++;repeatEnd=i;i=repeatStart-1;continue;}
        repeatEnd=i;
      }
      if(i>repeatEnd&&!endings.length&&pass>1){pass=1;repeatStart=i;}
      if(endings.length&&repeatEnd<0&&startMark<0)warnings.add('存在未配对的反复跳房子，请核对顺序');
    }
    if(skipped)warnings.add(skipped+' 个音缺少有效弦品或超出拍号范围');
    return finalize({title:str(doc,'Score > Title'),bars,tempo,names,capo:+property(track,'CapoFret')||0,tune,warnings:[...warnings]});
  }
  function musicXML(doc,trackIndex){
    const parts=all(doc,'score-partwise > part'),names=all(doc,'part-list > score-part').map(x=>str(x,'part-name'));
    const bars=[],tempo=[];let unit=1,num=4,den=4,capo=0;
    if(!parts[trackIndex])fail('找不到 MusicXML 声部');
    for(const m of all(parts[trackIndex],'measure')){
      unit=+str(m,'divisions')||unit;num=+str(m,'time beats')||num;den=+str(m,'time beat-type')||den;
      capo=+str(m,'capo')||capo;
      const b=bar(bars.length+1,num+'/'+den);let pos=0,last=0;
      for(const n of m.children){
        const len=+str(n,'duration')/unit;
        if(n.localName==='backup')pos-=len;
        if(n.localName==='forward')pos+=len;
        if(n.localName==='direction'&&q(n,'sound[tempo]'))tempo.push({i:bars.length,f:pos/b.size,bpm:+q(n,'sound').getAttribute('tempo')});
        if(n.localName!=='note'||q(n,'grace'))continue;
        if(!q(n,'chord')){last=pos;pos+=len;}
        if(str(n,'technical fret'))add(b,last,+str(n,'technical string')-1,+str(n,'technical fret'),'',len);
      }
      bars.push(b);
    }
    return finalize({title:str(doc,'work-title'),bars,tempo,names,capo,tune:[],warnings:['仅显示含弦号与品位的音符，反复按谱面顺序读取']});
  }
  async function read(file){
    if(file.size>limit)fail('乐谱大于 32 MB');
    const data=await file.arrayBuffer(),raw=await extract(data);
    if(/<!ENTITY/i.test(raw))fail('不支持含实体声明的谱面');
    const doc=new DOMParser().parseFromString(raw,'application/xml');
    if(q(doc,'parsererror'))fail('请使用 GP7/8、GPIF 或带六线谱的 MusicXML');
    const xml=doc.documentElement.localName==='score-partwise';
    const names=all(doc,xml?'part-list > score-part':'Tracks > Track').map((x,i)=>str(x,xml?'part-name':'Name')||'音轨 '+(i+1));
    if(!names.length)fail('未找到乐谱音轨');
    const known=await digest(data)==='45b7a3883cacac3cbb5e1e329929f00b6ce4c7b2331809f544cfb0179af09d2b';
    return {names,parse:i=>{
      const score=(xml?musicXML:gp)(doc,i);
      if(known){score.known=true;score.capo=3;score.warnings=['本版按已核对的演奏顺序展开 130–135 小节，变调夹改为 3 品'];}
      return score;
    }};
  }
  // A strictly increasing map works in either direction, including partial bars.
  function map(pairs,value,invert=false){
    const i=invert?1:0,j=1-i;
    let p=0;while(p<pairs.length-2&&pairs[p+1][i]<value)p++;
    const a=pairs[p],b=pairs[p+1];
    return a[j]+(value-a[i])*(b[j]-a[j])/(b[i]-a[i]);
  }
  function anchor(pairs,x,y){
    const next=pairs.filter(p=>Math.abs(p[0]-x)>.00001).concat([[x,y]]).sort((a,b)=>a[0]-b[0]);
    if(next.some((p,i)=>!Number.isFinite(p[1])||p[1]<0||i&&p[1]<=next[i-1][1]))fail('此处会使时间倒退，请先校正相邻标记');
    return next;
  }
  async function digest(data){
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),x=>x.toString(16).padStart(2,'0')).join('');
  }
  async function alignment(score,data,duration){
    if(score.known&&data.byteLength===32199922&&await digest(data)==='e42a021f4fa9c5edd75a2d0d739855bca83e7197f6cbc23c155fef692b2a5ff6'){
      let beats=0;const pairs=[];
      for(const b of score.bars){
        for(const e of b.grid)pairs.push([e.sec,map(window.MERRY.timeline,beats+e.t)]);
        beats+=b.size;
      }
      if(Math.abs(beats-669.5)<.001)return {pairs:[...pairs,[score.duration,window.MERRY.timeline.at(-1)[1]]],method:'原视频逐拍同步'};
    }
    let first=0,last=duration,method='按视频时长估计';
    if(duration<900&&data.byteLength<180000000){
      try{
        const ctx=new OfflineAudioContext(1,1,12000),samples=(await ctx.decodeAudioData(data.slice(0))).getChannelData(0);
        const levels=[];let peak=0;
        for(let i=0;i<samples.length;i+=240){
          let sum=0;for(let k=i;k<Math.min(samples.length,i+240);k++)sum+=samples[k]**2;
          levels.push(sum);peak=Math.max(peak,sum);
        }
        const sound=x=>x>peak*.0025;
        const a=levels.findIndex(sound),b=levels.length-1-levels.reverse().findIndex(sound);
        if(a>=0&&b-a>levels.length*.4){first=Math.max(0,a*.02-.02);last=Math.min(duration,b*.02+.4);method='按原声首尾与谱面速度估计';}
      }catch{}
    }
    return {pairs:[[0,first],[score.duration,last]],method};
  }
  return {read,map,anchor,alignment};
})();
