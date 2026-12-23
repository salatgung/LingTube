const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm');
const dir='android/mobile/src/main/assets/lingtube/';
const read=x=>fs.readFileSync(dir+x,'utf8');
const manifest=JSON.parse(read('manifest.json'));
const LT=vm.runInNewContext(read('parse.js')+';LT',{URL});
const data={contents:[{playlistVideoRenderer:{videoId:'aaaaaaaaaaa',title:{runs:[{text:'Song } A'}]}}},{lockupViewModel:{contentId:'bbbbbbbbbbb',contentType:'LOCKUP_CONTENT_TYPE_VIDEO',metadata:{lockupMetadataViewModel:{title:{content:'Song B'}}}}},{continuationItemRenderer:{}}]};
const source='var ytInitialData = '+JSON.stringify(data)+'; blah';
assert.equal(LT.parse(LT.initial(source),'playlist').rows.length,2);
assert.equal(LT.parse(LT.initial(source),'playlist').more,true);
assert.equal(LT.link('https://youtu.be/aaaaaaaaaaa?list=PLabc').key,'PLabc');
assert.equal(LT.link('https://malicious.example/?list=PL123'),undefined);
assert.equal(LT.link('https://youtube.com/@tenkenh/playlists').key,'@tenkenh');
assert.equal(LT.parse({contents:{gridPlaylistRenderer:{playlistId:'PLabcd',title:{simpleText:'ABC'}}}},'channel').rows[0].title,'ABC');
let listener;
const bg={URL,AbortController,setTimeout,clearTimeout,browser:{runtime:{id:'test',onMessage:{addListener(fn){listener=fn}}}},fetch:async url=>({ok:true,text:async()=>source})};
vm.runInNewContext(manifest.background.scripts.map(read).join('\n'),bg);
(async()=>{
 assert.equal((await listener({action:'read',kind:'playlist',key:'PLabc'},{id:'test'})).rows.length,2);
 const b=await chromium.launch({channel:'msedge',headless:true});
 const errors=[];
 try{
  const page=await b.newPage({isMobile:true,hasTouch:true});
  page.setDefaultTimeout(8000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>r.request().isNavigationRequest()?r.fulfill({contentType:'text/html',body:'<html><head><style>'+read('stage.css')+'</style><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0"><video style="width:100%"></video></body></html>'}):r.abort());
  const init=`
    window.browser={storage:{local:{
      get:async()=>({engine:'web',...JSON.parse(localStorage.getItem('store')||'{}')}),
      set:async patch=>localStorage.setItem('store',JSON.stringify({...await browser.storage.local.get(),...patch}))
    }},runtime:{sendNativeMessage:async (a,b)=>window.lastNative=b,sendMessage:async req=>({rows:[{id:'aaaaaaaaaaa',title:'Đi về nhà',author:'Đen, JustaTee'},{id:'bbbbbbbbbbb',title:'Bước qua mùa cô đơn',author:'Vũ.'}],title:'Đi đường'})}};
    const a=Element.prototype.attachShadow;
    Element.prototype.attachShadow=function(){return a.call(this,{mode:'open'})};
  `;
  await page.addInitScript({content:init+manifest.content_scripts[0].js.map(read).join('\n')});
  await page.goto('https://m.youtube.com/');
  const size=async(width,height)=>{await page.setViewportSize({width,height});await page.waitForTimeout(120)};
  await size(390,844);
  await page.click('#libraryBtn');await page.fill('#query','https://youtube.com/playlist?list=PLabcd');await page.press('#query','Enter');
  await page.getByText('Ghim danh sách',{exact:true}).click();
  await page.getByText('Đi đường',{exact:true}).click();
  await page.getByText('Đi về nhà',{exact:true}).click();
  await page.waitForURL('**/watch?v=aaaaaaaaaaa*');
  await page.waitForSelector('#player');
  for(const [w,h] of [[320,568],[390,844],[412,915],[568,320],[740,360],[844,390],[915,412],[667,1100],[1333,1100],[2000,1100]]){
    await size(w,h);
    const report=await page.evaluate(()=>{
      const shadow=document.documentElement.firstElementChild.shadowRoot||Array.from(document.documentElement.children).find(node=>node.shadowRoot).shadowRoot;
      const player=shadow.querySelector('#player'),nav=shadow.querySelector('nav');
      return {width:player.scrollWidth-player.clientWidth,overflow:Math.ceil(nav.getBoundingClientRect().bottom-innerHeight),wide:!!shadow.querySelector('aside').offsetWidth};
    });
    console.log(w,h,report);
    assert.equal(report.wide,w>=h);assert(report.width<=1);assert(report.overflow<=1);
    if([390,844].includes(w))await page.screenshot({path:'.work/online-'+w+'.png'});
  }
  await size(390,844);
  await page.click('#themeBtn');await page.click('#settingsBtn');await page.click('#auto');await page.click('#ubo');
  assert.equal(await page.evaluate(()=>window.lastNative),'blocker');
  await page.click('#close');
  await page.click('#shuffle');assert.equal(await page.getAttribute('#shuffle','aria-pressed'),'true');
  await page.evaluate(async()=>{
    const canvas=document.createElement('canvas');canvas.width=640;canvas.height=360;
    const ctx=canvas.getContext('2d');
    const v=document.querySelector('video');
    v.srcObject=canvas.captureStream(5);v.muted=true;v.playsInline=true;
    setInterval(()=>{ctx.fillStyle='#07846f';ctx.fillRect(0,0,640,360);ctx.fillStyle='white';ctx.font='28px sans-serif';ctx.fillText('LingTube • 16:9',204,180)},150);
    await v.play();
  });
  await page.click('#video');
  assert(await page.isVisible('video[data-lt-film]'));assert(!await page.isVisible('#return'));
  assert(await page.isVisible('#play'));
  const v=page.locator('video');
  await page.screenshot({path:'.work/inline.png'});
  const frame=await v.boundingBox(),cover=await page.locator('#cover').boundingBox();
  assert(Math.abs(frame.width-cover.width)<1&&Math.abs(frame.y-cover.y)<1);
  await page.click('#cover');
  await page.waitForTimeout(120);assert.equal((await v.boundingBox()).height,844);
  await size(844,390);assert.equal((await v.boundingBox()).width,844);
  await page.click('#cover');await page.click('#video');
  assert.equal(await page.locator('[data-lt-film]').count(),0);
  await size(390,844);
  await page.click('#next');
  await page.waitForURL('**/watch?v=bbbbbbbbbbb*');
  assert.equal(await page.getAttribute('#shuffle','aria-pressed'),'true');
  await page.click('#shuffle');assert.equal(await page.getAttribute('#shuffle','aria-pressed'),'false');
  const q=await page.evaluate(()=>JSON.parse(localStorage.getItem('store')).queue);
  assert.deepEqual(q.map(t=>t.id),['aaaaaaaaaaa','bbbbbbbbbbb']);
  await page.click('#heart');await page.click('#google');await page.getByText('Đọc playlist tài khoản').waitFor();
  await page.click('#close');await page.click('#libraryBtn');await page.getByText('Đi đường',{exact:true}).waitFor();
  assert.deepEqual(errors,[]);console.log('PASS');
 }finally{console.log(errors);await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
