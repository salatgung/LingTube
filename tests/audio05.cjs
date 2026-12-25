const fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const file=n=>fs.readFileSync('android/mobile/src/main/assets/lingtube/'+n,'utf8');
const files=JSON.parse(file('manifest.json')).content_scripts[0].js;
const fake=()=>{
 const items=['aaaaaaaaaaa','bbbbbbbbbbb','ccccccccccc','ddddddddddd'].map((id,i)=>({id,title:'Song '+i,author:'Artist'}));
 const get=()=>JSON.parse(localStorage.getItem('lt')||'{}');
 window.calls=[];window.fail=false;let token;
 window.browser={
   storage:{local:{get:async()=>get(),set:async patch=>localStorage.setItem('lt',JSON.stringify({...get(),...patch}))}},
   runtime:{
     sendMessage:async()=>({rows:items}),
     sendNativeMessage:async(name,raw)=>{
       const q=JSON.parse(raw.slice(6));window.calls.push(q);
       if(q.op==='start')token=q.token;
       if(q.op==='stop'){if(q.token===token)token=null;return '{}'}
       if(q.token!==token)throw new Error('stale token');
       const phase=window.fail?'failed':window.ended?'ended':'ready';
       window.ended=false;
       const low=q.quality==='low',aac=q.quality==='aac';
       return JSON.stringify({...q,phase,codec:aac?'AAC':'Opus',rate:low?50:aac?128:160,duration:240000,title:'Song '+items.findIndex(t=>t.id===q.id)});
     }
   }
 };
 const attach=Element.prototype.attachShadow;
 Element.prototype.attachShadow=function(){return attach.call(this,{mode:'open'})};
};
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 const errors=[];
 try{
  const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  p.setDefaultTimeout(7500);p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>r.request().isNavigationRequest()?r.fulfill({contentType:'text/html',body:'<html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+file('stage.css')+'</style></head><body><video></video></body></html>'}):r.abort());
  await p.addInitScript({content:'('+fake.toString()+')();\n'+files.map(file).join('\n')});
  await p.goto('https://m.youtube.com/');
  const click=selector=>p.locator(selector).click();
  const title=async t=>p.locator('#title').filter({hasText:t}).waitFor();
  const storage=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('lt')));
  const calls=()=>p.evaluate(()=>window.calls);
  await click('#searchBtn');await p.fill('#query','Song');await p.press('#query','Enter');
  await p.locator('.item').nth(1).click();
  await title('Song 1');assert.equal((await calls()).find(q=>q.op==='start').quality,'best');
  assert.match(await p.innerText('#artist'),/160 kbps/);
  await click('#shuffle');const q=(await storage()).queue.map(t=>t.id);
  assert.equal(new Set(q).size,4);assert.equal(q[0],'bbbbbbbbbbb');
  await click('#next');await title('Song '+(q[1][0].charCodeAt(0)-97));
  await click('#prev');await title('Song 1');
  await click('#shuffle');assert.deepEqual((await storage()).queue.map(t=>t.title),['Song 0','Song 1','Song 2','Song 3']);
  await p.evaluate(()=>window.ended=true);await title('Song 2');
  await click('#play');assert.equal((await calls()).at(-1).paused,true);
  await p.locator('#progress').evaluate(el=>{el.value=32;el.dispatchEvent(new Event('change'))});
  assert.equal((await calls()).at(-1).ms,32000);
  await click('#settingsBtn');await p.selectOption('#quality','aac');await p.locator('#streamInfo').filter({hasText:'128 kbps'}).waitFor();
  const last=(await calls()).filter(q=>q.op==='start').at(-1);
  assert.equal(last.ms,32000);assert.equal(last.paused,true);
  await click('#close');await click('#video');
  await p.waitForURL('**/watch?v=ccccccccccc&autoplay=0&t=32s');
  await p.locator('#video[aria-pressed=true]').waitFor();
  console.log('PASS automatic audio, next/previous, shuffle, end, pause, seek, codec and video handoff');
  await click('#video');await p.locator('#artist').filter({hasText:'128 kbps'}).waitFor();
  await p.evaluate(()=>window.fail=true);await click('#next');
  await p.waitForURL('**/watch?v=ddddddddddd&autoplay=1');
  await click('#settingsBtn');assert.match(await p.innerText('#streamInfo'),/dự phòng/);
  await p.evaluate(()=>window.fail=true);await p.selectOption('#engine','exo');
  await p.locator('#streamInfo').filter({hasText:'Không có luồng'}).waitFor();
  await p.evaluate(()=>window.fail=false);await p.selectOption('#quality','low');
  await p.locator('#streamInfo').filter({hasText:'50 kbps'}).waitFor();
  await p.selectOption('#engine','web');assert(await p.isDisabled('#quality'));
  assert.deepEqual(errors,[]);console.log('PASS automatic fallback, explicit ExoPlayer retry, low-data mode and GeckoView');
 } finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
