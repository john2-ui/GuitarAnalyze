'use strict';
// Normalized difference with a parabolic lag refinement, for single guitar notes.
window.stringPitch=(a,sr)=>{
  const n=Math.min(a.length>>1,Math.floor(sr/51));
  let power=0;
  for(let i=0;i<n;i++)power+=a[i]*a[i];
  if(power/n<.000012)return 0;
  let sum=0,best=1,k=0,prev=1,prev2=1;
  for(let lag=1;lag<=n;lag++){
    let d=0;
    for(let j=0;j<n;j++){const v=a[j]-a[lag+j];d+=v*v;}
    sum+=d;
    const val=sum>0?lag*d/sum:1;
    if(lag>sr/1350 && prev<.18 && prev<=val && prev<prev2){
      k=lag-1+.5*(prev2-val)/(prev2+val-2*prev);
      best=prev;break;
    }
    prev2=prev;prev=val;
  }
  return best<.18?sr/k:0;
};
window.gapSilent=(measure,first,last,lap)=>(measure-first+lap*(last-first+1))%4>=2;
window.setupTraining=lab=>{
  const {api,body,register,check,row,select,text,button,close,strip,state,persist}=lab;
  const {$,song,v,node,toast,clip,cfg}=api;
  const pref=state.training||={awake:true,mirror:false,fade:false,gap:false,alternate:true,keys:{},capo:song==='merry'?3:0,tuning:'标准'};
  let plan=null, lap=0, awake=false;
  function stay(){
    const active=pref.awake&&!v.paused&&!v.ended;
    if(active===awake)return;
    awake=active;window.webkit?.messageHandlers.screenAwake?.postMessage(active);
  }
  ['playing','pause','ended'].forEach(k=>v.addEventListener(k,stay));
  const hint=$('cameraHint');
  const mirrorHint=()=>{
    if(cfg.camera!=='both'||!hint.textContent.includes('｜'))return;
    const value=pref.mirror?'左手 · 按弦　｜　右手 · 拨弦':'右手 · 拨弦　｜　左手 · 按弦';
    if(hint.textContent!==value)hint.textContent=value;
  };
  new MutationObserver(mirrorHint).observe(hint,{childList:true});
  const classOn=(name,b)=>document.body.classList.toggle(name,!!b);
  const turn=()=>pref.alternate?Math.floor((lap+1)/2):lap+1;
  const quiet=()=>!!plan&&(!pref.alternate||lap%2===1);
  const fade=()=>quiet()&&pref.fade?Math.min(3,turn()-1):0;
  function update(){
    classOn('noFingers',fade()>=1);classOn('noTab',fade()>=2);classOn('myTurn',quiet());
    api.silence();api.mix();strip();
  }
  function stop(){
    if(!plan)return;
    plan=null;lap=0;api.pause();update();
  }
  function skip(q){
    if(!plan)return false;
    if(fade()===3)return true;
    const a=api.barAt(plan[0]),b=api.barAt(plan[1]-.00001);
    return pref.gap&&window.gapSilent(api.barAt(q),a,b,lap);
  }
  function practice(){
    text(body,'示范与跟弹','labTitle');
    text(body,'先在谱上选好范围，未选时使用当前小节。轮到你弹时关闭视频声音和合成吉他，自动启用节拍。请在混音中保留节拍器音量。');
    for(const [id,label] of [['alternate','示范一遍、自己弹一遍（关闭后只自己弹）'],['fade','每轮少一点提示，依次隐藏指法、谱面、节拍声'],['gap','隐拍练习，响两小节、静两小节，跨循环累计']]){
      check(body,id,label,pref[id],x=>{stop();pref[id]=x;persist();});
    }
    const r=row();
    button(r,'practiceStart','开始训练',()=>{
      stop();lab.cancel();api.endLesson();close();
      const b=api.current,l=api.loop||[b.start,b.end];
      api.setLoop(...l);plan=l.slice();lap=0;
      api.seek(l[0]);api.unlock();update();api.play();
    },true);
    if(plan)button(r,'practiceEnd','结束训练',()=>{stop();close();});
    text(body,'当前范围　'+(api.loop?api.rangeText(...api.loop):'第 '+api.current.n+' 小节'));
  }
  function info(bar){
    if(!plan)return;
    const desc=quiet()?['跟弹','隐藏指法','背谱','独立演奏'][fade()]:'示范';
    text(bar,'第 '+(lap+1)+' 轮 · '+desc+(pref.gap?' · 隐拍':''));
    button(bar,'leavePractice','结束训练',stop);
  }
  const tunings={'标准':[40,45,50,55,59,64],'Drop D':[38,45,50,55,59,64],'DADGAD':[38,45,50,55,57,62],'Open D':[38,45,50,54,57,62],'Open G':[38,43,50,55,59,62],'降半音':[39,44,49,54,58,63]};
  const name=m=>'C C♯ D D♯ E F F♯ G G♯ A A♯ B'.split(' ')[m%12]+(Math.floor(m/12)-1);
  const hz=m=>440*2**((m-69)/12);
  function tuner(){
    text(body,'吉他调音器 · A4 = 440 Hz','labTitle');
    const r=row(),strings=row();let fixed=-1;
    select(r,'tuning','调弦',Object.keys(tunings).map(x=>[x,x]),pref.tuning,x=>{pref.tuning=x;persist();render();});
    select(r,'tuneCapo','变调夹',Array.from({length:13},(_,i)=>[i,i?i+' 品':'不夹']),pref.capo,x=>{pref.capo=+x;persist();render();});
    const target=i=>tunings[pref.tuning][i]+pref.capo;
    const read=text(body,'单独拨一根弦，等音高稳定后再调。','tuneRead');read.id='tuneRead';
    const ruler=node('div','centRuler',body),dot=node('b','',ruler);
    text(body,'偏低　−50 音分　　　　　　　　　准　　　　　　　　　+50 音分　偏高');
    function render(){
      strings.replaceChildren();
      for(let i=-1;i<6;i++)button(strings,'target'+(6-i),i<0?'自动':(6-i)+'弦 '+name(target(i)),()=>{fixed=i;render();},i===fixed);
      read.textContent=fixed<0?'自动识别琴弦':name(target(fixed))+' · '+hz(target(fixed)).toFixed(1)+' Hz';
      dot.hidden=true;
    }
    render();
    let mic=null,source=null,timer,closed=false;
    function release(){clearInterval(timer);source?.disconnect();mic?.getTracks().forEach(t=>t.stop());mic=null;}
    const toggle=button(body,'micTune','开始调音',async()=>{
      if(mic){release();read.textContent='已停止';dot.hidden=true;toggle.textContent='开始调音';return;}
      toggle.disabled=true;api.unlock();
      try{
        mic=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,autoGainControl:false,noiseSuppression:false}});
        if(closed){release();return;}
        source=api.ctx.createMediaStreamSource(mic);
        const meter=api.ctx.createAnalyser();meter.fftSize=4096;source.connect(meter);
        const a=new Float32Array(meter.fftSize);
        toggle.textContent='停止调音';
        timer=setInterval(()=>{
          meter.getFloatTimeDomainData(a);const f=window.stringPitch(a,api.ctx.sampleRate);
          if(!f){read.textContent='等待清晰的单音…';dot.hidden=true;return;}
          let i=fixed;
          const cents=i=>1200*Math.log2(f/hz(target(i)));
          if(i<0)i=[0,1,2,3,4,5].sort((a,b)=>Math.abs(cents(a))-Math.abs(cents(b)))[0];
          const c=Math.round(cents(i));
          dot.hidden=false;dot.style.left=clip(50+c,0,100)+'%';dot.classList.toggle('inTune',Math.abs(c)<=4);
          read.textContent=(6-i)+'弦 '+name(target(i))+'　'+f.toFixed(1)+' Hz　'+(c>0?'+':'')+c+' 音分　'+(Math.abs(c)<=4?'准':c<0?'偏低':'偏高');
        },95);
      }catch{release();read.textContent='麦克风不可用，请检查系统权限与输入设备。';}
      finally{toggle.disabled=false;}
    },true);
    text(body,'只在点开始后使用麦克风，退出本页立即停止。调弦仅改变参考音，不修改原谱。');
    return ()=>{closed=true;release();};
  }
  const panes=new Map();
  function popup(k){
    if(panes.has(k)){panes.get(k)();return;}
    const panel=node('div','cameraPanel',document.body),head=row(panel),name=k?'左手':'右手';
    panel.style.left=(k?innerWidth-310:22)+'px';panel.style.top='100px';
    const title=text(head,name);let zoom=1,raf=0,prev=-1;
    const canvas=node('canvas','',panel);canvas.width=720;canvas.height=405;
    const ctx=canvas.getContext('2d');
    function frame(){
      if(!panes.has(k))return;
      if(!v.seeking&&v.readyState>=2&&prev!==v.currentTime){
        prev=v.currentTime;
        const pt=window.HandViews[song][Math.round(prev/.4)]?.[k];
        const [x,y,size]=pt||[500,500,1000],w=v.videoWidth,h=v.videoHeight,f=pt?clip(size/1000/zoom,.12,1):1;
        ctx.drawImage(v,clip(w*(x/1000-f/2),0,w*(1-f)),clip(h*(y/1000-f/2),0,h*(1-f)),w*f,h*f,0,0,720,405);
        title.textContent=name+(pt?' '+zoom.toFixed(1)+'×':' · 全景');
      }
      raf=v.paused?0:requestAnimationFrame(frame);
    }
    const refresh=()=>{if(!raf)frame();};
    const constrain=()=>{panel.style.left=clip(panel.offsetLeft,0,innerWidth-panel.offsetWidth)+'px';panel.style.top=clip(panel.offsetTop,0,innerHeight-panel.offsetHeight)+'px';};
    const observer=new ResizeObserver(constrain);observer.observe(panel);
    const destroy=()=>{
      panes.delete(k);panel.remove();cancelAnimationFrame(raf);observer.disconnect();
      window.removeEventListener('resize',constrain);for(const e of ['playing','seeked','loadeddata'])v.removeEventListener(e,refresh);
    };
    panes.set(k,destroy);
    for(const [lab,d] of [['−',-.25],['+',.25]])button(head,'',lab,()=>{zoom=clip(zoom+d,.5,3);prev=-1;refresh();});
    button(head,'closePane'+k,'关闭',destroy);
    head.onpointerdown=e=>{
      if(e.target.closest('button'))return;
      const dx=e.clientX-panel.offsetLeft,dy=e.clientY-panel.offsetTop;
      head.setPointerCapture(e.pointerId);
      head.onpointermove=m=>{panel.style.left=m.clientX-dx+'px';panel.style.top=m.clientY-dy+'px';constrain();};
      head.onlostpointercapture=()=>{head.onpointermove=null;};
    };
    window.addEventListener('resize',constrain);for(const e of ['playing','seeked','loadeddata'])v.addEventListener(e,refresh);
    refresh();
  }
  const actions={play:'播放 / 暂停',loop:'循环',previous:'上一小节',next:'下一小节',back:'上一片段',ahead:'下一片段',metro:'节拍器'};
  function pedal(e){
    if(!e.code||e.altKey||e.metaKey||e.ctrlKey||e.shiftKey||e.target.closest?.('input,textarea,select,[contenteditable]'))return false;
    const cmd=Object.keys(actions).find(k=>pref.keys[k]===e.code);
    if(!cmd)return false;
    e.preventDefault();if(e.repeat)return true;
    if(cmd==='back'||cmd==='ahead'){
      if(lab.queued&&cmd==='ahead'){$('queueNext').click();return true;}
      const a=cfg.pins;
      if(!a.length){toast('请先保存练习片段');return true;}
      lab.cancel();stop();api.endLesson();
      const i=a.findIndex(x=>x.a===api.loop?.[0]&&x.b===api.loop?.[1]);
      const p=a[(i<0?(cmd==='ahead'?0:a.length-1):(i+a.length+(cmd==='ahead'?1:-1))%a.length)];
      api.rate(p.speed);api.setLoop(p.a,p.b);api.seek(p.a);toast(p.name);
    }else $(cmd).click();
    return true;
  }
  function settings(){
    text(body,'观察手部','labTitle');
    const r=row();
    for(const k of [1,0])button(r,'pane'+k,(panes.has(k)?'关闭':'打开')+(k?'左':'右')+'手浮窗',()=>{popup(k);lab.open('devices');});
    button(r,'seePanes','回到演奏',close,true);
    text(body,'拖动标题移动，拖右下角调整大小。定位不清时显示全景。');
    check(body,'mirrorVideo','水平镜像视频及特写',pref.mirror,x=>{pref.mirror=x;persist();classOn('mirrored',x);mirrorHint();});
    check(body,'keepAwake','播放时保持屏幕常亮',pref.awake,x=>{pref.awake=x;persist();stay();});
    text(body,'键盘式脚踏板','labTitle');text(body,'点要设置的动作，再踩踏板或按键。映射在练习时优先于原快捷键。按 Esc 取消。');
    let pending=null;
    for(const [key,title] of Object.entries(actions)){
      const r=row();text(r,title).style.minWidth='100px';
      button(r,'map'+key,pref.keys[key]||'设置按键',e=>{if(pending)pending.textContent=pref.keys[pending.dataset.cmd]||'设置按键';pending=e.currentTarget;pending.dataset.cmd=key;pending.textContent='请按键…';});
      button(r,'clear'+key,'清除',()=>{delete pref.keys[key];persist();lab.open('devices');});
    }
    const bind=e=>{
      if(!pending)return;
      e.preventDefault();e.stopImmediatePropagation();
      if(e.key!=='Escape'){
        if(!e.code||e.altKey||e.metaKey||e.ctrlKey||e.shiftKey||/^(Tab|Meta|Control|Alt|Shift|CapsLock|Unidentified)/.test(e.code))return;
        for(const key in pref.keys)if(pref.keys[key]===e.code)delete pref.keys[key];
        pref.keys[pending.dataset.cmd]=e.code;persist();
      }
      lab.open('devices');
    };
    document.addEventListener('keydown',bind,true);
    return ()=>document.removeEventListener('keydown',bind,true);
  }
  classOn('mirrored',pref.mirror);
  lab.training={get active(){return !!plan;},get quiet(){return quiet();},strip:info,skip,stop,pedal,
    next(){if(plan){lap++;update();}},
    checkRange(){if(plan&&(!api.loop||plan.some((q,i)=>q!==api.loop[i])))stop();}
  };
  register('train','示范与跟弹',practice);register('tuner','调音器',tuner);register('devices','画面与脚踏板',settings);
};
