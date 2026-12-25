const assert=require('node:assert/strict');
const {chromium}=require('playwright'),fs=require('fs');
const read=f=>fs.readFileSync((process.env.LT_TEST_ASSETS||'android/mobile/src/main/assets/lingtube')+'/'+f,'utf8');
function setup(n){
 const queue=Array.from({length:n},(_,i)=>({id:String(i+1).padStart(11,'0'),title:"Song "+i+" remix collection 2026 test a longer title",author:"Artist "+i,duration:'4:37'}));
 const state={queue,original:queue,synced:Date.now(),last:queue[0]};
 let session={...queue[0],token:'test',phase:'ready',nativeSession:true,paused:false,codec:'Opus',sequence:1,duration:277000,ms:3000};
 const attach=Element.prototype.attachShadow;
 Element.prototype.attachShadow=function(){let r=attach.call(this,{mode:'open'});window.root=r;return r};
 window.stats={payloads:[],anim:0,rows:0,images:0};
 window.browser={storage:{local:{get:async()=>state,set:async patch=>{if(patch.queue)stats.payloads.push(JSON.stringify(patch).length)}}},runtime:{sendNativeMessage:async(n,s)=>{const v=JSON.parse(s.slice(6));if(v.op==='layout')return JSON.stringify({split:window.testSplit});if(v.op==='start')session={...v,phase:'ready',nativeSession:true,sequence:session.sequence+1,codec:'Opus',duration:277000};return JSON.stringify(session)}}};
 const orig=Element.prototype.animate;
 Element.prototype.animate=function(...args){stats.anim++;return orig.apply(this,args)};
 const create=document.createElement.bind(document);
 document.createElement=function(t,...a){if(t==='img')stats.images++;if(t==='div')stats.rows++;return create(t,...a)};

}
(async()=>{
const browser=await chromium.launch({channel:'msedge',headless:true});try{
const img='<svg xmlns="http://www.w3.org/2000/svg" width="543" height="306"><rect width="543" height="306" fill="#097e8a"/></svg>';
for(const [width,height,n] of [[1280,720,100],[620,720,100]]){
 const page=await browser.newPage({viewport:{width,height},isMobile:true});page.setDefaultTimeout(5000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const scripts=JSON.parse(read('manifest.json')).content_scripts[0].js.map(read).join('\n');
 await page.addInitScript({content:'('+setup.toString()+')('+n+');\n'+scripts});
 let nav=0;await page.route('**/*',async r=>{if(r.request().isNavigationRequest())nav++;if(r.request().url().includes('/00000000002/')&&r.request().url().includes('hqdefault'))await new Promise(ok=>setTimeout(ok,1600));return r.request().isNavigationRequest()?r.fulfill({contentType:'text/html',body:'<html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+read('stage.css')+'</style></head><body></body></html>'}):r.fulfill({contentType:'image/svg+xml',headers:{'Access-Control-Allow-Origin':'*'},body:img})});
 await page.goto('https://m.youtube.com/');await page.waitForFunction(()=>window.root?.querySelector('#photo')?.naturalWidth>0);
 await page.waitForTimeout(780);
 const data=await page.evaluate(async()=>{
 const $=id=>root.getElementById(id);
 const result={width:innerWidth,initialRows:$('rows').querySelectorAll('.row').length,shownRows:[...$('rows').querySelectorAll('.row')].filter(el=>el.getBoundingClientRect().y<innerHeight&&el.getBoundingClientRect().bottom>0).length};
 window.stats={payloads:[],anim:0,rows:0,images:0};
 $('next').click();const dom=$('rows').querySelectorAll('*').length;const start=performance.now();let points=[];for(const t of [150,380,670,1150,1870,2400]){await new Promise(r=>setTimeout(r,Math.max(0,t-(performance.now()-start))));let vals=['prior','photo','skyA','skyB','shutter'].map(id=>$(id).hidden?'hidden':Math.round(Number(getComputedStyle($(id)).opacity)*100));points.push([Math.round(performance.now()-start),...vals]);}result.points=points;
 return {...result,dom,...stats,loaded:$('photo').naturalWidth,title:$('title').textContent.slice(0,10)};
 });
 console.log(n,nav,JSON.stringify(data));
 assert.equal(nav,1);
 assert.equal(data.payloads.length,0);
 assert.ok(data.images<=1&&data.initialRows<=14&&data.dom<105);
 assert.ok(data.points.every(p=>p[2]===100&&p[3]===100&&p[4]===100));
 assert.match(data.title,/Song 1 /);
 assert.equal(data.anim,width>760?4:1);
 await page.locator('#photo[src*="00000000002"]').waitFor();
 if(width>760){
   await page.locator('aside').evaluate(el=>el.scrollTop=el.scrollHeight);
   const last=page.locator('.item').filter({hasText:'Song 99 '});
   await last.waitFor();await last.click();
   await page.locator('#title').filter({hasText:'Song 99 '}).waitFor();
   await page.waitForTimeout(520);
   await page.evaluate(()=>window.testSplit=true);
   await page.setViewportSize({width:1010,height});
   await page.locator('#frame.split').waitFor();
   await page.evaluate(()=>{stats.anim=0;root.getElementById('next').click()});
   await page.locator('#photo[src*="00000000001"]').waitFor();
   assert.equal(await page.evaluate(()=>stats.anim),1);
   assert.equal(nav,1);
 }
 assert.deepEqual(errors,[]);
 await page.close();
}
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});