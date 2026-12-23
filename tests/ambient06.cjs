const fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const read=f=>fs.readFileSync('android/mobile/src/main/assets/lingtube/'+f,'utf8');
const scripts=JSON.parse(read('manifest.json')).content_scripts[0].js;
function init(){
 const titles=['Đi về nhà','Bước qua mùa cô đơn','Có chàng trai viết lên cây','Chuyện rằng','Chạy về khóc với anh','Chờ ngày nắng lên','Ảnh bìa lỗi'];
 const queue=titles.map((title,i)=>({id:'abcdefg'[i].repeat(11),title,author:['Đen, JustaTee','Vũ.','Phan Mạnh Quỳnh','Thịnh Suy','ERIK','Hà Anh Tuấn','Demo'][i],duration:'4:15'}));
 const state={queue,theme:{auto:false,dark:false}};
 window.browser={storage:{local:{get:async()=>state,set:async v=>Object.assign(state,v)}},runtime:{
  sendMessage:async()=>({rows:queue}),
  sendNativeMessage:async(name,raw)=>JSON.stringify({...JSON.parse(raw.slice(6)),phase:'ready',codec:'Opus',rate:160,duration:255000})
 }};
 const attach=Element.prototype.attachShadow;
 Element.prototype.attachShadow=function(){return attach.call(this,{mode:'open'})};
}
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 const errors=[];
 try{
 const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(5000);
 await p.route('**/*',r=>{
   if(r.request().isNavigationRequest())return r.fulfill({contentType:'text/html',body:'<html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+read('stage.css')+'</style></head><body><video></video></body></html>'});
   const key=r.request().url().match(/vi\/([a-g])/);
   if(!key||key[1]==='g')return r.abort();
   const file=r.request().url().split('/').pop();
   const max=file==='maxresdefault.jpg',sd=file==='sddefault.jpg';
   if(key[1]==='b'&&max)return r.abort();
   if(key[1]==='c'&&(max||sd))return r.fulfill({contentType:'image/svg+xml',headers:{'Access-Control-Allow-Origin':'*'},body:'<svg xmlns="http://www.w3.org/2000/svg" width="120" height="90"/>'});
   const size=max?'width="1280" height="720"':sd?'width="640" height="480"':'width="480" height="270"';
   const c=['#008492','#9f4310','#a0327b','#2849ad','#10774e','#2a2881']['abcdef'.indexOf(key[1])];
   return r.fulfill({contentType:'image/svg+xml',headers:{'Access-Control-Allow-Origin':'*'},body:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 270" '+size+'><defs><linearGradient id="k" x2="0" y2="1"><stop stop-color="'+c+'"/><stop offset="1" stop-color="#ffdeb6"/></linearGradient></defs><rect width="480" height="270" fill="url(#k)"/><circle cx="155" cy="141" r="30" fill="#fff5c5"/><path d="M0 192L60 137 190 189 335 139 415 94 480 105V270H0" fill="'+c+'"/><path d="M0 209L65 188 266 215 480 142V270H0" fill="#011d38" opacity=".5"/></svg>'});
 });
 await p.addInitScript({content:'('+init.toString()+')();\n'+scripts.map(read).join('\n')});
 await p.goto('https://m.youtube.com/');
 const click=id=>p.locator('#'+id).click();
 const art=async letter=>{await p.locator('#photo[src*="/vi/'+letter.repeat(11)+'/"]').waitFor();await p.waitForTimeout(800)};
 const color=()=>p.locator('#frame').evaluate(el=>el.style.getPropertyValue('--moon'));
 await click('searchBtn');await p.fill('#query','Đi');await p.press('#query','Enter');await p.locator('.item').first().click();
 await art('a');
 const cover=()=>p.locator('#photo').evaluate(el=>[el.src.split('/').pop(),el.naturalWidth]);
 assert.deepEqual(await cover(),['maxresdefault.jpg',1280]);const a=await color();assert.ok(a);
 assert.match(await p.innerText('#upnext'),/Bước qua mùa cô đơn/);
 assert.equal(await p.locator('#skyA,#skyB').evaluateAll(els=>els.map(el=>+getComputedStyle(el).opacity).reduce((a,b)=>a+b)),1);
 async function checkBackdrop(){
   const info=await p.locator('#frame').evaluate(root=>{
     const sky=root.querySelector('#sky'),layer=sky.querySelector('.soft');
     const end=root.querySelector('#title').getBoundingClientRect().bottom-root.getBoundingClientRect().top;
     const y=parseFloat(sky.style.getPropertyValue('--end-title'));
     return {delta:Math.abs(end-y),height:layer.offsetHeight,frame:root.offsetHeight,
       filter:getComputedStyle(layer).backdropFilter,mask:getComputedStyle(layer).maskImage,
       canvases:Array.from(sky.querySelectorAll('canvas'),c=>[c.width,c.height])};
   });
   assert.ok(info.delta<1,JSON.stringify(info));
   assert.equal(info.height,info.frame);
   assert.equal(info.filter,'blur(23px)');
   assert.match(info.mask,/linear-gradient/);
   assert.deepEqual(info.canvases,[[320,180],[320,180]]);
 }
 for(const [width,height] of [[390,844],[667,1200],[360,720],[320,640],[844,390],[1333,1200]]){
   await p.setViewportSize({width,height});await p.waitForTimeout(180);
   if(width===1333){await click('themeBtn');await p.locator('#frame.dark').waitFor();await p.waitForTimeout(400)}
   await checkBackdrop();
   const rect=await p.locator('#video').boundingBox();
   assert.ok(rect.y+rect.height<=height+1,JSON.stringify({width,height,rect}));
   if(width===667||width===1333||width===390)await p.screenshot({path:'.work/ambient-'+width+'.png'});
 }
 // Inspect the actual player at keyframes, without relying on frame rate.
 const controls=()=>p.locator('#frame').evaluate(el=>['prev','play','next','progress','heart'].map(id=>{
   const r=el.querySelector('#'+id).getBoundingClientRect();
   return [r.x,r.y,r.width,r.height];
 }));
 const fixed=await controls();
 async function checkWipe(action,letter,previous){
   await click(action);
   await p.locator('#photo[src*="/vi/'+letter.repeat(11)+'/"]').waitFor();
   const sample=await p.locator('#frame').evaluate((root,action)=>{
     const el=id=>root.querySelector('#'+id),style=id=>getComputedStyle(el(id));
     const effects=root.getAnimations({subtree:true}).filter(a=>a.effect.getTiming().duration===720);
     function at(t){
       for(const a of effects){a.pause();a.currentTime=t*720}
       const matrix=id=>new DOMMatrix(style(id).transform);
       return {old:+style('prior').opacity,caption:+style('caption').opacity,out:+style('outgoing').opacity,
         seam:+style('seam').opacity,skew:matrix('shutter').c,left:matrix('bladeL').e,right:matrix('bladeR').e,
         scale:matrix('bladeR').a};
     }
     const frames=[at(.2),at(.42),at(.8)];
     const result={frames,oldTitle:el('outgoing').firstElementChild.textContent,
       width:style('seam').width,hue:style('shutter').getPropertyValue('--h'),
       duration:el('shutter').getAnimations()[0].effect.getTiming().duration};
     for(const a of effects)a.finish();
     return result;
   },action);
   const [start,middle,end]=sample.frames;
   assert.equal(sample.duration,720);assert.equal(sample.width,'2px');
   assert.equal(sample.oldTitle,previous);
   assert.ok(sample.hue&&start.skew*(action==='prev'?1:-1)>0);
   assert.ok(start.left<0&&start.right>0&&start.old===1&&start.out>0&&start.caption===0);
   assert.ok(middle.left===0&&middle.right===0&&middle.seam>.7&&middle.out<.001&&middle.caption<.001,JSON.stringify(sample));
   assert.ok(end.scale>0&&end.scale<.5&&end.old===0&&end.caption===1);
   assert.deepEqual(await controls(),fixed);
   return sample.hue;
 }
 const forwardHue=await checkWipe('next','b','Đi về nhà');
 const reverseHue=await checkWipe('prev','a','Bước qua mùa cô đơn');
 assert.notEqual(forwardHue,reverseHue);
 console.log('PASS 720 ms shutter, direction, palette, seam, caption and transport');
 await click('next');await art('b');assert.deepEqual(await cover(),['sddefault.jpg',640]);assert.notEqual(a,await color());
 await click('next');await click('next');await click('prev');await art('c');await checkBackdrop();assert.deepEqual(await controls(),fixed);assert.deepEqual(await cover(),['hqdefault.jpg',480]);
 assert.equal(await p.locator('#prior').getAttribute('src'),null);
 await p.locator('.item').filter({hasText:'Ảnh bìa lỗi'}).first().click();
 await p.locator('#photo').waitFor({state:'hidden'});await p.waitForTimeout(800);
 assert.equal(await color(),'');assert.deepEqual(errors,[]);
 console.log('PASS ambient colors, day/night, queue, 6 viewports, rapid skips, release and broken artwork');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

