const $=id=>document.getElementById(id),ctl=window.onlinePicture,click=id=>$(id).click();
const wait=ms=>new Promise(r=>setTimeout(r,ms)),check=(b,s)=>{if(!b)throw Error(s+JSON.stringify(window.__webErrors))};
const bv='BV1Dt4y1c7tA',url='https://www.bilibili.com/video/'+bv+'/?p=1';
check(ctl.status().state==='idle','default network');
check(ctl.parse(bv)===url,'bare');
check(ctl.parse('【标题】 https://m.bilibili.com/video/'+bv+'?vd_source=drop&spm_id_from=drop&p=2&share_source=x')===url.replace('p=1','p=2'),'tracking');
check(ctl.parse('https://b23.tv/abc1234?foo')==='https://b23.tv/abc1234','short');
for(const address of ['https://bilibili.com.evil.invalid/video/'+bv,'https://user@www.bilibili.com/video/'+bv,
 'file:///video/'+bv,'javascript:alert(1)','https://b23.tv:8080/foo','https://www.bilibili.com/video/'+bv+'?p=0']){
 check(!ctl.parse(address),'invalid');
}
const src=$('source'),r=src.getBoundingClientRect();
check(src.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),'button hidden');
click('source');check($('sources').open,'no dialog');
$('sourceURL').value='https://example.org/video/'+bv;click('applySource');check(!$('sourceError').hidden,'invalid saved');
$('sourceURL').value=url+'&tracking=dont-save';$('sourceMode').value='local';click('lateSource');click('applySource');await wait(350);
check(!$('sources').open,'save');click('source');check($('sourceURL').value===url&&$('sourceOffset').value==='40','not sanitized');
click('clearSource');click('applySource');await wait(140);click('source');
check(!$('sourceURL').value && $('sourceMode').value==='local','clear');
click('sourceReset');check($('sourceMode').value==='auto'&&$('sourceURL').value,'reset');click('sourceClose');
check(!__webErrors.length,'errors');
return [innerWidth,innerHeight,ctl.status().state,'ok'];
