if (!window.nativeHeader) throw Error("native bootstrap missing");
const v=document.querySelector('video');
if(!v) throw Error('缺少 video 标签');
v.muted=true;
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function waitFor(test,desc){
  for(let i=0;i<100;i++){
    if(v.error)throw Error(v.error.message||'video error '+v.error.code);
    if(test())return;
    await sleep(35)
  }
  throw Error('timeout '+desc+' readyState='+v.readyState+' currentTime='+v.currentTime+' visibility='+document.visibilityState);
}
await waitFor(()=>Number.isFinite(v.duration)&&v.duration>30,"加载本地视频");
v.pause();
v.currentTime=23.35;
await waitFor(()=>!v.seeking&&Math.abs(v.currentTime-23.35)<0.08,'定位视频');
await v.play();
await waitFor(()=>v.currentTime>23.55,'播放视频');
v.pause();
const audio=new AudioContext();
await audio.resume();
const status=audio.state;
await audio.close();
if(status!=='running')throw Error('Web Audio 无法启动');
const saved=String(Date.now());
localStorage.setItem('local.xianpai.smoke',saved);
if(localStorage.getItem('local.xianpai.smoke')!==saved)throw Error('localStorage 读写失败');
const img=new Image();
img.src='./tabs/001.png';
await img.decode();
// Allow WebKit’s asynchronous local-storage transaction to settle before the test process exits.
await sleep(500);
if(window.__webErrors?.length)throw Error(window.__webErrors.join("; "));
return {width:innerWidth,height:innerHeight,videoDuration:v.duration,videoPosition:v.currentTime,videoWidth:v.videoWidth,scoreWidth:img.naturalWidth,webAudio:status,localStorage:true};
