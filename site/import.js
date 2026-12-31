'use strict';
window.setupImport=lab=>{
  const {api,body,row,button,select,text,open,register}=lab;
  const {$,node,clock,clip}=api,db=window.practiceStore,reader=window.TabReader;
  function library(){
    let alive=true,url='',stop=null,sequence=0,scoreFile,movie,doc;
    const root=node('div','importRoot',body),status=text(body,'');status.id='importStatus';
    const say=m=>{status.textContent=m;};
    const problem=e=>say(e?.message||'无法打开，请检查文件和本机空间。');
    const top=row(root);
    text(top,'本机曲库','labTitle');
    const add=node('div','dropFiles',root);
    text(add,'把视频和乐谱一起拖到这里，或点下方按钮选择文件。');
    const input=node('input','',add);input.type='file';input.id='localFiles';input.multiple=true;
    input.accept='video/mp4,video/quicktime,.mp4,.mov,.m4v,.gp,.gpif,.musicxml,.xml';
    const choices=row(add),names=text(add,'GP7 / GP8、GPIF 或带弦品的 MusicXML，配合本机可播放的 MP4 / MOV。');
    text(add,'存入本机曲库后可离线打开。新曲按谱面速度和视频时长初步同步，请校正关键拍。自导入曲目有独立练习页，未提供人工核对的双手指法。');
    const list=node('div','',root);
    function readMeta(file){
      return new Promise((resolve,reject)=>{
        const probe=document.createElement('video'),src=URL.createObjectURL(file);
        const done=()=>{probe.removeAttribute('src');probe.load();URL.revokeObjectURL(src);};
        probe.onloadedmetadata=()=>{
          const duration=probe.duration,w=probe.videoWidth;done();
          if(!w||!Number.isFinite(duration)||duration<=0)reject(Error('请选可播放的视频'));else resolve(duration);
        };
        probe.onerror=()=>{done();reject(Error('本机不能播放该格式，请使用 H.264 MP4'));};
        probe.preload='metadata';probe.src=src;
      });
    }
    async function receive(files){
      const id=++sequence;
      try{
        const selected=Array.from(files);
        if(selected.length>2)throw Error('一次只导入一组视频和谱');
        for(const f of selected){
          if(/\.(gp|gpif|musicxml|xml)$/i.test(f.name)){scoreFile=f;doc=null;}
          else if(/\.(mp4|mov|m4v)$/i.test(f.name))movie=f;
          else throw Error('不支持此文件类型');
        }
        choices.replaceChildren();names.textContent=[scoreFile?.name,movie?.name].filter(Boolean).join('　·　');
        if(!scoreFile||!movie){say('请继续选择'+(!scoreFile?'乐谱':'视频'));return;}
        if(movie.size>512*1024*1024)throw Error('请选择不超过 512 MB 的视频');
        say('读取音轨与视频信息…');
        const [parsed,duration]=await Promise.all([reader.read(scoreFile),readMeta(movie)]);
        if(id!==sequence||!alive)return;
        doc=parsed;let index=0,score;
        const show=i=>{
          index=+i;score=null;create.disabled=true;
          try{
            score=doc.parse(index);create.disabled=false;
            title.value=score.title||movie.name.replace(/\.[^.]+$/,'');
            capo.value=clip(score.capo,0,12);
            say(score.bars.length+' 小节 · '+score.count+' 组音符 · '+clock(duration)+'　'+score.warnings.join('。'));
          }catch(e){problem(e);}
        };
        const track=select(choices,'importTrack','音轨',parsed.names.map((n,i)=>[i,n]),0,show);
        const field=node('label','labField',choices);field.textContent='曲名';
        const title=node('input','',field);title.maxLength=100;title.id='localTitle';
        const capo=select(choices,'localCapo','变调夹',Array.from({length:13},(_,i)=>[i,i?i+' 品':'不夹']),0,()=>{});
        const create=button(choices,'savePiece','建立曲目',async()=>{
          if(!score||create.disabled)return;
          const selectedMovie=movie;
          create.disabled=track.disabled=input.disabled=true;
          try{
            say('正在本机对齐音频和乐谱…');
            const bytes=await selectedMovie.arrayBuffer();
            const {pairs,method}=await reader.alignment(score,bytes,duration);
            if(!alive||id!==sequence)return;
            const item={id:crypto.randomUUID(),kind:'song',title:title.value.trim().slice(0,100)||'未命名曲目',date:Date.now(),score,capo:+capo.value,track:index,type:selectedMovie.type||'video/mp4',duration,base:pairs,marks:[],method,speed:1,position:0,loop:null};
            await db.put(item,bytes);if(alive&&id===sequence)practice(item,bytes);
          }catch(e){problem(e);}
          finally{create.disabled=track.disabled=input.disabled=false;}
        },true);
        const best=parsed.names.findIndex(n=>/guitar|吉他/i.test(n));track.value=String(Math.max(best,0));show(track.value);
      }catch(e){problem(e);}
    }
    input.onchange=()=>{receive(input.files);input.value='';};
    add.ondragover=e=>{e.preventDefault();if(!input.disabled)add.classList.add('over');};
    add.ondragleave=()=>add.classList.remove('over');
    add.ondrop=e=>{e.preventDefault();add.classList.remove('over');if(!input.disabled)receive(e.dataTransfer.files);};
    db.list('song').then(items=>{
      if(!alive)return;
      for(const m of items){
        const r=row(list);
        button(r,'local-'+m.id,m.title+'　·　'+m.score.bars.length+' 小节　'+clock(m.duration),async()=>{
          const id=++sequence;say('正在读取…');
          try{const bytes=await db.read(m.id);if(alive&&id===sequence)practice(m,bytes);}catch(e){problem(e);}
        }).className='labLine';
        const del=button(r,'delete-'+m.id,'移除',async()=>{
          if(!del.dataset.armed){del.dataset.armed='1';del.textContent='确认移除本机曲目';return;}
          try{await db.remove(m.id);window.onlinePicture.forget(m.id);if(alive)open('import');}catch(e){problem(e);}
        });
      }
    }).catch(problem);
    function practice(item,bytes){
      const {score,base}=item,bars=score.bars,events=[];
      const indexes=bars.map((b,i)=>{
        const first=events.length;
        for(const g of b.grid)events.push({...g,bar:i,beat:g.t*b.den/4+1});
        return first;
      });
      const pos=sec=>{let lo=0,hi=events.length;while(lo+1<hi){const mid=(lo+hi)>>1;if(events[mid].sec<=sec+.0001)lo=mid;else hi=mid;}return lo;};
      let map,idx=clip(item.position,0,events.length-1),last=-1,timer,adjust=false,repeat=item.loop,playing=false;
      // User anchors warp the existing time map and preserve its tempo changes between edits.
      function warp(marks){
        if(!marks.length)return null;
        let p=[[base[0][1],base[0][1]],[base.at(-1)[1],base.at(-1)[1]]];
        for(const [x,y] of marks)p=reader.anchor(p,reader.map(base,x),y);
        return p;
      }
      map=warp(item.marks);
      const when=sec=>{const x=reader.map(base,sec);return map?reader.map(map,x):x;};
      const which=t=>pos(reader.map(base,map?reader.map(map,t,true):t,true));
      const save=()=>{item.position=idx;item.loop=repeat;db.put(item).catch(()=>say('未能保存改动，请检查本机空间'));};
      root.replaceChildren();say(item.method+' · '+item.marks.length+' 个手动标记。'+score.warnings.join('。'));
      const line=row(root);button(line,'backSongs','‹ 曲库',()=>open('import'));
      text(line,item.title,'labTitle');
      select(line,'songCapo','变调夹',Array.from({length:13},(_,i)=>[i,i?i+' 品':'不夹']),item.capo,x=>{item.capo=+x;save();display(idx,true);});
      const shell=node('div','songGrid',root),left=node('div','',shell),right=node('div','',shell);
      const video=node('video','localFilm',left);video.playsInline=true;video.id='localFilm';video.preload='auto';video.disablePictureInPicture=true;
      video.src=url=URL.createObjectURL(new Blob([bytes],{type:item.type}));
      const scrub=node('input','movieTime',left);scrub.type='range';scrub.min=0;scrub.max=item.duration;scrub.step='.001';scrub.id='localScrub';scrub.setAttribute('aria-label','视频位置');
      const info=text(left,'','labTitle');info.id='localInfo';
      const tools=row(left),play=button(tools,'localPlay','播放',()=>{if(video.paused)run();else video.pause();},true);
      const source=button(line,'localSource','视频源',()=>{});
      const releasePicture=window.onlinePicture.attach({id:item.id,title:item.title,video,element:video,button:source,pause:()=>video.pause(),clock:()=>video.currentTime});
      const jump=k=>{video.pause();if(!adjust&&repeat&&(k<repeat[0]||k>repeat[1]))repeat=null;display(k,true);if(!adjust)video.currentTime=when(events[idx].sec);save();};
      button(tools,'localPrev','上一音',()=>jump(Math.max(0,idx-1)));
      button(tools,'localNext','下一音',()=>jump(Math.min(events.length-1,idx+1)));
      select(tools,'localSpeed','速度',[.25,.5,.6,.75,.8,.9,1,1.25,1.5,2].map(x=>[x,x+'×']),item.speed,x=>{item.speed=video.playbackRate=+x;save();});
      let pulse=-1;
      lab.check(tools,'localMetro','节拍器',item.metro,x=>{item.metro=x;if(x)api.unlock();save();});
      function clickTrack(){
        if(!item.metro||!api.ctx||video.paused||video.seeking)return;
        const now=video.currentTime,beat=which(now+item.speed*.032);
        if(pulse===beat||!Number.isInteger(events[beat].beat))return;
        const delta=(when(events[beat].sec)-now)/item.speed;
        if(delta<-.075)return;
        pulse=beat;
        const ctx=api.ctx,t=ctx.currentTime+Math.max(0,delta),osc=ctx.createOscillator(),gain=ctx.createGain();
        osc.frequency.value=events[beat].beat===1?1350:880;
        gain.gain.setValueAtTime(api.cfg.click*.0018,t);gain.gain.exponentialRampToValueAtTime(.0001,t+.038);
        osc.connect(gain);gain.connect(api.master);osc.start(t);osc.stop(t+.04);
      }
      const loopRow=row(left);
      button(loopRow,'localA','设起点',()=>{repeat=[idx,Math.max(idx,repeat?.[1]??endBar())];display(idx,true);save();});
      button(loopRow,'localB','设终点',()=>{repeat=[Math.min(idx,repeat?.[0]??indexes[events[idx].bar]),idx];display(idx,true);save();});
      const loop=button(loopRow,'localLoop','循环本节',()=>{repeat=repeat?null:[indexes[events[idx].bar],endBar()];display(idx,true);save();});
      function endBar(){return (indexes[events[idx].bar+1]??events.length)-1;}
      const position=text(left,'');position.id='localNotes';
      const sync=row(left);
      const pin=button(sync,'localSync','固定当前拍校准',()=>{
        video.pause();adjust=!adjust;pin.textContent=adjust?'取消校准':'固定当前拍校准';mark.disabled=!adjust;
        say(adjust?'拍位已固定。拖动视频进度条或用 ±40 ms 对齐画面，再保存。':item.method);
        if(!adjust)jump(idx);
      });
      for(const d of [-.04,.04])button(sync,'',(d<0?'−':'+')+'40 ms',()=>{video.pause();video.currentTime=clip(video.currentTime+d,0,item.duration);});
      const mark=button(sync,'applySync','保存校准',()=>{
        const sec=events[idx].sec;
        try{
          const next=item.marks.filter(p=>p[0]!==sec).concat([[sec,video.currentTime]]).sort((a,b)=>a[0]-b[0]);
          map=warp(next);item.marks=next;pin.click();save();say('已保存 '+next.length+' 个校准点');
        }catch(e){problem(e);}
      });mark.disabled=true;
      button(sync,'clearSync','撤销本拍校准',()=>{
        item.marks=item.marks.filter(p=>p[0]!==events[idx].sec);map=warp(item.marks);if(adjust)pin.click();else jump(idx);say('剩余 '+item.marks.length+' 个校准点');save();
      });
      const nav=row(right),jumpMenu=select(nav,'goLocal','跳到小节',bars.map((b,i)=>[i,(i+1)+' / '+bars.length]),0,x=>jump(indexes[+x]));
      const viewport=node('div','importScore',right);
      const rows=[];
      function draw(center){
        const first=Math.max(0,center-2);
        viewport.replaceChildren();rows.length=0;
        for(let i=first;i<Math.min(first+8,bars.length);i++){
          const b=bars[i],wrap=node('div','importMeasure',viewport);
          text(wrap,(i+1)+'　'+b.num+'/'+b.den+(b.number!==i+1?'　原谱 '+b.number:''));
          const tab=node('div','importTab',wrap);
          b.grid.forEach((g,k)=>{
            const j=indexes[i]+k,el=button(tab,'g'+j,'',()=>jump(j));
            el.title='第 '+(i+1)+' 小节 · 第 '+Number(events[j].beat.toFixed(2))+' 拍';
            el.setAttribute('aria-label',el.title);
            for(let s=0;s<6;s++){
              const note=g.notes.find(x=>x.s===s),cell=node('span','',el);
              if(note){const num=node('b','',cell);num.textContent=note.f;num.title=note.tech;}
            }
            node('small','',el).textContent=Number.isInteger(events[j].beat)?events[j].beat:'·';
            rows.push([j,el]);
          });
        }
      }
      function display(k,force=false){
        idx=k;
        const e=events[k],b=bars[e.bar];
        info.textContent=(e.bar+1)+' 小节 · '+Number(e.beat.toFixed(2))+' 拍　'+clock(video.currentTime,true);
        if(!force&&last===k)return;
        if(!rows.length||events[last]?.bar!==e.bar)draw(e.bar);
        last=k;jumpMenu.value=e.bar;
        loop.textContent=repeat?'退出循环 '+(events[repeat[0]].bar+1)+'–'+(events[repeat[1]].bar+1):'循环本节';
        position.textContent=(item.capo?'夹 '+item.capo+' 品 · 相对品位　':'')+(e.notes.map(n=>(n.s+1)+'弦 '+n.f+(n.f==='X'?'':'品')+n.tech).join('　')||'此拍无新音')+(item.marks.some(p=>p[0]===e.sec)?' · 已校准':'');
        for(const [j,el] of rows){
          el.classList.toggle('current',j===k);
          el.classList.toggle('selected',!!repeat&&j>=repeat[0]&&j<=repeat[1]);
          if(j===k){const r=el.getBoundingClientRect(),box=viewport.getBoundingClientRect();if(r.bottom>box.bottom||r.top<box.top||r.left<box.left||r.right>box.right)el.scrollIntoView({block:'center',inline:'center'});}
        }
      }
      function refresh(){
        if(!alive||!video.readyState)return;
        scrub.value=video.currentTime;
        if(!adjust&&!video.seeking&&playing&&repeat){
          const end=when(events[repeat[1]+1]?.sec??score.duration);
          if(video.currentTime>=end-.012){pulse=-1;video.currentTime=when(events[repeat[0]].sec);display(repeat[0]);return;}
        }
        display(adjust?idx:which(video.currentTime));clickTrack();
      }
      function run(){
        if(item.metro)api.unlock();
        if(adjust)pin.click();
        if(repeat&&(idx<repeat[0]||idx>repeat[1]||video.ended))jump(repeat[0]);
        video.playbackRate=item.speed;video.play().catch(e=>{if(e.name!=='AbortError')problem(e);});
      }
      video.volume=api.cfg.master*api.cfg.video/10000;
      video.onloadedmetadata=()=>{video.playbackRate=item.speed;jump(idx);};
      video.onplay=()=>{play.textContent='暂停';playing=true;clearInterval(timer);timer=setInterval(refresh,32);window.webkit.messageHandlers.screenAwake.postMessage(lab.state.training.awake);};
      video.onpause=()=>{playing=false;clearInterval(timer);play.textContent='播放';window.webkit.messageHandlers.screenAwake.postMessage(false);save();};
      video.onended=()=>{if(repeat){jump(repeat[0]);run();}};
      video.onseeked=refresh;video.onerror=()=>say('本机无法解码该视频');
      scrub.oninput=()=>{video.pause();video.currentTime=+scrub.value;if(!adjust)display(which(+scrub.value));};
      display(idx,true);
      const key=e=>{
        if($('sources').open||e.metaKey||e.altKey||e.ctrlKey||e.target.matches('input,select,textarea'))return;
        if(e.code==='Space'){e.preventDefault();play.click();}
        if(e.code==='ArrowLeft'||e.code==='ArrowRight'){e.preventDefault();$(e.code==='ArrowLeft'?'localPrev':'localNext').click();}
      };
      document.addEventListener('keydown',key);
      stop=()=>{
        releasePicture();
        document.removeEventListener('keydown',key);clearInterval(timer);video.onpause=video.onplay=video.onended=video.onloadedmetadata=video.onerror=video.onseeked=null;
        video.pause();video.removeAttribute('src');video.load();window.webkit.messageHandlers.screenAwake.postMessage(false);save();
      };
    }
    return ()=>{alive=false;stop?.();if(url)URL.revokeObjectURL(url);};
  }
  register('import','导入与曲库',library);
};
