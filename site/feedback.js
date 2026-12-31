'use strict';
window.setupFeedback=lab=>{
  const {api,body,row,text,register,button,open}=lab;
  const {node,fmtQ,song,pitch,time,clip}=api;
  const engine=window.TakeAnalyzer;
  const delta=n=>Math.abs(n)<10?'接近拍点':(n<0?'提前 ':'滞后 ')+Math.abs(n)+' ms';
  const ratio=(n,total)=>total?n+' / '+total:'样本不足';
  function targets({a,b,start,speed,length=Infinity}){
    const result=[];
    for(const e of api.events){
      if(e.q<a-.0001||e.q>=b-.0001)continue;
      const t=(time(e.q)-start)/speed;
      if(t<-.01||t>=length)continue;
      const pick=api.picks(e),slap=pick.includes('x');
      const notes=[...new Set(api.fingers(e).flatMap((f,s)=>Number.isInteger(f)&&f>=0&&pick[s]!=='x'&&pick[s]!=='c'?[pitch(e,s,f)+(song==='merry'?3:0)]:[]))];
      result.push({q:e.q,tick:e.tick,t:Math.max(0,t),notes,slap});
    }
    return result;
  }
  function live(options){
    const {result,origin}=options,events=targets(options),ctx=api.ctx;
    const card=node('div','liveCard',result);
    const title=text(card,'等待琴声…','labTitle'),tip=text(card,'实时提示为估计，受输入设备延迟影响。');
    title.id='livePitch';
    const sr=ctx.sampleRate;
    let idx=0,last=-1,lastHit=-1,stamp='',lastNote=-1,transient=false;
    function feed(data,seconds){
      const now=ctx.currentTime-origin;
      if(!events.length){title.textContent='所选区域没有可对照的音符';return;}
      const edge=engine.attacks(data,sr).hits.find(h=>h.t>.032&&h.t<data.length/sr-.005);
      const onset=edge?now-data.length/sr+edge.t:0;
      if(edge&&onset-lastHit>.075){
        lastHit=onset;
        while(idx+1<events.length&&(events[idx].t+events[idx+1].t)/2<onset)idx++;
        const offset=Math.round((onset-events[idx].t)*1000);
        stamp=Math.abs(offset)<=190?delta(offset):'拍点待核对';
        transient=edge.percussive;lastNote=idx;
      }
      if(seconds-last<.065)return;last=seconds;
      while(idx+1<events.length&&events[idx+1].t<now-.025)idx++;
      const e=events[idx],f=window.stringPitch(data,sr);
      const heard=f?engine.label(engine.pitch(f)):'—';
      const goal=e.notes.map(engine.label).join(' · ')+(e.slap?' 拍弦':'');
      title.textContent=fmtQ(e.q)+'　谱面 '+(goal||'闷音')+'　主音高 '+heard;
      tip.textContent=(idx===lastNote?stamp+(transient?' · 疑似敲击':''):'等待清晰起音')+(e.notes.length>1?'　和弦只提示主音高':'');
    }
    return {feed,dispose(){card.remove();}};
  }
  function review({meta,decoded,seek,result}){
    result.replaceChildren();
    const expected=(meta.targets||targets(meta)).filter(e=>e.t<Math.min(meta.length,decoded.duration-meta.offset));
    const title=text(result,'逐拍复盘','labTitle');title.id='analysisTitle';
    if(!expected.length){text(result,'录制范围内没有可比对的谱面起音');return;}
    const track=decoded.getChannelData(0);
    const report=engine.assess(track,decoded.sampleRate,expected,meta.offset);
    if(report.problem){text(result,report.problem+'，本条不计分。请检查输入电平和环境噪声。');return;}
    const {results,matched,stable,slap,slapTargets,correct,scored}=report;
    const summary=row(result);summary.id='analysisStats';
    for(const [name,value] of [['对齐起音',ratio(matched,results.length)],['偏差 ≤ 60 ms',ratio(stable,matched)],['可判定单音吻合',ratio(correct,scored)],['疑似拍弦',ratio(slap,slapTargets)]]){
      const item=node('div','measureStat',summary);text(item,name);text(item,value,'labTitle');
    }
    const delayed=results.filter(e=>Number.isFinite(e.gap));
    const gaps=delayed.map(e=>e.gap).sort((a,b)=>a-b);
    if(gaps.length>=3){
      const mid=gaps[gaps.length>>1];
      text(result,'起音偏差中位数　'+delta(mid)+(Math.abs(mid)>40?'。若各拍整体偏移，请先检查设备延迟。':'。'));
    }
    text(result,'点击拍位回听。未对齐可能是弱音、连奏或设备延迟。和弦只列可能听见的音，不判断漏音。拍弦按短促的高频冲击估计，无法判定用了哪根手指。');
    const issues=e=>e.gap===undefined||Math.abs(e.gap)>60||e.correct===false||e.slap&&!e.percussive;
    const pending=results.filter(issues);
    const controls=row(result),list=node('div','labList',result);let all=!pending.length,count=12;
    const filter=button(controls,'reviewAll','',()=>{all=!all;count=12;draw();});
    text(controls,'建议回听 '+pending.length+' 处');
    function draw(){
      filter.textContent=all?'只看待核对':'显示全部';list.replaceChildren();
      const entries=all?results:pending;
      for(const e of entries.slice(0,count)){
        const line=row(list),detail=[fmtQ(e.q)];
        if(e.gap===undefined)detail.push('起音未对齐');
        else{
          detail.push(delta(e.gap));
          if(e.slap)detail.push(e.percussive?'疑似拍弦':'拍弦待听');
          if(e.correct!==undefined)detail.push(e.correct?'单音吻合 '+engine.label(e.heard):'谱面 '+engine.label(e.notes[0])+'，听到近似 '+engine.label(e.heard));
          else if(e.notes.length>1)detail.push(e.possible?.length?'和弦可能含 '+e.possible.map(engine.label).join('、'):'和弦音高不确定');
          else if(e.notes.length)detail.push('音高不确定');
        }
        button(line,'listen'+e.tick,detail.join(' · '),()=>seek(Math.max(0,e.t-.12))).className='labLine';
        const note=api.events.find(x=>x.tick===e.tick);
        if(note){
          const mark=button(line,'flag'+e.tick,lab.state.notes[note.tick]?.star?'已标记':'加入错题',()=>{lab.saveSpot(note);mark.textContent='已标记';});
          button(line,'slow'+e.tick,'慢练',()=>lab.begin([note],true));
        }
      }
      if(count<entries.length)button(list,'moreAnalysis','再显示 12 处',()=>{count+=12;draw();});
    }
    draw();
  }
  function page(){
    text(body,'实时演奏分析','labTitle');
    const [a,b]=api.loop||[api.current.start,api.current.end],start=time(a),speed=api.speed;
    const length=(time(b)-start)/speed;
    text(body,api.rangeText(a,b)+' · '+speed+'×　约 '+Math.ceil(length)+' 秒');
    text(body,'先在谱上选择一段，再开始监听。倒数后按当前速度弹奏，显示谱面目标、主音高、起音先后和疑似敲击。监听不会保存声音，离开本页立即停止。');
    const r=row(),status=text(body,''),result=node('div','',body);
    let source,stream,timer,watch,seq=0;
    function stop(){
      seq++;clearTimeout(timer);source?.disconnect();stream?.getTracks().forEach(t=>t.stop());stream=null;
      watch?.dispose();watch=null;startButton.disabled=false;startButton.textContent='开始监听';
    }
    const startButton=button(r,'startLive','开始监听',async()=>{
      if(stream){stop();status.textContent='监听已停止';return;}
      const id=++seq;
      startButton.disabled=true;api.unlock();status.textContent='等待麦克风授权…';
      try{
        const input=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}});
        if(id!==seq){input.getTracks().forEach(t=>t.stop());return;}
        stream=input;startButton.disabled=false;startButton.textContent='停止监听';
        const ctx=api.ctx;source=ctx.createMediaStreamSource(input);
        const meter=ctx.createAnalyser();meter.fftSize=4096;source.connect(meter);
        const data=new Float32Array(meter.fftSize);
        const beat=(time(Math.min(b,a+api.bars[api.barAt(a)].unit))-start)/speed;
        const origin=ctx.currentTime+3*clip(beat,.35,1.5);
        watch=live({result,origin,a,b,start,speed});
        const tick=()=>{
          if(id!==seq)return;
          const t=ctx.currentTime-origin;
          if(t>=length){stop();status.textContent='本轮结束，未保存录音';return;}
          if(t<0)status.textContent='准备　'+Math.ceil(-t/clip(beat,.35,1.5));
          else{
            meter.getFloatTimeDomainData(data);watch.feed(data,t);
            status.textContent='监听中　'+api.clock(t,true)+' / '+api.clock(length,true);
          }
          timer=setTimeout(tick,24);
        };tick();
      }catch{if(id===seq){stop();status.textContent='请检查麦克风权限和输入设备';}}
    },true);
    button(r,'feedbackTakes','录音并逐拍复盘',()=>open('takes'));
    text(body,'复盘会使用已保存的录音，将起音与谱面匹配。默认容差为 60 毫秒。背景噪声、同音异弦、泛音和多声部会降低可辨性，结果仅供回听参考。');
    return stop;
  }
  lab.feedback={targets,review,live};register('feedback','演奏分析',page);
};
