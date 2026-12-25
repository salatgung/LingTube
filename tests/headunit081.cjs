'use strict';
const {chromium}=require('playwright'),fs=require('node:fs'),assert=require('node:assert/strict');
const dir=process.env.LT_TEST_ASSETS||'android/mobile/src/main/assets/lingtube';
const read=name=>fs.readFileSync(dir+'/'+name,'utf8');
const scripts=JSON.parse(read('manifest.json')).content_scripts[0].js.map(read).join('\n');
function init(){
 const songs=['HỌA PHẬN ÁI LƯU - CA SĨ GIẤU MẶT COVER | NGƯỜI','Tình ca','Chuyến tàu'].map((t,i)=>({id:'abc'[i].repeat(11),title:t.normalize('NFD'),author:'Nhạc Việt'.normalize('NFD')}));
 const state={queue:songs,engine:'exo',last:songs[0]};
 const orig=Element.prototype.attachShadow;
 Element.prototype.attachShadow=function(){return window.ui=orig.call(this,{mode:'open'})};
 window.anim=0;
 const animation=Element.prototype.animate;
 Element.prototype.animate=function(...args){window.anim++;return animation.apply(this,args)};
 window.abi='ARM32';
 window.session={...songs[0],token:'song',nativeSession:true,phase:'ready',codec:'Opus',ms:195000,duration:254000,sequence:1,paused:false};
 window.browser={storage:{local:{get:async()=>state,set:async v=>Object.assign(state,v)}},runtime:{
  getURL:n=>'https://m.youtube.com/extension/'+n,
  sendNativeMessage:async(_,msg)=>{
   const op=JSON.parse(msg.slice(6));
   if(op.op==='layout')return JSON.stringify({version:'0.8.1',build:12,arch:window.abi,split:true});
   if(op.op==='start')session={...op,nativeSession:true,phase:'ready',sequence:session.sequence+1,ms:0,duration:231000,codec:'Opus'};
   return JSON.stringify(session);
  }
 }};
}
(async()=>{
 const b=await chromium.launch({channel:'msedge',headless:true});
 try{
  const p=await b.newPage({viewport:{width:400,height:640},isMobile:true,deviceScaleFactor:2});
  const errors=[],urls=[];let nav=0;
  p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(6500);
  await p.addInitScript({content:'('+init.toString()+')();\n'+scripts});
  await p.route('**/*',r=>{
   const url=r.request().url();
   if(r.request().isNavigationRequest()){nav++;return r.fulfill({contentType:'text/html',body:'<html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+read('stage.css')+'</style></head><body></body></html>'})}
   if(url.endsWith('Roboto.ttf'))return r.fulfill({path:dir+'/Roboto.ttf',contentType:'font/ttf'});
   urls.push(url);
   const c=url.includes('bbbb')?'#d8976c':'#085876';
   return r.fulfill({contentType:'image/svg+xml',headers:{'Access-Control-Allow-Origin':'*'},body:'<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><defs><linearGradient id="g"><stop stop-color="'+c+'"/><stop offset="1" stop-color="#a5c0c6"/></linearGradient></defs><rect width="640" height="360" fill="url(#g)"/></svg>'});
  });
  await p.goto('https://m.youtube.com/');
  await p.waitForFunction(()=>[...document.fonts].some(f=>f.family.includes('LingTube Roboto')&&f.status==='loaded'));
  await p.locator('#photo[src*="aaaaaaaaaaa"]').waitFor();
  const txt=id=>p.locator('#'+id).innerText();
  assert.equal(await txt('title'),'HỌA PHẬN ÁI LƯU - CA SĨ GIẤU MẶT COVER | NGƯỜI');
  assert.ok((await txt('artist')).startsWith('Nhạc Việt'));
  assert.equal(await txt('duration'),'4:14');
  for(const [width,height] of [[320,520],[360,580],[380,610],[400,640],[420,665],[432,690],[480,760],[360,640],[390,844],[640,400],[1024,600],[1280,720],[600,800],[720,1080],[800,480],[960,540],[844,390],[568,320],[375,667],[360,720]]){
   await p.setViewportSize({width,height});await p.waitForTimeout(180);
   const stats=await p.evaluate(()=>{
    const el=s=>ui.querySelector(s),r=s=>el(s).getBoundingClientRect();
    return {gap:Math.round(r('#cover').y-r('header').bottom),art:Math.round(r('#cover').height),
     titleGap:Math.round(r('#title').y-r('#cover').bottom),font:getComputedStyle(el('#title')).fontFamily,
     weights:['#title','#artist','#google','.bar','nav button'].map(s=>getComputedStyle(el(s)).fontWeight),
     overflow:el('#player').scrollHeight-el('#player').clientHeight,navBottom:Math.ceil(r('nav').bottom)};
   });
   console.log(width,height,stats.gap,stats.art,stats.titleGap,stats.overflow,stats.navBottom);
   assert.match(stats.font,/LingTube Roboto/);assert.deepEqual(stats.weights,['700','500','500','500','500']);
   if(width<height&&height>540)assert.ok(stats.gap>=16&&stats.gap<=20);
   assert.ok(stats.overflow<=1&&stats.navBottom<=height+1,JSON.stringify(stats));
  }
  await p.setViewportSize({width:400,height:640});await p.waitForTimeout(300);
  if(process.env.LT_CAPTURE)await p.screenshot({path:'.work/v081/split.png',scale:'css'});
  const top=()=>p.locator('#play').evaluate(el=>el.getBoundingClientRect().top);
  const baseline=await top();
  await p.evaluate(()=>Object.assign(session,{phase:'loading',duration:0,reconnecting:true}));
  await p.locator('#artist').filter({hasText:'Đang kết nối lại'}).waitFor();
  assert.equal(await txt('elapsed'),'3:15');assert.equal(await txt('duration'),'4:14');
  await p.evaluate(()=>Object.assign(session,{phase:'failed',paused:true}));
  await p.locator('#artist').filter({hasText:'Không có luồng'}).waitFor();
  assert.equal(await txt('duration'),'4:14');
  await p.click('#next');await p.locator('#photo[src*="bbbbbbbbbbb"]').waitFor();
  assert.ok(Math.abs(await top()-baseline)<1);
  assert.equal(await txt('duration'),'3:51');
  await p.evaluate(()=>Object.assign(session,{id:'ccccccccccc',ms:195000,title:'Chuyến tàu',phase:'loading',duration:0,reconnecting:true}));
  await p.locator('#artist').filter({hasText:'Đang kết nối lại'}).waitFor();
  assert.equal(await txt('duration'),'–:––');
  await p.click('#settingsBtn');
  assert.equal(await txt('versionText'),'Phiên bản 0.8.1 · ARM32 · Build 12');
  await p.evaluate(()=>{window.abi='ARM64';window.dispatchEvent(new Event('resize'))});
  await p.locator('#versionText').filter({hasText:'ARM64'}).waitFor();
  assert.equal(await p.evaluate(()=>anim),0);assert.equal(nav,1);
  assert.ok(!urls.some(x=>x.includes('maxresdefault')));
  assert.deepEqual(errors,[]);
  console.log('PASS split screen, bundled Roboto, NFC, recovery, duration, version and ABI');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
