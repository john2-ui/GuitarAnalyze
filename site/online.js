'use strict';
window.onlinePicture=(()=>{
  const $=id=>document.getElementById(id);
  const presets={canon:'BV1FM5ozLE1m',hotel:'BV1Dt4y1c7tA',merry:'BV1i4411D7uJ'};
  const key=id=>'xianpai.videoSource.v1.'+id;
  const canonical=bv=>'https://www.bilibili.com/video/'+bv+'/?p=1';
  function parse(input) {
    const text=input.trim(),bare=text.match(/^(BV[A-Za-z0-9]{10}|av[0-9]{1,18})$/);
    if(bare)return canonical(bare[1]);
    const link=text.match(/https?:\/\/[^\s<>\u3000【】）)"'，。]+/i)?.[0];
    if(!link)return '';
    let u;
    try{u=new URL(link);}catch{return '';}
    if(u.username||u.password||u.port||!['https:','http:'].includes(u.protocol))return '';
    if(u.hostname==='b23.tv' && /^\/[A-Za-z0-9_-]{3,32}\/?$/.test(u.pathname))return 'https://b23.tv'+u.pathname;
    if(!['www.bilibili.com','bilibili.com','m.bilibili.com'].includes(u.hostname))return '';
    const id=u.pathname.match(/^\/video\/(BV[A-Za-z0-9]{10}|av[0-9]{1,18})\/?$/)?.[1];
    const part=Number(u.searchParams.get('p')||1);
    if(!id||!Number.isInteger(part)||part<1||part>10000)return '';
    return canonical(id).replace('?p=1','?p='+part);
  }
  function read(id){
    const preset=presets[id];
    const fallback={url:preset?canonical(preset):'',mode:window.preferBundledLinks&&preset?'auto':'local',limit:1080,offset:0};
    try{
      const c=JSON.parse(localStorage.getItem(key(id)));
      if(!c || !['auto','online','local'].includes(c.mode) || ![1080,720,480,0].includes(c.limit) ||
         !Number.isInteger(c.offset)||Math.abs(c.offset)>60000 || typeof c.url!=='string' ||
         c.url!==parse(c.url))return fallback;
      return c;
    }catch{return fallback;}
  }
  const send=(action,body={})=>window.webkit.messageHandlers.videoSource.postMessage({action,...body});
  let base,focus,settings,session,info={},editor,busy=false;
  const listeners=['seeked','seeking','play','pause','ratechange','loadedmetadata','ended','waiting','playing'];
  let previous='';
  const remembered='xianpai.bili.verified',warned='xianpai.bili.warned';
  const labels={last:'上次已登录',idle:'未检查',checking:'检查中…',signed:'已登录',guest:'未登录',expired:'登录已失效',unknown:'暂时无法确认'};
  let account='idle',verified=false,checking=false,checkID=0,checkedAt=0;
  let low=false,lowTimer,noticeTimer,shown='';
  try{
    verified=localStorage.getItem(remembered)==='1';
    shown=sessionStorage.getItem(warned)||'';
  }catch{}
  const enabled=()=>settings?.mode!=='local'&&!!settings?.url;
  function dismiss(){
    clearTimeout(noticeTimer);
    if(!$('sourceNotice').hidden)$('sourceNotice').hidden=true;
  }
  function markNotice(kind){
    shown=kind;
    try{sessionStorage.setItem(warned,kind);}catch{}
  }
  function notify(){
    const expired=account==='expired';
    const kind=expired?'expired':low?'low':'';
    if(!kind || !enabled()){
      dismiss();
      return;
    }
    if(shown===kind || checking || busy || document.hidden || $('modal').open || $('sources').open ||
       $('lab').open!==!!focus.imported)return;
    markNotice(kind);
    const login=expired||account==='guest';
    const panel=$('sourceNotice');
    const container=focus.imported?$('lab'):document.body;
    if(panel.parentElement!==container)container.append(panel);
    $('noticeText').textContent=expired?'B 站登录已失效，请重新扫码。':
      'B 站画面为 '+info.height+'P。'+(account==='guest'?'登录后可尝试更高清晰度。':'请检查画质设置。');
    $('noticeSource').textContent=expired?'重新扫码':login?'扫码登录':'视频源';
    panel.hidden=false;
    clearTimeout(noticeTimer);noticeTimer=setTimeout(dismiss,10000);
  }
  function recordAccount(value){
    if(value==='signed'||value==='cleared'){
      verified=value==='signed';
      try{
        if(verified)localStorage.setItem(remembered,'1');
        else localStorage.removeItem(remembered);
      }catch{}
      if(shown==='expired'||!verified){markNotice('');dismiss();}
    }
    account=value==='guest'?(verified?'expired':'guest'):value==='cleared'?'guest':
      value==='signed'?'signed':'unknown';
    checkedAt=Date.now();describe();
  }
  async function checkAccount(force=false){
    if(checking || busy || (!force && (!enabled() || document.hidden || Date.now()-checkedAt<60000)))return;
    if($('sourceError').dataset.cleared){
      $('sourceError').hidden=true;delete $('sourceError').dataset.cleared;
    }
    const request=++checkID;
    checking=true;describe();
    let value;
    try{value=await send('account');}catch{value='unknown';}
    if(request!==checkID)return;
    checking=false;recordAccount(value);
  }
  function monitorQuality(){
    const h=info.height;
    if(!h || !['playing','standby','lower','seeking'].includes(info.state))return;
    if(h>360){
      clearTimeout(lowTimer);lowTimer=null;
      if(low && shown==='low'){markNotice('');dismiss();}
      low=false;
    }else if(!low && !lowTimer){
      // The player often starts in 360P before it applies the chosen quality.
      lowTimer=setTimeout(()=>{
        lowTimer=null;
        if(!enabled() || !info.height || info.height>360)return;
        low=true;checkAccount(account==='signed');describe();
      },3000);
    }
  }
  function describe(){
    if(!focus)return;
    const h=focus.video.videoHeight;
    const expired=account==='expired',warn=enabled()&&(expired||low);
    const status=checking?'checking':account==='idle'&&verified?'last':account;
    const local=h?'本地 '+h+'P':'本地视频',quality=info.height?'B 站 '+info.height+'P':'B 站';
    const state=info.state;
    const ready=['playing','standby'].includes(state);
    const reason={
      idle:'仅使用本地视频。选择在线优先并保存后才连接 B 站。',
      loading:'正在连接 B 站，当前可直接用本地视频练习。',
      failed:'在线画面暂不可用，已使用本地视频。请检查网络后重试。',
      lower:quality+' 低于本地画质，已保留 '+local+'。',
      different:'链接的时长或分 P 与本地演奏不符，已使用本地视频。请检查版本和片头偏移。',
      seeking:'在线画面正在定位或缓冲，暂时显示本地画面。',
      standby:quality+' 已就绪，关闭设置并点谱即可查看。',
      playing:quality+' 正在跟随本地原声和谱面。'
    }[state]||'正在连接…';
    const label=ready?quality:state==='loading'?'连接中':state==='seeking'?'同步中':local;
    const button=focus.button;
    const description=[focus.id,reason,label,info.login,quality,local,$('sources').open,status,warn,expired,busy].join('|');
    if(previous===description)return;
    previous=description;
    const caption=warn&&expired?'登录失效':state==='idle'?'视频源':label;
    if(focus===base)$('sourceLabel').textContent=caption;
    else button.textContent='视频源 · '+caption;
    if(warn)button.dataset.warning=expired?'expired':'low';
    else delete button.dataset.warning;
    const badge=$('biliStatus');
    badge.dataset.state=status;badge.textContent='B 站 · '+labels[status];
    $('checkBili').disabled=checking||busy;
    $('checkBili').textContent=checking?'检查中…':account==='idle'?'检查状态':'刷新状态';
    $('biliLogin').textContent=expired?'重新扫码':account==='signed'?'切换账号':'扫码登录';
    $('biliLogin').disabled=$('biliLogout').disabled=busy;
    $('applySource').disabled=busy;
    button.dataset.source=ready?'online':state;
    button.title='视频源与画质 · B 站'+labels[status]+' · '+reason;
    button.setAttribute('aria-label',button.title);
    if($('sources').open){
      $('sourceCurrent').textContent=local+'　/　'+(info.height?quality:'在线画面未就绪');
      $('sourceReason').textContent=reason+(expired&&enabled()?' 请重新扫码登录。':
        account==='unknown'?' 请检查网络后刷新状态。':
        account==='guest'&&info.login?' 登录可查看账号支持的画质。':'');
    }
    notify();
  }
  function end(){
    const s=session;session=null;
    if(!s)return;
    clearTimeout(s.timer);
    for(const name of listeners)s.item.video.removeEventListener(name,s.tick);
    send('stop',{id:s.id}).catch(()=>{});
  }
  const rect=r=>[r.left,r.top,r.width,r.height];
  function visibility(item){
    const host=item.element,r=host.getBoundingClientRect();
    const imported=item!==base;
    const boundary=(imported?$('labBody'):host.classList.contains('big')?document.body:$('studio')).getBoundingClientRect();
    const overlap=a=>a.width>0 && a.height>0 && r.left<a.right&&r.right>a.left&&r.top<a.bottom&&r.bottom>a.top;
    const obstructed=['pop','toast','movieMsg','practiceStrip','returnLesson'].some(id=>overlap($(id).getBoundingClientRect()));
    const active= !document.hidden && !$('sources').open && !$('modal').open && $('lab').open===imported &&
      !obstructed && !document.body.classList.contains('myTurn') && r.width>20 && r.height>15 &&
      r.top>=boundary.top-1 && r.bottom<=boundary.bottom+1 &&
      (imported || (!document.body.classList.contains('compactVideo') && $('cover').hidden));
    const holes=(imported?['sourceNotice']:['leave','bigTools','cameraHint','sourceNotice']).map(id=>$(id).getBoundingClientRect()).filter(overlap).map(rect);
    return {active,rect:rect(r),holes,radius:parseFloat(getComputedStyle(host).borderRadius)||0};
  }
  function start(){
    end();dismiss();clearTimeout(lowTimer);lowTimer=null;low=false;
    info={state:'idle'};
    if(!focus)return;
    describe();
    const item=focus,v=item.video,c=settings;
    if(c.mode==='local'||!c.url)return;
    checkAccount();
    const id=crypto.randomUUID();
    const url=new URL(c.url),bv=url.pathname.split('/')[2],part=Number(url.searchParams.get('p')||1);
    const s=session={id,item,origin:performance.now(),jump:true,buffer:0};
    info={state:'loading'};describe();
    function fail(state,extra={}){
      if(session!==s)return;
      end();info={...extra,state};monitorQuality();describe();
    }
    function plan(ms){
      if(session!==s)return;
      clearTimeout(s.timer);s.timer=setTimeout(sync,ms);
    }
    async function sync(){
      if(session!==s)return;
      if(s.pending){s.again=true;return;}
      if(!v.videoHeight || !Number.isFinite(v.duration)){plan(150);return;}
      const view=visibility(item),jump=s.jump,now=performance.now();
      s.pending=true;s.jump=false;
      const cam=item.camera?.()||{crops:[],zoom:1,x:0,y:0};
      const data={...cam,bv,part,t:item.clock()+c.offset/1000,offset:c.offset/1000,duration:v.duration,
        rate:v.playbackRate,paused:v.paused||v.seeking||v.readyState<3,show:view.active,jump,
        mirror:!item.imported&&document.body.classList.contains('mirrored'),minimum:v.videoHeight,
        limit:c.limit,allowLower:c.mode==='online'};
      try{
        const result=await send('sync',{id,jump,data,rect:view.rect,holes:view.holes,radius:view.radius});
        if(session!==s)return;
        if(['different','failed','lower'].includes(result.state)){fail(result.state,result);return;}
        if(result.state!=='stale'){
          info=result;monitorQuality();describe();
          if(result.state==='loading' && now-s.origin>18000){fail('failed');return;}
          if(result.state==='seeking'){
            s.buffer=jump||!s.buffer?now:s.buffer;
            if(now-s.buffer>12000){fail('failed');return;}
          }else s.buffer=0;
        }
      }catch{fail('failed');return;}
      finally{s.pending=false;}
      plan(s.again?0:info.state==='loading'?240:info.state==='seeking'?65:v.paused||!view.active?420:cam.crops.length?55:105);
      s.again=false;
    }
    s.tick=e=>{
      if(e?.type==='seeking'||e?.type==='seeked'){
        s.jump=true;
        if(e.type==='seeking')send('hide',{id}).catch(()=>{});
      }
      plan(0);
    };
    for(const name of listeners)v.addEventListener(name,s.tick);
    send('start',{id,url:c.url}).then(()=>plan(50)).catch(()=>fail('failed'));
  }
  function invalidate(){
    if(!session)return;
    send('hide',{id:session.id}).catch(()=>{});session.tick();
  }
  function select(item){
    end();previous='';focus=item;
    settings=read(item.id);
    item.button.onclick=()=>open(item);
    start();
  }
  function draft(c){
    $('sourceURL').value=c.url;$('sourceMode').value=c.mode;
    $('sourceQuality').value=c.limit;$('sourceOffset').value=c.offset;
  }
  function open(item,refresh=true){
    if(item!==focus)return;
    item.closePop?.();item.pause();editor=item;
    $('sourceSong').textContent=item.title;draft(settings);
    $('sourceReset').hidden=!presets[item.id];$('sourceError').hidden=true;
    dismiss();$('sources').showModal();$('sources').scrollTop=0;invalidate();describe();
    if(refresh && enabled())checkAccount(true);
  }
  function problem(message){delete $('sourceError').dataset.cleared;$('sourceError').textContent=message;$('sourceError').hidden=false;}
  async function save(e){
    e.preventDefault();
    if(busy||!editor||editor!==focus)return;
    const form=editor;
    const value=$('sourceURL').value.trim(),mode=$('sourceMode').value;
    let url=parse(value);
    if(!url && (value||mode!=='local'))return problem('请粘贴 B 站视频页链接、b23.tv 短链或完整 BV 号。');
    busy=true;$('applySource').disabled=true;
    try{
      if(url)url=await send('resolve',{url});
      if(form!==editor||form!==focus||!$('sources').open)return;
      if(value&&(!url || parse(url)!==url))throw Error('url');
      const next={url,mode,limit:Number($('sourceQuality').value),offset:Number($('sourceOffset').value)};
      try{localStorage.setItem(key(form.id),JSON.stringify(next));}
      catch{return problem('无法保存，检查本机剩余空间。');}
      const keep=session && settings.url===next.url && settings.mode===next.mode &&
        settings.offset===next.offset && settings.limit===next.limit;
      settings=next;busy=false;$('sources').close();
      if(!keep)start();
    }catch{problem('无法识别这个链接。短链请先在浏览器展开，再粘贴视频页地址。');}
    finally{busy=false;describe();$('applySource').disabled=false;}
  }
  async function auth(action){
    if(busy)return;
    const b=$('biliLogout');
    if(action==='logout'&&!b.dataset.armed){b.dataset.armed='yes';b.textContent='确认清除';return;}
    busy=true;end();++checkID;checking=false;describe();
    $('sourceError').hidden=true;
    try{
      const ok=await send(action);
      if(action==='login'&&ok&&$('sourceURL').value&&$('sourceMode').value==='local')$('sourceMode').value='auto';
      if(action==='logout'){
        recordAccount('cleared');problem('已清除弦拍内的 B 站登录和缓存。');$('sourceError').dataset.cleared='yes';
      }
    }catch{problem('未完成验证，可以稍后再试。');}
    finally{
      busy=false;b.textContent='清除登录状态';delete b.dataset.armed;
      if(action==='login')checkAccount(true);
      start();
    }
  }
  function init(item){
    base=item;
    if(!window.webkit?.messageHandlers?.videoSource){item.button.hidden=true;return;}
    $('sourceForm').onsubmit=save;
    $('sourceClose').onclick=()=>$('sources').close();
    $('sources').onclose=()=>{
      editor=null;delete $('biliLogout').dataset.armed;$('biliLogout').textContent='清除登录状态';session?.tick();describe();notify();
    };
    $('sourceURL').oninput=()=>{
      $('sourceMode').value=$('sourceURL').value.trim()?'auto':'local';
      $('sourceOffset').value='0';
    };
    $('clearSource').onclick=()=>draft({mode:'local',url:'',offset:0,limit:1080});
    $('sourceReset').onclick=()=>draft({mode:'auto',url:canonical(presets[focus.id]),offset:0,limit:1080});
    for(const [name,delta] of [['earlySource',-40],['lateSource',40],['zeroSource',0]]){
      $(name).onclick=()=>{const el=$('sourceOffset');el.value=delta?Math.min(60000,Math.max(-60000,(+el.value||0)+delta)):0;};
    }
    $('checkBili').onclick=()=>checkAccount(true);
    $('dismissNotice').onclick=dismiss;
    $('noticeSource').onclick=()=>{
      const login=['expired','guest'].includes(account);
      open(focus,!login);
      if(login)auth('login');
    };
    $('biliLogin').onclick=()=>auth('login');$('biliLogout').onclick=()=>auth('logout');
    window.addEventListener('online',()=>{
      if(enabled())checkAccount(true);
      if(info.state==='failed')start();
    });
    window.addEventListener('focus',()=>{checkAccount();notify();});
    setInterval(()=>checkAccount(),300000);
    window.addEventListener('pagehide',end);
    window.addEventListener('resize',invalidate);
    document.addEventListener('visibilitychange',()=>{invalidate();checkAccount();notify();});
    document.addEventListener('scroll',e=>{if(['studio','labBody'].includes(e.target.id))invalidate();},true);
    new MutationObserver(()=>session?.tick()).observe($('sourceNotice'),{attributes:true,attributeFilter:['hidden']});
    const watch=new MutationObserver(()=>{invalidate();notify();});
    for(const id of ['lab','modal','pop','screen','cover','toast','movieMsg']){
      watch.observe($(id),{attributes:true,attributeFilter:['open','hidden','class']});
    }
    new ResizeObserver(invalidate).observe(item.element);
    select(item);
  }
  return {init,attach:item=>{
    item.imported=true;select(item);
    return ()=>{if(focus===item)select(base);};
  },forget:id=>{try{localStorage.removeItem(key(id));}catch{}},
  refresh:()=>session?.tick(),status:()=>({...info}),parse};
})();
