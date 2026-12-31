// WKContentWorld.defaultClient in a separate, read-only picture web view.
// Use the normal Bilibili player and its presented quality menu. No media URLs,
// cookies, storage or account identifiers cross into the score document.
(() => {
  'use strict';
  let video,canvas,ctx,setting,qualityTried=false,start=0,last=0,since=0,blocked=false,detail='';
  let pending,adjusted=-Infinity,baseRate,qualityInfo,lead=.43,calibrating=false,driftAt=0;
  const mute=e=>{
    if(e.target instanceof HTMLMediaElement && !e.target.muted)e.target.muted=true;
  };
  for(const name of ['play','playing','volumechange','loadedmetadata'])document.addEventListener(name,mute,true);
  function quality(maximum) {
    if(qualityTried)return qualityInfo;
    const rows=[...document.querySelectorAll('.bpx-player-ctrl-quality-menu-item')];
    if(!rows.length)return;
    const label=r=>r.textContent.trim();
    const value=r=>Number(label(r).match(/^(\d{3,4})[pP]/)?.[1]||0);
    const offered=rows.filter(r=>value(r)>0 && value(r)<=maximum);
    const needsLogin=offered.some(r=>/登录/.test(label(r)));
    if(!qualityTried && maximum && performance.now()-start>850) {
      // Only plain, selectable resolution entries. Do not open membership,
      // upgrade or sign-in prompts on the user's behalf.
      const allowed=offered.filter(r=>!r.matches('[aria-disabled=true],.disabled') &&
        !/登录|会员|付费|试看|限免|购买|试用|开通/.test(label(r)) &&
        !r.querySelector('[class*=needlogin],[class*=needvip]'));
      const item=allowed.sort((a,b)=>value(b)-value(a))[0];
      if(item && value(item)>0){
        qualityTried=true;
        if(!item.classList.contains('bpx-state-active') && value(item)!==video.videoHeight)item.click();
      }
    }
    return qualityInfo={login:needsLogin,offered:Math.max(0,...rows.map(value))};
  }
  function paint(){
    if(!setting || !video || !ctx || !video.isConnected || video.readyState<2 || video.seeking)return false;
    const w=video.videoWidth,h=video.videoHeight;
    if(!w||!h||!innerWidth||!innerHeight)return false;
    const W=Math.min(3840,Math.round(innerWidth*devicePixelRatio));
    const H=Math.min(2160,Math.round(innerHeight*devicePixelRatio));
    if(canvas.width!==W || canvas.height!==H){canvas.width=W;canvas.height=H;}
    const {crops,zoom,x,y,mirror}=setting;
    ctx.setTransform(1,0,0,1,0,0);
    ctx.fillStyle='#0c1422';ctx.fillRect(0,0,W,H);
    if(mirror){ctx.translate(W,0);ctx.scale(-1,1);}
    if(crops?.length){
      const c=W/crops.length;
      for(const [i,box] of crops.entries()){
        const [sx,sy,sw,sh]=box;
        ctx.drawImage(video,sx*w,sy*h,sw*w,sh*h,i*c,0,c,H);
      }
      if(crops.length===2){ctx.fillStyle='#ebf3ff';ctx.fillRect(c-1,0,2,H);}
    }else{
      const k=Math.min(W/w,H/h)*(zoom||1);
      ctx.drawImage(video,(W-w*k)/2+x*W,(H-h*k)/2+y*H,w*k,h*k);
    }
    return true;
  }
  function animate(v){
    if(v!==video || v.paused || !v.isConnected)return;
    try{paint()}catch{blocked=true;return;}
    if(pending===v)return;
    pending=v;
    const tick=()=>{if(pending===v)pending=null;animate(v);};
    if(v.requestVideoFrameCallback)v.requestVideoFrameCallback(tick);
    else requestAnimationFrame(tick);
  }
  function mount(v){
    if(!canvas){
      canvas=document.createElement('canvas');
      canvas.style.cssText='position:fixed!important;inset:0!important;display:block!important;width:100vw!important;height:100vh!important;background:#0c1422!important;z-index:2147483647!important;pointer-events:none!important';
      ctx=canvas.getContext('2d',{alpha:false});
      document.documentElement.appendChild(canvas);
      start=performance.now();
    }
    if(video!==v){
      video=v;v.muted=true;v.playsInline=true;v.preservesPitch=false;
      v.addEventListener('playing',()=>animate(v));
      v.addEventListener('seeked',()=>{if(v===video)paint();});
      if(!v.paused)animate(v);
    }
  }
  globalThis.syncPracticePicture=s=>{
    if(!s||!location.pathname.startsWith('/video/'))return {state:'failed'};
    const path=location.pathname.split('/')[2];
    if((s.bv.startsWith('BV') && s.bv!==path)||+(new URL(location.href).searchParams.get('p')||1)!==s.part)
      return {state:'different'};
    const v=document.querySelector('.bpx-player-video-wrap video')||document.querySelector('video');
    if(!v)return {state:'loading'};
    setting=s;mount(v);v.muted=true;
    const now=performance.now();
    const opts=quality(s.limit)||{};
    const info={height:v.videoHeight,width:v.videoWidth,duration:v.duration||0,time:v.currentTime,moving:!v.paused&&!v.seeking,detail,...opts};
    const reply=state=>({...info,state});
    if(blocked || v.error)return reply('failed');
    if(!isFinite(v.duration)||!v.duration||!v.videoWidth){
      if(v.paused && now-last>1400){last=now;v.play().catch(()=>{});}
      return reply('loading');
    }
    if(Math.abs(v.duration-s.duration)>Math.max(1.25,Math.abs(s.offset)+.9)){
      v.pause();return reply('different');
    }
    if(!s.allowLower && v.videoHeight<s.minimum){
      v.pause();return reply(now-start>4000?'lower':'loading');
    }
    if(!s.show || s.t<0 || s.t>=v.duration){
      v.pause();return reply('standby');
    }
    const delta=s.t-v.currentTime,abs=Math.abs(delta);
    if(s.paused && !v.paused)v.pause();
    if(v.seeking)return reply('seeking');
    if(s.paused || s.jump || !baseRate || s.rate!==baseRate){
      driftAt=0;calibrating=false;
    }
    if(!s.paused && (baseRate!==s.rate || Math.abs(v.playbackRate-s.rate)>.01)){
      v.playbackRate=s.rate;
      baseRate=s.rate;adjusted=now;
    }
    if(abs>(s.paused ? .021 : .12) && (s.jump || s.paused || abs>2 && now-last>1800)){
      v.currentTime=s.t;last=now;return reply('seeking');
    }
    if(!s.paused){
      // Avoid reinitializing the WebKit decoder by varying playbackRate on
      // each tick. Learn how much to lead a seek from the next settled frame.
      if(calibrating && now-last>900 && v.readyState>=3){
        lead=Math.min(.75,Math.max(.04,lead+delta/s.rate*.85));calibrating=false;
      }
      if(abs<.103)driftAt=0;
      else if(!driftAt)driftAt=now;
      if(driftAt && now-driftAt>230 && now-adjusted>600 && now-last>960 && s.t+lead*s.rate<v.duration){
        v.currentTime=s.t+s.rate*lead;
        last=now;driftAt=0;calibrating=true;return reply('seeking');
      }
      if(v.paused && now-since>260){since=now;v.play().catch(e=>{detail=e.name;});}
    }
    if(v.readyState<2 || abs>(s.paused ? .038 : .125) || (!s.paused && v.paused))return reply('seeking');
    try{if(!paint())return reply('loading');}catch{return reply('failed');}
    return reply('playing');
  };
})();
