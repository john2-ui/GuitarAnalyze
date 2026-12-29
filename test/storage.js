let saved=localStorage.getItem('local.xianpai.smoke');
if(!saved||Date.now()-Number(saved)>60000) throw Error('重启未读取到本地设置');
localStorage.removeItem('local.xianpai.smoke');
return {persistedAcrossLaunches:true};
