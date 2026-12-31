'use strict';
window.handCamera = function(video, track, select) {
  const stage = document.getElementById('handCrop'), label = document.getElementById('cameraHint');
  const ctx = stage.getContext('2d');
  let previous = -1, mode = 'full', boxes=[];
  function render(force=false) {
    if(mode==='full' || document.body.classList.contains('compactVideo')) {
      stage.hidden=label.hidden=true;
      return;
    }
    if (video.readyState<2 || video.seeking) { stage.hidden=true;label.hidden=true;return; }
    const t=video.currentTime;
    if (!force && Math.abs(t-previous)<.016) return;
    previous=t;
    const p=t/.4, i=Math.round(p), a=track[i];
    const hands=mode==='both'?[0,1]:[mode==='left'?1:0];
    label.hidden=false;
    if(!a || hands.some(k=>!a[k])){
      label.textContent='手部定位不清 · 全景';
      stage.hidden=true;
      return;
    }
    const w=video.videoWidth,h=video.videoHeight;
    if(!w || !h) return;
    const width=Math.min(1920,Math.round(stage.parentElement.clientWidth*devicePixelRatio));
    const height=Math.round(width*9/16);
    if(!width || !height)return;
    if(stage.width!==width || stage.height!==height){stage.width=width;stage.height=height;}
    const col=width/hands.length;
    boxes=[];
    for (const [j,k] of hands.entries()){
      const b=track[i+(p<i?-1:1)]?.[k];
      const u=b && Math.hypot(a[k][0]-b[0],a[k][1]-b[1])<110 && Math.abs(a[k][2]-b[2])<165 ? Math.abs(p-i):0;
      const [x,y,size]=a[k].map((val,n)=>(val+(u?(b[n]-val)*u:0))/1000);
      const fraction=Math.min(1,size*(hands.length===2?1.32:1)), sw=w*fraction/hands.length,sh=h*fraction;
      const sx=Math.max(0,Math.min(w-sw,w*x-sw/2)), sy=Math.max(0,Math.min(h-sh,h*y-sh/2));
      boxes.push([sx/w,sy/h,sw/w,sh/h]);
      ctx.drawImage(video,sx,sy,sw,sh,j*col,0,col,height);
    }
    if (hands.length===2){ctx.fillStyle='#ebf3ff';ctx.fillRect(col-1,0,2,height);}
    stage.hidden=false;
    label.textContent=mode==='both'?'右手 · 拨弦　｜　左手 · 按弦':mode==='left'?'左手 · 按弦':'右手 · 拨弦';
  }
  function set(value){mode=value;select.value=mode;render(true);}
  return {render,set,crops:()=>stage.hidden?[]:boxes};
};
