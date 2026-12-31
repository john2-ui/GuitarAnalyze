'use strict';
// Separate indexed metadata from media so browsing never loads the entire library.
window.practiceStore=(()=>{
  let ready;
  function db(){
    if(!ready)ready=new Promise((resolve,reject)=>{
      const open=indexedDB.open('xianpai.practice',1);
      open.onupgradeneeded=()=>{for(const key of ['catalog','media'])open.result.createObjectStore(key);};
      open.onsuccess=()=>resolve(open.result);open.onerror=()=>reject(open.error);
    });
    return ready;
  }
  async function query(write,action){
    const d=await db();
    return new Promise((resolve,reject)=>{
      const tx=d.transaction(['catalog','media'],write?'readwrite':'readonly');
      tx.onabort=()=>reject(tx.error);tx.onerror=()=>reject(tx.error);
      try{
        const request=action(tx.objectStore('catalog'),tx.objectStore('media'));
        tx.oncomplete=()=>resolve(request.result);
      }catch(e){tx.abort();reject(e);}
    });
  }
  return {
    list:async kind=>(await query(false,c=>c.getAll())).filter(t=>t.kind===kind).sort((a,b)=>b.date-a.date),
    put:(m,bytes)=>query(true,(c,b)=>{if(bytes)b.put(bytes,m.id);return c.put(m,m.id);}),
    read:id=>query(false,(c,b)=>b.get(id)),remove:id=>query(true,(c,b)=>{b.delete(id);return c.delete(id);})
  };
})();
window.setupTakes=lab=>{
  const {api,register,button,body,row,check,text,select,state,persist,open,begin}=lab;
  const {node,$,song,time,quarter,v,stats,clip,clock,toast}=api,db=window.practiceStore;
  const takes=async()=>(await db.list('take')).filter(x=>x.song===song);
  const stamp=t=>new Date(t.date).toLocaleString('zh-CN',{hour12:false});
  const range=()=>api.loop||[api.current.start,api.current.end];
  function peak(buffer){
    const ch=buffer.getChannelData(0),n=Math.round(buffer.sampleRate/100),a=[];
    for(let i=0;i<ch.length;i+=n){
      let p=0;for(let j=i;j<Math.min(i+n,ch.length);j++)p+=ch[j]*ch[j];
      a.push(Math.sqrt(p/n));
    }
    return a;
  }
  function plot(canvas,values,duration,rate=1){
    canvas.width=1080;canvas.height=102;const g=canvas.getContext('2d');
    g.fillStyle='#1d2b40';g.fillRect(0,0,1080,102);
    g.fillStyle='#435778';g.fillRect(0,51,1080,1);
    const step=duration*100*rate/540;
    for(let x=0;x<540;x++){
      const loud=Math.max(0,...values.slice(Math.floor(x*step),Math.ceil((x+1)*step)));
      const h=Math.min(49,Math.sqrt(loud)*72);
      g.fillStyle=canvas.dataset.label==='原声'?'#8eb9ff':'#63e3c2';
      g.fillRect(x*2,51-h,1.6,2*h);
    }
  }
  function studio(){
    let [a,b]=range(),speed=api.speed,start=time(a),length=(time(b)-start)/speed;
    let stream,rec,timer,cleaned=false,url='',watch=null,current=null,recording=false,raf,analyser,src;
    const header=row(),area=node('div','takeStudio',body);
    const status=text(area,'','labTitle');status.id='takeStatus';
    const videos=node('div','takeVideos',area),ref=node('video','',videos),mine=node('video','',videos);
    for(const el of [ref,mine]){el.playsInline=true;el.muted=true;el.disablePictureInPicture=true;}
    ref.volume=mine.volume=api.cfg.master/100;ref.src=v.src;ref.currentTime=start;ref.playbackRate=speed;
    const control=row(area),meters=node('div','dualWave',area),waves=['原声','自己'].map(t=>{
      const box=node('div','',meters);text(box,t);const c=node('canvas','',box);c.dataset.label=t;return c;
    });
    const scrub=node('input','',area);scrub.type='range';scrub.min=0;scrub.max=1000;scrub.value=0;scrub.id='takeTime';scrub.setAttribute('aria-label','录音位置');
    const extra=node('div','',area),result=node('div','',area),list=node('div','',body);
    let version=0,prepared=false,raw=[],self=[],audible='mine',at=0,loading=false;
    function statusAt(t){
      at=t;scrub.value=Math.round(1000*t/length);
      meters.style.setProperty('--fraction',scrub.value/1000);
      status.textContent=(recording?'● 正在录制　':current?stamp(current)+'　':'')+api.fmtQ(quarter(start+t*speed))+' · '+clock(t,true);
    }
    function release(){
      clearTimeout(timer);clearTimeout(raf);
      if(rec&&rec.state!=='inactive')rec.stop();
      src?.disconnect();src=null;analyser=null;stream?.getTracks().forEach(t=>t.stop());stream=null;
      mine.srcObject=null;ref.pause();mine.pause();watch?.dispose?.();watch=null;
    }
    function reset(){
      version++;release();if(url)URL.revokeObjectURL(url);url='';
      mine.removeAttribute('src');mine.load();mine.muted=ref.muted=true;
      current=null;prepared=false;recording=false;
      control.replaceChildren();extra.replaceChildren();result.replaceChildren();
      scrub.disabled=true;status.textContent='准备中…';
    }
    async function original(){
      const id=version;raw=[];
      try{const bins=await window.webkit.messageHandlers.referenceWave.postMessage({song,start,duration:length*speed});
        if(id!==version||cleaned)return;raw=bins;
      }catch{}
      if(id!==version||cleaned)return;
      plot(waves[0],raw,length,speed);
      if(!raw.length)text(extra,'当前无法读取原声波形，仍可以听音对照。');
    }
    function configure(){
      header.replaceChildren();list.hidden=false;loading=false;
      const cam=check(header,'takeVideo','同时录像',false,()=>{});
      const go=button(header,'recordTake','开始录制',()=>capture(cam.checked),true);
      if(length>480){go.disabled=true;text(header,'单次最多 8 分钟，请缩短选段。');}
      if(current)button(header,'newTake','回到所选片段',()=>open('takes'));
      else text(header,api.rangeText(a,b)+' · '+speed+'× · '+length.toFixed(1)+' 秒');
    }
    function fail(t){reset();status.textContent=t;configure();}
    async function capture(camera){
      if(loading)return;
      api.unlock();reset();loading=true;header.replaceChildren();list.hidden=true;
      const id=version,pieces=[];let started=0,origin=0,failed=false,stopped;
      button(header,'abortTake','取消并丢弃',()=>open('takes'));
      status.textContent='等待设备授权…';
      try{
        const input=await navigator.mediaDevices.getUserMedia({audio:{autoGainControl:false,echoCancellation:false,noiseSuppression:false},video:camera?{width:{ideal:640},height:{ideal:360},frameRate:{ideal:24}}:false});
        if(cleaned||id!==version){input.getTracks().forEach(t=>t.stop());return;}
        stream=input;rec=new MediaRecorder(stream);
        src=api.ctx.createMediaStreamSource(stream);analyser=api.ctx.createAnalyser();analyser.fftSize=4096;src.connect(analyser);
        if(camera){mine.srcObject=stream;await mine.play();}
        if(cleaned||id!==version)return;
        ref.muted=true;ref.currentTime=start;ref.playbackRate=speed;
        original();plot(waves[1],[],length);statusAt(0);
        const meter=node('meter','',control);meter.min=0;meter.max=1;
        const samples=new Float32Array(4096);
        rec.ondataavailable=e=>{if(e.data.size)pieces.push(e.data);};
        rec.onerror=()=>{failed=true;if(!cleaned&&id===version)fail('录制失败，请检查输入设备。');};
        rec.onstop=async()=>{
          if(cleaned||failed||id!==version)return;
          const run=Math.min(length,Math.max(0,((stopped||performance.now())-started)/1000));
          recording=false;release();meter.remove();header.replaceChildren();status.textContent='正在本机保存…';
          if(!pieces.length||run<.12){fail('未收到足够的录音，请重试。');return;}
          const blob=new Blob(pieces,{type:pieces[0].type||rec.mimeType});
          const meta={id:crypto.randomUUID(),kind:'take',date:Date.now(),song,a,b,speed,start,length:run,camera,type:blob.type,offset:0};
          try{
            meta.targets=lab.feedback.targets(meta);
            const bytes=await blob.arrayBuffer();await db.put(meta,bytes);
            if(!cleaned){await load(meta);refresh();}
          }catch{if(!cleaned)fail('未能保存，请检查本机可用空间。');}
        };
        let count=3;
        const countdown=()=>{
          if(cleaned||id!==version)return;
          if(count){status.textContent='准备　'+count--;timer=setTimeout(countdown,650);return;}
          try{rec.start();}catch{fail('设备无法开始录制');return;}
          recording=true;started=performance.now();origin=api.ctx.currentTime;
          watch=lab.feedback?.live({a,b,start,speed,analyser,origin,result});
          const end=()=>{if(rec.state==='recording'){stopped=performance.now();rec.stop();}};
          timer=setTimeout(end,1000*length);
          button(header,'finishTake','停止并保存',end,true);
          ref.play().catch(()=>{});
          const frame=()=>{
            if(cleaned||id!==version||!recording)return;
            analyser.getFloatTimeDomainData(samples);
            const t=Math.min(length,(performance.now()-started)/1000);
            statusAt(t);meter.value=Math.min(1,Math.sqrt(samples.reduce((s,x)=>s+x*x,0)/4096)*5);
            watch?.feed(samples,t);raf=setTimeout(frame,32);
          };
          frame();
        };
        countdown();
      }catch{if(!cleaned&&id===version)fail('无法使用录制设备。请在系统设置中检查麦克风或摄像头权限。');}
    }
    function pause(){mine.pause();ref.pause();clearTimeout(raf);if($('playTake'))$('playTake').textContent='播放对照';}
    function seek(t){
      if(!prepared)return;
      pause();t=clip(t,0,length);mine.currentTime=Math.max(0,t+current.offset);ref.currentTime=start+t*speed;statusAt(t);
    }
    async function play(){
      if(!prepared)return;
      if(!mine.paused){pause();return;}
      if(at>=length-.04||mine.ended)seek(0);
      const id=version;
      try{
        ref.playbackRate=speed;
        await Promise.all([mine.play(),ref.play()]);
        if(id!==version||cleaned)return;
        $('playTake').textContent='暂停';
        const frame=()=>{
          if(cleaned||id!==version)return;
          const t=Math.max(0,mine.currentTime-current.offset);
          if(t>=length||mine.ended||mine.paused){pause();statusAt(Math.min(t,length));return;}
          if(!ref.seeking&&Math.abs(ref.currentTime-start-t*speed)>.09)ref.currentTime=start+t*speed;
          statusAt(t);raf=setTimeout(frame,32);
        };frame();
      }catch{if(!cleaned&&id===version){pause();status.textContent='无法回放此格式';}}
    }
    function sound(which){
      audible=which;mine.muted=audible!=='mine';ref.muted=audible!=='ref';
      $('hearMine').classList.toggle('hot',!mine.muted);$('hearRef').classList.toggle('hot',!ref.muted);
    }
    async function load(m){
      reset();const id=version;loading=true;header.replaceChildren();
      try{
        const bytes=await db.read(m.id);if(cleaned||id!==version)return;
        if(!bytes)throw Error();
        current=m;({a,b,speed,start,length}=m);
        mine.src=url=URL.createObjectURL(new Blob([bytes],{type:m.type}));
        ref.playbackRate=speed;ref.currentTime=start;mine.currentTime=m.offset;
        original();plot(waves[1],[],length);statusAt(0);
        button(control,'playTake','播放对照',play);
        button(control,'hearRef','听原声',()=>sound('ref'));button(control,'hearMine','听自己',()=>sound('mine'));sound(audible);
        button(control,'markTake','标记难点',()=>{const e=api.here(quarter(start+at*speed));lab.saveSpot(e);status.textContent='已加入错题本 · '+api.fmtQ(e.q);});
        prepared=true;scrub.disabled=false;configure();
        scrub.oninput=()=>seek(length*scrub.value/1000);
        for(const wave of waves)wave.onclick=e=>seek(length*e.offsetX/wave.clientWidth);
        text(extra,'上下波形按同一音量刻度绘制，竖线为当前拍位。设备增益会影响响度。可修正开头录入延迟。');
        const r=row(extra);select(r,'takeShift','录音提前',Array.from({length:21},(_,i)=>[i*.025,(i*25)+' ms']),m.offset,async x=>{
          m.offset=+x;seek(at);paint();try{await db.put(m);}catch{status.textContent='延迟仅本次应用';}
        });
        const del=button(r,'removeTake','删除本条',()=>{if(del.dataset.ok){pause();db.remove(m.id).then(()=>open('takes')).catch(()=>{status.textContent='删除失败';});}else{del.dataset.ok='1';del.textContent='确认永久删除';}});
        let decoded;
        function paint(){
          plot(waves[1],self.slice(Math.round(m.offset*100)),length);
          if(decoded)lab.feedback.review({meta:m,decoded,raw,seek:t=>{seek(t);play();},result});
        }
        self=[];
        try{
          api.unlock();decoded=await api.ctx.decodeAudioData(bytes);
          if(id!==version||cleaned)return;
          self=peak(decoded);paint();
        }catch{if(id===version&&!cleaned)text(extra,'未能解码录音波形，可尝试直接回放。');}
      }catch{if(!cleaned&&id===version)fail('未能读取这条录音');}
    }
    async function refresh(){
      try{
        const data=await takes();if(cleaned)return;
        list.replaceChildren();text(list,'本曲录音 · '+data.length,'labTitle');
        for(const m of data){
          const title=stamp(m)+'　'+api.rangeText(m.a,m.b)+'　'+m.speed+'×'+(m.camera?'　录像':'');
          button(list,'take-'+m.id,title,()=>load(m)).className='labLine';
        }
      }catch{text(list,'本机录音库不可用，请检查存储权限。');}
    }
    configure();statusAt(0);original();plot(waves[1],[],length);scrub.disabled=true;
    text(extra,'录制前有三次预备提示，之后跟随静音画面弹奏。麦克风和可选摄像头仅在主动录制时使用。离开本页将丢弃未保存的录制。');
    refresh();
    return ()=>{cleaned=true;reset();ref.removeAttribute('src');ref.load();};
  }
  function plan(){
    const events=api.events,day=new Date().toLocaleDateString('sv-SE');
    if(state.plan?.day!==day)state.plan={day,done:[],minutes:state.plan?.minutes||20};
    const pref=state.plan;
    text(body,'今日安排 · '+day,'labTitle');
    select(row(),'planMinutes','目标时长',[10,20,30,45,60].map(n=>[n,n+' 分钟']),pref.minutes,x=>{pref.minutes=+x;persist();open('plan');});
    const due=events.filter(e=>state.notes[e.tick]?.star&&!state.notes[e.tick]?.done);
    const tech=events.filter(e=>e.tech||api.picks(e).includes('x'));
    const difficult=Object.entries(stats.measures).sort((a,b)=>b[1]-a[1])[0]?.[0]||1;
    const grid=[
      ['热身 · 前四小节',[events[0]],{range:[0,api.bars[3].end],speed:.6}],
      ['技巧 · 精选片段',(tech.length?tech:events).filter((_,i)=>i%Math.max(1,Math.floor((tech.length||events.length)/6))===0).slice(0,6),{}],
      [due.length?'难点 · 错题复习':'复习 · 练得最多的小节',due.length?due:events.filter(e=>e.b.n===+difficult),{}],
      ['整曲连弹',[events[0]],{range:[0,api.total],speed:api.speed}]
    ];
    let used=0;
    grid.forEach(([title,items,opt],i)=>{
      const mins=i===3?pref.minutes-used:Math.round(pref.minutes*[.15,.25,.3][i]);used+=mins;
      const r=row();check(r,'done'+i,'完成',pref.done[i],x=>{pref.done[i]=x;persist();});
      button(r,'runPlan'+i,title+'　'+mins+' 分钟',()=>begin(items,i===0,opt));
    });
    text(body,'建议时长由你掌握。热身循环，技巧与错题按顺序演示，整曲按当前速度播放一次。完成后勾选记录。');persist();
  }
  function report(){
    text(body,'本曲练习报告','labTitle');
    const notes=Object.values(state.notes).filter(n=>n.star);
    const done=state.plan?.day===new Date().toLocaleDateString('sv-SE')?state.plan.done.filter(Boolean).length:0;
    text(body,'今日播放 '+clock(stats.today)+'　累计 '+clock(stats.seconds)+'　循环 '+stats.laps+' 次');
    text(body,'今日计划 '+done+'/4　　已掌握 '+notes.filter(n=>n.done).length+' 处　　待练 '+notes.filter(n=>!n.done).length+' 处');
    const total=text(body,'正在读取录音…');
    takes().then(a=>total.textContent='已保存 '+a.length+' 条录音，共 '+clock(a.reduce((s,t)=>s+t.length,0))).catch(()=>total.textContent='录音库不可用');
    text(body,'停留最久的五个小节','labTitle');
    for(const [n,sec] of Object.entries(stats.measures).sort((a,b)=>b[1]-a[1]).slice(0,5)){
      const b=api.bars[n-1];
      button(body,'report'+n,'第 '+n+' 小节　'+clock(sec),()=>begin([api.here(b.start)],true,{range:[b.start,b.end]})).className='labLine';
    }
    text(body,'播放时长按实际播放时间累计，含观看示范，不等于实际弹奏时长。');
  }
  register('takes','录音对比',studio);register('plan','每日计划',plan);register('report','练习报告',report);
};
