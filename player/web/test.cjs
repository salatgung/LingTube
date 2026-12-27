const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('assert');
const base=path.resolve(__dirname,'../mobile/src/main/assets/lingtube');
(async()=>{
 const b=await chromium.launch({channel:'msedge',headless:true});
 try{
 const p=await b.newPage({viewport:{width:370,height:580},isMobile:true});
 const errors=[];p.on('pageerror',e=>{console.log('ERROR',e.stack);errors.push(e)});
 p.setDefaultTimeout(3500);
 await p.route('**/*',r=>{
   const url=new URL(r.request().url());
   if(url.host==='appassets.androidplatform.net')return r.fulfill({path:path.join(base,path.basename(url.pathname))});
   if(url.host==='m.youtube.com')return r.fulfill({contentType:'text/html',body:'<html><body><script>window.ytcfg={"LOGGED_IN":true}</script><a href="/playlist?list=PL1234567890">Nhạc của tôi</a><div id="movie_player"><video class="html5-main-video"></video></div></body></html>'});
   if(process.env.LT_ART&&url.host==='i.ytimg.com'){
     const ext=url.pathname.includes('abcdefghijk')?'vTJdVE_gjI0':'n6Pnzi6r9NU';
     return r.fulfill({path:path.join(process.env.LT_ART,ext+'.jpg'),headers:{'Access-Control-Allow-Origin':'*'}})
   }
   return r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="640" height="360" fill="#8ad"/></svg>'});
 });
 await p.addInitScript(()=>{
   const attach=Element.prototype.attachShadow;Element.prototype.attachShadow=function(){return attach.call(this,{mode:'open'})};
   window.animations=[];
   const animate=Element.prototype.animate;
   Element.prototype.animate=function(frames,options){window.animations.push([this.id,options.duration]);return animate.call(this,frames,options)};
   window.trace=[];window.tracks=[{id:'abcdefghijk',title:'Áng mây buồn · Tiếng Việt',author:'Ca sĩ',duration:'4:23'},{id:'ABCDEFGHIJK',title:'Bài kế tiếp',author:'Nhạc',duration:'3:01'}];
   window.onload=()=>{
     const c=new MessageChannel();let audio=null;
     window.fire=(event,value)=>c.port1.postMessage(JSON.stringify({event,value}));
     c.port1.onmessage=e=>{
       const q=JSON.parse(e.data),{id,op,body}=q;trace.push(q);
       let value={};
       if(op==='restore')value={online:false,queue:tracks,last:tracks[0],pins:{local_0:{id:'local_0',local:true,title:'Đã ghim',rows:tracks}}};
       if(op==='audio'){
         if(body.op==='layout')value={split:innerHeight<=760,version:'0.9.5',build:18,arch:'ARM32'};
         if(body.op==='start')audio={...body,nativeSession:true,phase:'waiting'};
         if(body.op==='stop')audio=null;
         if(audio&&body.op==='pause')Object.assign(audio,{paused:true,phase:'expired'});
         if(audio&&body.op==='resume')Object.assign(audio,{paused:false,phase:'ready'});
         if(audio&&body.op!=='layout')value=audio;
       }
       if(op==='watch')fire('quality',{key:body.key,level:'HD'});
       if(op==='quality')fire('quality',{key:body.key,level:'SD'});
       if(op==='read')value=body.kind==='library'?{rows:[{list:true,id:'PL1234567890',title:'Nhạc của tôi'}]}:{rows:tracks};
       if(id)c.port1.postMessage(JSON.stringify({id,value}));
     };
     window.postMessage('lt-init','*',[c.port2]);
   };
 });
 await p.goto('https://appassets.androidplatform.net/assets/lingtube/index.html');
 const el=s=>p.locator(s),click=async s=>el(s).first().click();
 await p.waitForFunction(()=>trace.some(e=>e.op==='ready'));
 for(const [width,height] of [[320,500],[370,580],[420,680],[440,720],[390,845],[900,500]]){
   await p.setViewportSize({width,height});await p.waitForTimeout(235);
   const bounds=await el('#frame').evaluate(f=>{
     const r=s=>f.querySelector(s).getBoundingClientRect(),player=f.querySelector('#player');
     return [r('#cover').top-r('header').bottom,r('#cover').width,r('#cover').height,r('nav').bottom,player.scrollHeight-player.clientHeight].map(Math.round);
   });
   console.log(width,height,bounds);
   if(width<500&&height<760)assert(bounds[0]>=21&&bounds[3]<=height+1);
 }
 await p.setViewportSize({width:370,height:580});await p.waitForTimeout(300);
 await p.evaluate(()=>fire('ping',{id:77}.id));await p.waitForFunction(()=>trace.some(m=>m.op==='pong'&&m.body.id===77));
 const color=async()=>el('.buttons button:not(#play) svg').evaluateAll(icons=>icons.map(i=>getComputedStyle(i).fill));
 assert.deepStrictEqual(await color(),['rgb(0, 0, 0)','rgb(0, 0, 0)']);
 assert.equal(await el('#eq').getAttribute('aria-pressed'),'true');
 await click('#eq');await p.waitForFunction(()=>trace.some(e=>e.op==='eq'&&!e.body.enabled));
 await click('#eq');await p.waitForFunction(()=>trace.some(e=>e.op==='eq'&&e.body.enabled));
 await click('#settingsBtn');assert(await el('#effects').isChecked());
 await click('#effects');await p.waitForFunction(()=>trace.some(e=>e.op==='save'&&e.body.effects===false));
 await click('#effects');await p.waitForFunction(()=>trace.some(e=>e.op==='save'&&e.body.effects===true));
 assert((await el('#versionText').textContent()).includes('0.9.5'));await click('#versionText');
 await p.waitForFunction(()=>trace.some(q=>q.op==='audioHistory'));await click('#close');
 await click('#libraryBtn');await click('#rows .item');await click('#rows .item');await p.waitForTimeout(160);
 assert((await el('#artist').textContent()).includes('chờ'));
 await click('#play');await click('#play');await click('#heart');await click('#next');await p.waitForTimeout(80);
 assert((await el('#title').textContent()).includes('Bài kế'));
 await p.waitForFunction(()=>animations.some(a=>a[0]==='prior'&&a[1]===200));
 await click('#settingsBtn'); await click('#effects');await click('#close');
 const count=await p.evaluate(()=>animations.length);
 await click('#prev');await p.waitForTimeout(350);await click('#next');await p.waitForTimeout(350);
 assert.equal(await p.evaluate(()=>animations.length),count);
 if(process.env.LT_SCREEN)await p.screenshot({path:process.env.LT_SCREEN});
 await click('#video');await p.waitForFunction(()=>trace.some(m=>m.op==='watch'));
 let watch=await p.evaluate(()=>trace.findLast(m=>m.op==='watch').body);
 const palette=async()=>el('#frame').evaluate(f=>{
    const color=(s,k='color')=>getComputedStyle(f.querySelector(s))[k];
    return [color('#prev svg','fill'),color('#next svg','fill'),color('#play','backgroundColor'),color('#eq span','backgroundColor'),color('#qual'),color('#video'),color('#progress','color')];
 });
 async function hardware(op,value=0){
   const before=await p.evaluate(()=>trace.filter(m=>m.op==='watch').length);
   await p.evaluate(cmd=>fire('transport',cmd),{op,value,key:watch.key});
   await p.waitForFunction(n=>trace.filter(m=>m.op==='watch').length>n,before);
   watch=await p.evaluate(()=>trace.findLast(m=>m.op==='watch').body);
   await p.waitForTimeout(300);
   assert.equal(await p.evaluate(()=>trace.filter(m=>m.op==='watch').length),before+1);
 }
 await el('#qual:enabled').waitFor();
 assert.equal(await el('#qual').textContent(),'HD');
 await click('#qual');await p.waitForFunction(()=>trace.some(m=>m.op==='quality'));
 await p.waitForTimeout(60);
 assert.equal(await el('#qual').textContent(),'SD');
 await p.evaluate(()=>fire('quality',{key:-12,level:'Auto'}));
 assert.equal(await el('#qual').textContent(),'SD');
 for(const [width,height] of [[320,500],[360,560],[393,800],[900,500],[370,580]]){
   await p.setViewportSize({width,height});await p.waitForTimeout(250);
   const check=await el('#frame').evaluate(f=>{
     const r=id=>f.querySelector(id).getBoundingClientRect();
     return r('#qual').bottom<=r('#cover').top&&r('#qual').left>=r('#google').right&&r('#qual').right<=r('#shuffle').left&&r('#qual').width>=44;
   });
   assert(check,'quality placement '+width);
 }
 const white='rgb(255, 255, 255)',black='rgb(0, 0, 0)';
 const swatch=await palette();assert(swatch.every(s=>s===black),JSON.stringify(swatch));
 if(process.env.LT_SCREEN)await p.screenshot({path:process.env.LT_SCREEN+'.light.png'});
 await hardware('next');assert.equal(watch.id,'abcdefghijk');assert.deepStrictEqual(await palette(),swatch);
 await click('#themeBtn');const night=await palette();assert(night.every(s=>s===white),JSON.stringify(night));
 await hardware('prev');assert.equal(watch.id,'ABCDEFGHIJK');assert.deepStrictEqual(await palette(),night);
 if(process.env.LT_SCREEN)await p.screenshot({path:process.env.LT_SCREEN+'.dark.png'});
 await hardware('item',0);assert.equal(watch.id,'abcdefghijk');
 await click('#themeBtn');
 await p.evaluate(key=>fire('transport',{op:'pause',key}),watch.key);
 await p.waitForFunction(()=>trace.some(m=>m.op==='control'&&m.body.action==='pause'));
 await p.evaluate(key=>fire('transport',{op:'play',key}),watch.key);
 await p.waitForFunction(()=>trace.some(m=>m.op==='control'&&m.body.action==='play'));
 const web=await p.evaluate(()=>trace.findLast(m=>m.body?.op==='web'&&m.body.ids)?.body);
 assert(web.ids.length===2&&web.names[0]===tracksName());
 function tracksName(){return 'Áng mây buồn · Tiếng Việt'}
 console.log('PASS fixed palette on two songs and two themes, HD/SD above video, controller next/prev/jump/pause/play and queue labels');
 assert(watch.video);
 await p.evaluate(w=>fire('media',{key:w.key,nativeVideo:true,at:42,duration:181,readyState:4,videoWidth:1920,videoHeight:1080}),watch);
 await p.waitForFunction(()=>trace.some(m=>m.body?.op==='web'&&m.body.ms===42000));
 assert((await el('#streamInfo').textContent()).includes('1920'));
 await p.evaluate(()=>fire('zoom',true));
 await p.waitForFunction(()=>trace.findLast(m=>m.op==='box').body.large);
 await p.evaluate(k=>{fire('zoom',true);fire('transport',{op:'seek',value:52000,key:k})},watch.key);
 await p.waitForFunction(()=>trace.some(m=>m.op==='control'&&m.body.action==='seek'&&m.body.sec===52));
 assert(await p.evaluate(()=>trace.findLast(m=>m.op==='box').body.large));
 await p.evaluate(k=>fire('transport',{op:'seek',value:42000,key:k}),watch.key);
 await p.evaluate(()=>fire('back',true));
 await p.waitForFunction(()=>!trace.findLast(m=>m.op==='box').body.large);
 console.log("PASS fullscreen explicit exit, repeat expand, seek and Back");
 await p.evaluate(()=>window.statsAt=trace.length);
 for(let i=1;i<=14;i++){await p.setViewportSize({width:370+i*35,height:580});await p.waitForTimeout(22)}
 await p.waitForTimeout(370);
 const stats=await p.evaluate(()=>trace.slice(statsAt).filter(e=>['box','watch','control','stopWeb'].includes(e.op)).map(e=>e.op));
 console.log('14-step window resize',stats);
 assert.deepStrictEqual(stats,['box']);
 await p.setViewportSize({width:370,height:580});await p.waitForTimeout(350);
 await p.evaluate(w=>fire('media',{key:w.key,nativeVideo:false}),watch);
 await el('#eq:disabled').waitFor();
 await p.evaluate(key=>fire('quality',{key,level:'Auto'}),watch.key);
 await el('#qual:disabled').waitFor();assert.equal(await el('#qual').textContent(),'Auto');
 await p.evaluate(w=>{fire('media',{key:w.key,at:42,duration:181,paused:false,readyState:4});fire('zoom',true)},watch);
 await p.waitForFunction(()=>trace.findLast(m=>m.op==='box').body.large);
 const rect=await p.evaluate(()=>trace.findLast(m=>m.op==='box').body);
 assert(rect.height>=579&&rect.width>=369);await p.evaluate(()=>fire('zoom',false));await click('#video');
 await p.waitForFunction(()=>trace.findLast(m=>m.body?.op==='start').body.ms===42000);
 assert(await el('#qual').isHidden());
 await p.evaluate(()=>{fire('resume',false);fire('network',true)});await p.waitForTimeout(200);await click('#google');
 await p.waitForFunction(()=>trace.some(m=>m.op==='open'&&m.body.path.includes('signin')));
 await p.evaluate(()=>{fire('account',true);fire('login',true)});
 await click('#rows .item');await el('#rows .item img').first().waitFor();
 await click('#close');await click('#searchBtn');await el('#query').fill('nhạc Việt');await el('#query').press('Enter');
 await el('#rows .item').first().waitFor();
 console.log('PASS settings, offline pins, play/pause, favorites, next, video zoom, 42s handoff, account, playlist and search');
 await p.evaluate(()=>fire('back',true));await p.waitForTimeout(100);
 await click('#themeBtn');assert(await el('#frame').evaluate(f=>f.classList.contains('dark')));
 assert.deepStrictEqual(await color(),['rgb(255, 255, 255)','rgb(255, 255, 255)']);
 console.log('PASS EQ on/off and unavailable state, theme colors, effects on/off, resize without replay');
 await click('#shuffle');await p.waitForTimeout(140);assert(await p.evaluate(()=>trace.some(m=>m.op==='save'&&m.body.shuffle===true)));
 await p.goto('https://m.youtube.com/watch?v=abcdefghijk');
 const exec=(name,body)=>p.evaluate(fs.readFileSync(path.join(base,name),'utf8').replace('INPUT',JSON.stringify(body)));
 const data=await exec('extract.js','library');assert(data.login&&data.rows[0].id==='PL1234567890');
 await p.evaluate(()=>{const v=document.querySelector('video');Object.defineProperties(v,{readyState:{value:4},duration:{value:181}})});
 const film=await exec('film.js',{id:'abcdefghijk',key:7,sec:42,seek:0,paused:true});
 assert(film.readyState===4&&film.key===7&&film.paused);assert(!errors.length);
 await p.evaluate(()=>{window.calls=0;document.querySelector('video').muted=true;document.querySelector('video').volume=0;document.querySelector('video').play=()=>{window.calls++;return Promise.reject('paused')}});
 for(let i=0;i<5;i++)await exec('film.js',{id:'abcdefghijk',key:7,sec:42,seek:0,paused:false,play:1});
 assert.equal(await p.evaluate(()=>calls),1);
 assert(await p.evaluate(()=>{const v=document.querySelector('video');return !v.muted&&v.volume===1}));
 await exec('film.js',{id:'abcdefghijk',key:7,sec:42,seek:0,paused:false,play:2});
 assert.equal(await p.evaluate(()=>calls),2);
 console.log('PASS isolated video and library DOM, retry only on explicit Play');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
