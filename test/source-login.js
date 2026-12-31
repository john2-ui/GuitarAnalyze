const $=id=>document.getElementById(id);
$('source').click();
const mode=$('sourceMode').value;
const canceled=await window.webkit.messageHandlers.videoSource.postMessage({action:'login'});
if(canceled || $('sourceMode').value!==mode || onlinePicture.status().state!=='idle')throw Error('cancel login');
return 'canceled without changing the source';
