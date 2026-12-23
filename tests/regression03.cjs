const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const read=file=>fs.readFileSync('android/mobile/src/main/assets/lingtube/'+file,'utf8');
const manifest=JSON.parse(read('manifest.json'));
const LT=vm.runInNewContext(read('parse.js')+';LT',{URL});
const id='C2-5JlnpOMA', share='https://youtu.be/'+id+'?si=N8AAAZMctFy-wDY8';
for(const raw of [share,'['+share+']('+share+')','Chia sẻ '+share,'youtu.be/'+id]){
  assert.equal(LT.link(raw).key,id);
  assert.equal(LT.link(raw).kind,'video');
}
for(const s of ['https://music.youtube.com/playlist?list=PLhelloWorld123&si=xyz','https://m.youtube.com/watch?v='+id+'&amp;list=PLhelloWorld123',share+'&list=PLhelloWorld123']){
  assert.equal(LT.link(s).kind,'playlist');assert.equal(LT.link(s).key,'PLhelloWorld123');
}
assert.equal(LT.link('https://wrong.invalid/?next=https://youtu.be/'+id),undefined);
const first={videoId:id,title:{runs:[{text:'Bản thử "A"'}]}};
const sample={contents:[{videoWithContextRenderer:first},{playlistVideoRenderer:{videoId:'0123456789a',title:{simpleText:'Bài hai'}}}]};
const json=JSON.stringify(sample);
const escaped=json.replaceAll('\\','\\\\').replaceAll('"','\\x22').replaceAll('{','\\x7b');
for(const html of ['var ytInitialData = \''+escaped+'\';','window["ytInitialData"] = '+json,'ytInitialData = JSON.parse('+JSON.stringify(json)+');']){
  for(const kind of ['search','playlist'])assert.equal(LT.htmlResult(html,kind).rows.length,2);
}
let listener;
const bridge={URL,AbortController,setTimeout,clearTimeout,browser:{runtime:{id:'lt',onMessage:{addListener(fn){listener=fn}}}},fetch:async url=>({ok:true,url,text:async()=>url.includes('fallback')?'':url.startsWith('https://m.')?'<!doctype html>':'var ytInitialData = \''+escaped+'\';'})};
vm.runInNewContext(manifest.background.scripts.map(read).join('\n'),bridge);
const bytes=Buffer.alloc(44+8000*20,128);
bytes.write('RIFF');bytes.writeUInt32LE(bytes.length-8,4);bytes.write('WAVEfmt ',8);bytes.writeUInt32LE(16,16);bytes.writeUInt16LE(1,20);bytes.writeUInt16LE(1,22);
bytes.writeUInt32LE(8000,24);bytes.writeUInt32LE(8000,28);bytes.writeUInt16LE(1,32);bytes.writeUInt16LE(8,34);
bytes.write('data',36);bytes.writeUInt32LE(bytes.length-44,40);
(async()=>{
 const b=await chromium.launch({channel:'msedge',headless:true,args:['--autoplay-policy=no-user-gesture-required']});
 try{
  const p=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  p.setDefaultTimeout(10000);
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.exposeFunction('bridge',req=>listener(req,{id:'lt'}));
  await p.route('**/*',r=>{
    if(!r.request().isNavigationRequest())return r.abort();
    const u=new URL(r.request().url());
    let body='<html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Bản phát - YouTube</title></head><body>';
    if(u.searchParams.has('auth'))body+='<script type="application/json">{"LOGGED_IN":'+(u.searchParams.get('auth')==='yes')+'}</script>';
    if(u.pathname==='/watch')body+='<div id="movie_player"><video></video></div><script>setTimeout(()=>{const v=document.querySelector("video"); v.src="data:audio/wav;base64,'+bytes.toString("base64")+'"},700)</script>';
    if(u.pathname==='/results'||u.pathname==='/playlist')body+='<script>setTimeout(()=>document.body.insertAdjacentHTML("beforeend",\'<a href="/watch?v=abcdefghijk">Kết quả trực tiếp</a>\'),350)</script>';
    return r.fulfill({contentType:'text/html; charset=utf-8',body:body+'</body></html>'});
  });
  await p.addInitScript({content:"window.browser={storage:{local:{get:async()=>JSON.parse(localStorage.getItem('s')||'{}'),set:async patch=>localStorage.setItem('s',JSON.stringify({...JSON.parse(localStorage.getItem('s')||'{}'),...patch}))}},runtime:{sendMessage:req=>bridge(req)}}; const attach=Element.prototype.attachShadow;Element.prototype.attachShadow=function(){return attach.call(this,{mode:'open'})};\n"+manifest.content_scripts[0].js.map(read).join('\n')});
  const visit=path=>p.goto('https://m.youtube.com/'+path);
  const button=text=>p.getByText(text,{exact:true});
  const playing=()=>p.waitForFunction(()=>{const v=document.querySelector('video');return !!v&&!v.paused&&v.currentTime>.05});
  const enter=async value=>{await p.fill('#query',value);await p.press('#query','Enter')};
  await visit('');
  for(const key of ['#next','#prev']){await p.click(key);assert(!await p.isVisible('#query'))}
  await p.click('#libraryBtn');await enter(share);await button('Phát ngay').click();
  await playing();
  console.log('PASS single link, delayed real HTML media');
  await p.click('#next');assert(!await p.isVisible('#query'));
  await p.click('#heart');await p.click('#play');await p.evaluate(()=>{document.querySelector('video').currentTime=8});
  await p.click('#libraryBtn');await button('Yêu thích · 1').click();await p.locator('#rows .item').first().click();
  await playing();assert(await p.evaluate(()=>document.querySelector('video').currentTime<4));
  await visit('');await p.click('#libraryBtn');await button('Yêu thích · 1').click();await p.locator('#rows .item').first().click();await playing();
  console.log('PASS replay favorite from same track and after reopening');
  await visit('?auth=yes');await p.locator('#google.connected').filter({hasText:'Đã kết nối'}).waitFor();await p.click('#google');
  assert(!await button('Đăng nhập trên YouTube').count());
  await visit('?auth=no');await p.click('#google');await button('Đăng nhập trên YouTube').waitFor();
  console.log('PASS account state');
  await visit('');await p.click('#searchBtn');await enter('thử tìm');await button('Bài hai').click();await playing();
  await p.click('#prev');await p.waitForURL('**/watch?v='+id+'*');await playing();
  await p.click('#next');await p.waitForURL('**/watch?v=0123456789a*');await playing();
  console.log('PASS search fallback, previous and next');
  await visit('#ltshare='+encodeURIComponent(share+'&list=PLhelloWorld123'));
  await button('Ghim danh sách').click();await button('Playlist PLhelloWorld123').waitFor();
  console.log('PASS shared playlist');
  await visit('');
  for(let i=0;i<2;i++){
    await p.click('#libraryBtn');
    await visit('#ltshare='+encodeURIComponent(share));
    await button('Phát ngay').waitFor();
    assert.equal(new URL(p.url()).hash,'');
    await p.click('#close');
  }
  await visit('#ltshare='+encodeURIComponent(share+'&list=PLsecondList123'));
  await button('Ghim danh sách').waitFor();
  console.log('PASS repeated shares to a running app');
  await visit('');await p.click('#searchBtn');await enter('fallback');
  await p.locator('#rows .item').filter({hasText:'Kết quả trực tiếp'}).waitFor();
  await visit('');await p.click('#libraryBtn');await enter('https://www.youtube.com/playlist?list=PLfallback12345');
  await button('Ghim danh sách').waitFor();
  console.log('PASS dynamic DOM after both background requests return empty');
  assert.deepEqual(errors,[]);
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
