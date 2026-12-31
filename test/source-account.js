// Synthetic account responses only. This suite never loads a remote page.
const $=id=>document.getElementById(id),click=id=>$(id).click(),wait=ms=>new Promise(r=>setTimeout(r,ms));
const badge=()=>$('biliStatus').dataset.state;
const check=(b,s)=>{if(!b)throw Error(s+' '+badge()+' '+JSON.stringify(window.__webErrors));};
const storageKey='xianpai.bili.verified';
let account='guest',height=1080,calls=0,signIns=0,resolveLate;
Object.defineProperty(document,'hidden',{value:false,configurable:true});
const bridge=window.webkit.messageHandlers.videoSource;
Object.defineProperty(bridge,'postMessage',{value:async request=>{
  switch(request.action){
    case 'resolve':return request.url;
    case 'account':
      calls++;
      if(account==='later')return new Promise(r=>{resolveLate=r;});
      return account;
    case 'login':signIns++;account='signed';return true;
    case 'logout':account='guest';return true;
    case 'sync':return {state:'standby',height,offered:1080};
    default:return true;
  }
}});
check(bridge===window.webkit.messageHandlers.videoSource,'bridge');
click('source');await wait(150);check(calls===0 && badge()==='idle','local privacy');
click('checkBili');await wait(100);check(badge()==='guest','guest');
click('biliLogin');await wait(150);
check(signIns===1 && badge()==='signed'&&localStorage.getItem(storageKey)==='1','login');
click('applySource');await wait(400);
check(!$('sources').open&&onlinePicture.status().height===1080,'online');
async function refresh(value){
  account=value;window.dispatchEvent(new Event('online'));await wait(140);
}
await refresh('unknown');
check(badge()==='unknown' && $('sourceNotice').hidden && localStorage.getItem(storageKey)==='1','network');
await refresh('guest');
check(badge()==='expired' && !$('sourceNotice').hidden && $('source').dataset.warning==='expired','expire');
check($('noticeSource').textContent==='重新扫码','action');
click('dismissNotice');await refresh('guest');
check($('sourceNotice').hidden && $('source').dataset.warning==='expired','repeat');
click('source');await wait(120);check($('biliLogin').textContent==='重新扫码','panel');
click('biliLogin');await wait(300);check(signIns===2&&badge()==='signed'&&!$('source').dataset.warning,'renewal');
click('sourceClose');height=360;onlinePicture.refresh();await wait(3450);
check(badge()==='signed' && $('source').dataset.warning==='low' && !$('sourceNotice').hidden && $('noticeText').textContent.includes('360P') && !$('noticeText').textContent.includes('失效'),'independent quality');
height=720;onlinePicture.refresh();await wait(250);
check(!$('source').dataset.warning&&$('sourceNotice').hidden,'recovered');
await refresh('guest');check(!$('sourceNotice').hidden,'new expiry');click('noticeSource');await wait(250);
check(signIns===3&&badge()==='signed'&&$('sources').open,'notification login');
await refresh('later');check(badge()==='checking','late');
click('biliLogout');click('biliLogout');await wait(250);
resolveLate('signed');await wait(120);
check(!localStorage.getItem(storageKey) && badge()==='guest' && !$('source').dataset.warning,'voluntary logout and stale');
check(!$('sourceForm').scrollWidth || $('sourceForm').scrollWidth<=$('sourceForm').clientWidth+1,'overflow');
check(!__webErrors.length,'errors');
await refresh('signed');await refresh('guest');
return ['account and warning checks OK',calls,innerWidth,innerHeight];
