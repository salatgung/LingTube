'use strict';
// The fake Android service lives outside each page, just like a foreground service.
const {chromium}=require('playwright'),fs=require('fs'),assert=require('node:assert/strict');
const read=n=>fs.readFileSync((process.env.LT_TEST_ASSETS||'android/mobile/src/main/assets/lingtube')+'/'+n,'utf8');
const scripts=JSON.parse(read('manifest.json')).content_scripts[0].js.map(read).join('\n');
const queue=['a','b','c'].map(x=>({id:x.repeat(11),author:'Demo',title:'Song '+x}));
function init(queue){
  const get=()=>JSON.parse(localStorage.getItem('state')||'{}');
  window.browser={storage:{local:{get:async()=>get(),set:async patch=>localStorage.setItem('state',JSON.stringify({...get(),...patch}))}},
    runtime:{sendNativeMessage:(n,msg)=>window.nativeCall(JSON.parse(msg.slice(6))),sendMessage:async()=>({rows:queue})}};
  const attach=Element.prototype.attachShadow;Element.prototype.attachShadow=function(){return attach.call(this,{mode:'open'})};
}
(async()=>{
 const b=await chromium.launch({channel:'msedge',headless:true});
 try{
  const p=await b.newPage({viewport:{width:390,height:808},isMobile:true});
  p.setDefaultTimeout(6500);
  const errors=[],calls=[];
  let service,web;
  p.on('pageerror',e=>errors.push(e.message));
  await p.exposeFunction('nativeCall',r=>{
    calls.push(r);
    if(r.op==='web'){web=r;return '{}'}
    if(r.op==='start')service={...r,nativeSession:true,phase:'ready',codec:'Opus',duration:254000,rate:160,sequence:1};
    if(r.op==='attach')return JSON.stringify(service||{});
    if(!service||r.token!==service.token)return '{"phase":"expired"}';
    if(r.op==='stop'){service=null;return '{}'}
    if(r.op==='queue')Object.assign(service,{ids:r.ids,shuffle:r.shuffle});
    if(['pause','resume'].includes(r.op))service.paused=r.op==='pause';
    if(r.op==='seek')service.ms=r.ms;
    return JSON.stringify(service);
  });
  await p.addInitScript({content:'('+init.toString()+')('+JSON.stringify(queue)+');\n'+scripts});
  await p.route('**/*',r=>r.request().isNavigationRequest()?r.fulfill({contentType:'text/html',body:'<html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+read('stage.css')+'</style></head><body><video></video></body></html>'}):r.abort());
  const title=t=>p.locator('#title').filter({hasText:t}).waitFor();
  await p.goto('https://m.youtube.com/');
  await p.click('#searchBtn');await p.fill('#query','Song');await p.press('#query','Enter');await p.locator('.item').first().click();
  await title('Song a');assert.deepEqual(service.ids,queue.map(x=>x.id));
  await p.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
  await p.waitForTimeout(100);
  assert.ok(service&&!service.paused);
  Object.assign(service,{...queue[1],ms:31000,sequence:2,historyIds:[queue[0].id]});
  await p.reload();await title('Song b');assert.equal(await p.innerText('#elapsed'),'0:31');
  assert.equal(calls.filter(x=>x.op==='start').length,1);
  Object.assign(service,{...queue[2],ms:5000,sequence:3,paused:true});
  await title('Song c');assert.equal(await p.getAttribute('#play','aria-label'),'Phát');
  await p.click('#shuffle');assert.equal(service.shuffle,true);
  await p.click('#video');await p.waitForURL('**/watch?v=ccccccccccc&autoplay=0&t=5s');
  await p.locator('#video[aria-pressed=true]').waitFor();
  assert.equal(service,null);
  await p.evaluate(()=>{
    const v=document.querySelector('video');
    Object.defineProperties(v,{paused:{value:false,configurable:true},currentTime:{value:37},duration:{value:254}});
    v.pause=()=>Object.defineProperty(v,'paused',{value:true,configurable:true});
    v.dispatchEvent(new Event('playing'));
  });
  await p.waitForTimeout(200);assert.equal(web.ms,37000);assert.equal(web.paused,false);
  service={...web,nativeSession:true,phase:'ready',sequence:1,fromVideo:true,ms:45200,paused:false,codec:'Opus',rate:160};
  await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  await p.locator('#video[aria-pressed=false]').waitFor();
  assert.equal(await p.innerText('#elapsed'),'0:45');
  assert.ok(await p.evaluate(()=>document.querySelector('video').paused));
  assert.equal(calls.filter(x=>x.op==='start').length,1);
  service={...service,phase:'expired',paused:true,ms:48000};
  await p.reload();await p.locator('#play[aria-label="Phát"]').waitFor();
  await p.click('#play');await p.waitForTimeout(100);
  assert.equal(calls.filter(x=>x.op==='start').at(-1).ms,48000);
  const nativeCopy={...service};
  let reloads=0;
  p.on('framenavigated',frame=>{if(frame===p.mainFrame())reloads++});
  service={...nativeCopy,phase:'failed',duration:0};
  await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  await p.locator('#streamInfo').filter({hasText:'GeckoView dự phòng'}).waitFor({state:'attached'});
  assert.equal(calls.filter(x=>x.op==='fallback').length,1);
  assert.equal(await p.innerText('#duration'),'4:14');
  service={...nativeCopy,phase:'failed',duration:0};
  await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  await p.locator('#artist').filter({hasText:'Không có luồng'}).waitFor();
  assert.equal(calls.filter(x=>x.op==='fallback').length,1);
  assert.equal(reloads,0);
  assert.deepEqual(errors,[]);
  console.log('PASS pagehide, reattach, media buttons, queue, video handoff, single player and saved position');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
