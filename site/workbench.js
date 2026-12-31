'use strict';
window.Workbench = api => {
  const {song,$,clip,fmtQ,clock,here,fingers,time,toast,node}=api;
  const dlg=$('lab'),body=$('labBody'), tabs=$('labTabs'),bar=$('practiceStrip');
  const key='xp.lab.'+song;
  let state={notes:{},star:{},heat:false};
  try{Object.assign(state,JSON.parse(localStorage.getItem(key)||'{}'));}catch{}
  const persist=()=>{try{localStorage.setItem(key,JSON.stringify(state));return true;}catch{toast('空间不足，练习记录仅本次有效');return false;}};
  const button=(parent,id,title,run,primary=false)=>{
    const el=node('button',primary?'hot':'',parent);el.id=id;el.textContent=title;el.onclick=run;return el;
  };
  const text=(p,t,c='labInfo')=>{const el=node('p',c,p);el.textContent=t;return el;};
  const row=(p=body)=>node('div','labRow',p);
  const select=(p,id,label,opts,value,fn)=>{
    const field=node('label','labField',p);field.textContent=label;
    const s=node('select','',field);s.id=id;
    for(const [v,t] of opts)s.add(new Option(t,v));
    s.value=String(value);s.onchange=()=>fn(s.value);return s;
  };
  const check=(p,id,label,value,fn)=>{
    const field=node('label','labCheck',p), c=node('input','',field);
    c.type='checkbox';c.id=id;c.checked=!!value;field.append(label);
    c.onchange=()=>fn(c.checked);return c;
  };
  let tab='',clean=null,queue=null,filter='',pick='',string='',onlySix=false,focus=false;
  const pages=new Map();
  function register(id,title,show){
    pages.set(id,show);button(tabs,'tool-'+id,title,()=>open(id));
  }
  function clear(){clean?.();clean=null;body.replaceChildren();}
  function open(id=tab||'skills'){
    if(!pages.has(id))return;
    api.closePop();api.pause();clear();tab=id;dlg.classList.toggle('largeLab',id==='import');
    $('labSong').textContent=api.title;
    for(const b of tabs.children)b.classList.toggle('hot',b.id==='tool-'+id);
    if(!dlg.open)dlg.showModal();
    body.scrollTop=0;
    const done=pages.get(id)();if(typeof done==='function')clean=done;
  }
  function close(){clear();dlg.close();}
  dlg.oncancel=()=>clear();
  $('tools').onclick=()=>open();$('labClose').onclick=close;
  function shape(e){
    const grip=api.grip(e), a=new Map();
    const add=(s,f,d)=>{if(d && Number.isInteger(f) && f>0 && !a.has(s))a.set(s,{s,f,d});};
    fingers(e).forEach((f,s)=>add(s,f,api.digits(e)[s]));
    for(const c of grip?.extra||[])add(c.s,c.f,c.d);
    return [...a.values()];
  }
  function saveSpot(e,star=true){
    const old=state.notes[e.tick]||{};
    state.notes[e.tick]={...old,star,done:false};
    persist();decorate();
  }
  function sizes(e){
    const f=fingers(e).filter(x=>Number.isInteger(x)&&x>0);
    return [f.length?Math.min(...f):0,f.length?Math.max(...f)-Math.min(...f):0];
  }
  function decorate(){
    const score=new Map(),annotations=new Map();
    let anchor=0;
    for(const e of api.events){
      const [f,stretch]=sizes(e);
      const weight=(1+stretch*.34+(e.tech?1:0)+Math.min(7,anchor&&f?Math.abs(f-anchor):0)*.35);
      score.set(e.b.n,(score.get(e.b.n)||0)+weight);
      if(f)anchor=f;
      const n=state.notes[e.tick];
      if(n && (n.note||n.star)){
        if(!annotations.has(e.b.n))annotations.set(e.b.n,[]);
        annotations.get(e.b.n).push([e,n]);
      }
    }
    const values=api.bars.map(b=>(score.get(b.n)||0)/Math.max(.1,time(b.end)-time(b.start)));
    const sorted=[...values].sort((a,b)=>a-b),q=sorted[Math.floor(sorted.length*.92)]||1;
    api.bars.forEach((b,i)=>{
      if(!b.el)return;
      b.el.querySelectorAll('.labMark,.difficulty').forEach(x=>x.remove());
      if(state.heat){
        const severity=clip(values[i]/q,0,1), stripe=node('div','difficulty',b.el);
        stripe.style.background='hsl('+(145-135*severity)+',70%,52%)';
        stripe.title='估计练习难度 '+Math.ceil(severity*5)+'/5';
      }
      for(const [e,n] of annotations.get(b.n)||[]){
        const marker=button(b.el,'note'+e.tick,n.star?(n.done?'✓':'★'):'✎',()=>{api.pause();api.seek(e.q);open('book');});
        marker.className='labMark';marker.title=fmtQ(e.q)+' '+(n.note||'练习难点');
        marker.style.left=clip(e.x*100,8,95)+'%';marker.onpointerdown=ev=>ev.stopPropagation();
      }
    });
  }
  function book(){
    const e=here(api.pos), n=state.notes[e.tick]||{};
    text(body,fmtQ(e.q)+' · 当前音','labTitle');
    const input=node('textarea','',body);input.id='labNote';input.maxLength=500;
    input.placeholder='记下换指、节拍或自己的替代指法';input.value=n.note||'';
    const r=row();
    const apply=(star,done)=>{
      const note=input.value.trim();
      if(note||star)state.notes[e.tick]={star,done,note};else delete state.notes[e.tick];
      persist();decorate();open('book');
    };
    button(r,'writeNote','保存批注',()=>apply(n.star,n.done),true);
    button(r,'flagNote',n.star?'移出错题':'加入错题',()=>apply(!n.star,false));
    if(n.star)button(r,'passNote',n.done?'重新练习':'标为掌握',()=>apply(true,!n.done));
    const marked=api.events.filter(x=>state.notes[x.tick]);
    const pending=marked.filter(x=>state.notes[x.tick].star&&!state.notes[x.tick].done);
    text(body,'待练 '+pending.length+' 处 · 全部记录 '+marked.length,'labTitle');
    if(pending.length)button(body,'reviewQueue','依次复习待练片段',()=>begin(pending));
    for(const x of marked){
      const m=state.notes[x.tick];
      button(body,'review'+x.tick,(m.star?(m.done?'✓ ':'★ '):'✎ ')+fmtQ(x.q)+'　'+(m.note||'难点'),()=>{api.seek(x.q);open('book');}).className='labLine';
    }
  }
  function tags(e){
    const p=api.picks(e), a=new Set([api.lesson(e)[0]]);
    const t={H:'击弦',P:'勾弦','sl.':'滑音',B:'推弦',AH:'人工泛音',NH:'自然泛音'}[e.tech];
    if(t)a.add(t);if(api.grip(e)?.barre)a.add('横按');
    if(p.some(k=>['u','d','b'].includes(k)))a.add('扫弦');
    return [...a].filter(t=>t!=='拆解');
  }
  function skills(){
    const all=api.events.map(e=>({e,keys:tags(e)})).filter(x=>x.keys.length);
    const choices=[...new Set(all.flatMap(x=>x.keys))];
    if(!choices.includes(filter))filter=choices.includes('拍拨同奏')?'拍拨同奏':choices[0]||'';
    const r=row();
    select(r,'skillType','技巧',[['','全部'],...choices.map(t=>[t,t])],filter,x=>{filter=x;show();});
    select(r,'skillPick','右手',[['','不限'],['p','拇指'],['i','食指'],['m','中指'],['a','无名指']],pick,x=>{pick=x;show();});
    select(r,'skillString','拨哪根弦',[['','不限'],...[1,2,3,4,5,6].map(n=>[n,n+' 弦'])],string,x=>{string=x;show();});
    check(r,'slapSix','同时拇拍六弦',onlySix,x=>{onlySix=x;show();});
    const results=node('div','',body);
    function show(){
      results.replaceChildren();
      const hits=all.filter(({keys,e})=>{
        const p=api.picks(e);
        return (!filter||keys.includes(filter))&&(!onlySix||p[5]==='x')&&
          ((!string&&!pick)||p.some((c,i)=>c&&(!pick||pick===c)&&(!string||i+1===+string)));
      });
      const items=hits.map(x=>x.e), line=row(results);
      text(line,'找到 '+hits.length+' 处','labTitle').id='hitCount';
      if(!items.length)return text(results,'试试取消一个筛选条件。');
      button(line,'runQueue','连续练习',()=>begin(items),true);
      button(line,'shuffleQueue','随机练习',()=>{
        const arr=[...items];for(let i=arr.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[arr[i],arr[j]]=[arr[j],arr[i]];}
        begin(arr);
      });
      text(results,'点片段以半速循环。拨指根据谱面及相邻动作推定，可以在编辑指法中校正。');
      const list=node('div','labList',results);
      for(const {e,keys} of hits){
        const div=row(list);
        button(div,'skill'+e.tick,fmtQ(e.q)+'　'+keys[0]+'　'+clock(time(e.q),true),()=>begin([e],true)).className='labLine';
        const fav=button(div,'star'+e.tick,state.notes[e.tick]?.star?'★':'☆',()=>{
          if(state.notes[e.tick]?.star){state.notes[e.tick].star=false;if(!state.notes[e.tick].note)delete state.notes[e.tick];persist();decorate();}
          else saveSpot(e);
          fav.textContent=state.notes[e.tick]?.star?'★':'☆';
        });fav.title='加入或移出错题本';
      }
    }
    show();
  }
  function span(e){
    const start=Math.max(0,e.q-e.b.unit*.5);
    return [api.snap(start),api.after(Math.min(api.total-.0001,e.q+e.b.unit-.0001))];
  }
  function begin(items,repeat=false,settings={}){
    if(!items.length)return;
    close();lab.training?.stop();stopQueue();api.endLesson();api.pause();
    queue={items,repeat,i:0,settings,old:api.snapshot()};
    playItem(0);
  }
  function playItem(i){
    if(!queue)return;
    if(i>=queue.items.length){stopQueue();toast('这组练习已完成');return;}
    queue.i=Math.max(0,i);const e=queue.items[queue.i];
    const [a,b]=queue.settings.range||span(e);
    api.pause();api.camera(queue.settings.camera||(api.picks(e).includes('x')?'right':'both'));
    api.setLoop(a,b);api.rate(queue.settings.speed||.5);api.seek(a);api.play();
    strip();
  }
  function stopQueue(){
    if(!queue)return;
    const old=queue.old;queue=null;api.pause();api.restore(old);strip();
  }
  function strip(){
    bar.replaceChildren();bar.hidden=!focus&&!queue&&!lab.training?.active;lab.training?.strip(bar);
    if(focus)button(bar,'unfocus','退出专注',()=>setFocus(false));
    if(queue){
      text(bar,(queue.i+1)+' / '+queue.items.length+'　'+fmtQ(queue.items[queue.i].q));
      button(bar,'again','再练一次',()=>playItem(queue.i));
      button(bar,'queueNext','下一处',()=>playItem(queue.i+1));
      button(bar,'stopQueue','结束',stopQueue);
    }
  }
  function setFocus(on){
    focus=on;document.body.classList.toggle('focused',focus);strip();api.layout();
  }
  function focusPage(){
    const r=row();
    button(r,'focusSelection',focus?'退出专注':'放大当前循环或小节',()=>{
      close();
      if(!focus&&!api.loop){const b=api.current;api.setLoop(b.start,b.end);api.seek(b.start);}
      setFocus(!focus);
    },true);
    check(body,'heat','在谱上标出估计难度',state.heat,val=>{state.heat=val;persist();decorate();});
    text(body,'绿色较舒缓，橙红色较密集。按原速下音符密度、指距、换把及技巧估算，只在本曲内比较。');
    text(body,'在谱面上先拖选几拍，专注模式将只显示所选小节。选区外仍可从波形或小节号跳转。');
  }
  function moves(){
    const e=here(api.pos);let i=api.events.indexOf(e);
    const shapeKey=a=>a.map(x=>[x.s,x.f,x.d].join('/')).sort().join(',');
    function show(){
      body.replaceChildren();
      const from=api.events[i], a=shape(from);
      let j=i+1;
      while(j<api.events.length && (!shape(api.events[j]).length || shapeKey(shape(api.events[j]))===shapeKey(a)))j++;
      if(j>=api.events.length){text(body,'已到最后一个手型。');button(body,'firstMove','从头查看',()=>{i=0;show();});return;}
      const to=api.events[j], b=shape(to);
      text(body,fmtQ(from.q)+'　→　'+fmtQ(to.q),'labTitle');
      const low=Math.max(1,Math.min(...a.concat(b).map(p=>p.f))-1), high=Math.max(low+5,...a.concat(b).map(p=>p.f));
      const dx=520/(high-low+1),X=f=>42+(f-low+.5)*dx,Y=s=>30+34*s;
      const board=node('div','motion',body);
      let art='<svg viewBox="0 0 590 245" role="img" aria-label="左手换把路径">';
      for(let f=low;f<=high;f++)art+='<path stroke="#63718b" d="M'+(X(f)-dx/2)+' 20v192"/><text x="'+X(f)+'" y="233">'+f+'</text>';
      for(let s=0;s<6;s++)art+='<path stroke="#93a0b5" d="M36 '+Y(s)+'h532"/><text x="17" y="'+(Y(s)+4)+'">'+(s+1)+'</text>';
      const desc=[], names=['','食','中','无','小','拇'], at=p=>(p.s+1)+'弦'+p.f+'品';
      for(let d=1;d<=5;d++){
        const before=a.filter(p=>p.d===d),after=b.filter(p=>p.d===d);
        const n=Math.max(before.length,after.length);
        if(!n)continue;
        const same=shapeKey(before)===shapeKey(after);
        const describe=pts=>pts.length>1?'横按'+pts[0].f+'品':pts.length?at(pts[0]):'松开';
        desc.push(names[d]+'指　'+(!before.length?'落到 '+describe(after):same?'保留 '+describe(after):describe(before)+' → '+describe(after)));
        for(let k=0;k<n;k++){
          const p=before[k]||after[k],q=after[k]||before[k],x=X(p.f),y=Y(p.s),u=X(q.f),w=Y(q.s);
          if(x!==u||y!==w)art+='<path d="M'+x+' '+y+'L'+u+' '+w+'" stroke="#ffc06e" stroke-width="2" stroke-dasharray="4 3"/><path transform="translate('+u+' '+w+') rotate('+Math.atan2(w-y,u-x)*180/Math.PI+')" fill="#ffc06e" d="M-15 -5L-6 0L-15 5Z"/>';
          const animate=(prop,l,r)=>'<animateTransform attributeName="transform" type="translate" values="'+l+';'+l+';'+r+';'+r+'" keyTimes="0;.25;.7;1" dur="2.8s" repeatCount="indefinite"/>';
          art+='<g transform="translate('+u+' '+w+')">'+animate('transform',x+' '+y,u+' '+w)+
            (before[k]&&after[k]?'':'<animate attributeName="opacity" values="'+(before[k]?'1;1;0;0':'0;0;1;1')+'" dur="2.8s" repeatCount="indefinite"/>')+
            '<circle r="13" fill="'+(same?'#148470':'#265dde')+'" stroke="white"/><text y="5">'+names[d]+'</text></g>';
        }
      }
      board.innerHTML=art+'</svg>';text(body,'绿点留住，蓝点移动。动画由建议指法推演，按下暂停可逐步查看。');
      desc.forEach(t=>text(body,t,'moveLine'));
      const r=row();
      button(r,'freezeMove','暂停动画',ev=>{const svg=board.firstChild;if(svg.animationsPaused()){svg.unpauseAnimations();ev.currentTarget.textContent='暂停动画';}else{svg.pauseAnimations();ev.currentTarget.textContent='继续动画';}});
      button(r,'prevMove','上一音',()=>{i--;show();}).disabled=i===0;
      button(r,'nextMove','下一次换指',()=>{i=j;show();});
      button(r,'watchMove','慢练这次换指',()=>begin([from],true,{camera:'left',range:[from.q,api.after(to.q)]}),true);
    }
    show();
  }
  register('skills','技巧库',skills);register('moves','换把训练',moves);register('focus','专注与难度',focusPage);register('book','错题与批注',book);
  const lab={api,dlg,body,register,row,select,check,text,button,state,persist,open,close,begin,saveSpot,decorate,strip,
    get focus(){return focus;},get queued(){return !!queue;},get original(){return queue?.old;},
    round(){lab.training?.next();if(!queue)return false;api.stats.laps++;playItem(queue.i+(queue.repeat?0:1));return true;},
    cancel(){stopQueue();},
    focusRows(rows){
      if(!focus)return rows;
      const l=api.loop;
      if(!l){focus=false;document.body.classList.remove('focused');strip();return rows;}
      return api.bars.map(b=>[b]);
    },
    filter(){
      if(!focus)return;
      const l=api.loop;
      if(!l){setFocus(false);return;}
      for(const b of api.bars)if(b.el)b.el.parentElement.hidden=b.end<=l[0]||b.start>=l[1];
    },
    outside(t){if(focus&&api.loop&&(t<time(api.loop[0])-.02||t>=time(api.loop[1])))setFocus(false);}
  };
  window.setupTraining(lab);
  window.setupTakes(lab);
  window.setupImport(lab);
  window.setupFeedback(lab);
  return lab;
};
