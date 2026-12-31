const $=id=>document.getElementById(id);
$('source').click();
const status=await window.webkit.messageHandlers.videoSource.postMessage({action:'account'});
if(status!=='guest')throw Error('Expected a confirmed guest in temporary store, got '+status);
const mode=$('sourceMode').value;
const canceled=await window.webkit.messageHandlers.videoSource.postMessage({action:'login'});
if(canceled || $('sourceMode').value!==mode || onlinePicture.status().state!=='idle')throw Error('cancel login');
return 'canceled without changing the source';
