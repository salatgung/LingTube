'use strict';
(async function(){
  if(window.top!==window)return;
  if(!document.documentElement)await new Promise(resolve=>{
    const mo=new MutationObserver(()=>{if(document.documentElement){mo.disconnect();resolve()}});
    mo.observe(document,{childList:true});
  });
  const nfc=value=>String(value??'').normalize('NFC');
  // Load one local variable face for all weights. No remote font service or OS font needed.
  async function installTypeface(){
    if(!browser.runtime.getURL||!document.fonts)return;
    try{
      const url=browser.runtime.getURL('Roboto.ttf');
      const file=await fetch(url);
      if(!file.ok)throw Error('font');
      const face=new FontFace('LingTube Roboto',await file.arrayBuffer(),{weight:'100 900',style:'normal'});
      await face.load();
      document.fonts.add(face);
    }catch{
      console.warn('LingTube: bundled font unavailable');
    }
  }
  installTypeface();
  const host=document.createElement('div');
  const shadow=host.attachShadow({mode:'closed'});
  shadow.innerHTML=template;
  const $=id=>shadow.getElementById(id);
  const root=$('frame');
  shadow.querySelectorAll('[data-i]').forEach(b=>b.insertAdjacentHTML('afterbegin',icon(b.dataset.i)));
  document.documentElement.appendChild(host);
  const state={...await browser.storage.local.get(null)};
  const pins=state.pins||{},fav=Object.create(null);
  for(const [key,t] of Object.entries(state.fav||{})){
    const id=Page.fallbackId(t)||(LT.vid(key)?key:null);
    if(id)fav[id]={id,title:t?.title||'YouTube',author:t?.author||''};
  }
  const prefs={auto:false,dusk:'17:00',dawn:'06:00',dark:false,until:0,...state.theme};
  let queue=state.queue||[], source=state.source||'', panel='', operation=0, queueVersion=0;
  let lastId='',seenMedia=null, timer, seeking=false, lastPos=-1, playerStatus='', current=null;
  const url=()=>new URL(location.href);
  const audio=createAudio(fallback,updateAudio,queueInfo,id=>queue.find(t=>t.id===id)||
    (state.last?.id===id?state.last:{id,title:'YouTube',author:''}));
  const videoId=()=>audio.active?.id||Page.videoId();
  const media=()=>audio.active||Page.media(document);
  let engine=state.engine||'auto',quality=state.quality||'best';
  let fallbackId='',handoff=0;
  const useNative=()=>engine!=='web'&&typeof browser.runtime.sendNativeMessage==='function';
  const save=patch=>browser.storage.local.set(patch).catch(()=>{
    if(patch.queue===storedQueue)storedQueue=null;
    notice('Không lưu được thay đổi.');
  });
  const youtube='https://m.youtube.com';
  const wide=matchMedia('(min-width:535px) and (min-aspect-ratio:1/1)');
  const stage=createStage(root,$,wide);
  const ambience=createAmbient(root,$);
  let sizeTimer,layoutRevision=0;
  function setSplit(split){
    if(root.classList.toggle('split',split))ambience.settle();
  }
  const embedded=()=>screen.width>screen.height&&innerWidth<screen.width*.83;
  if(embedded())setSplit(true);
  async function layout(){
    const rev=++layoutRevision;
    const state=await audio.layout();
    if(rev!==layoutRevision)return;
    if(typeof state?.split==='boolean'||embedded())setSplit(!!state?.split||embedded());
    const version=state?.version||browser.runtime.getManifest?.().version;
    if(version)$('versionText').textContent=['Phiên bản '+version,state?.arch,state?.build?'Build '+state.build:''].filter(Boolean).join(' · ');
  }
  const initialLayout=layout();
  window.addEventListener('resize',()=>{clearTimeout(sizeTimer);sizeTimer=setTimeout(layout,150)});

  let direction=state.requested?.direction===-1?-1:1;
  let shuffle=!!state.shuffle,original=shuffle&&state.original||queue;
  let historyIds=state.historyIds||[],forwardIds=state.forwardIds||[];
  function queueInfo(){
    return {ids:queue.map(t=>t.id),shuffle,historyIds,forwardIds,direction};
  }
  // Do not keep the previous 0.7 queue, duplicate original and favorites alive.
  for(const key of ['queue','original','fav','historyIds','forwardIds'])delete state[key];
  let storedQueue=queue;
  function queueState(){
    storedQueue=queue;
    return {queue,source,shuffle,original:shuffle?original:null,historyIds,forwardIds};
  }
  function playbackState(){
    return storedQueue===queue?{source,shuffle,historyIds,forwardIds}:queueState();
  }
  function order(items,id){
    if(!shuffle)return items;
    const rest=items.filter(t=>t.id!==id);
    for(let i=rest.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));[rest[i],rest[j]]=[rest[j],rest[i]];
    }
    return items.filter(t=>t.id===id).concat(rest);
  }
  function updateList(items,id,keep=false){
    original=items;
    if(keep&&shuffle){
      const map=new Map(items.map(t=>[t.id,t]));
      queue=queue.map(t=>{const v=map.get(t.id);map.delete(t.id);return v}).filter(Boolean).concat([...map.values()]);
    }else{
      queue=order(items,id);historyIds=[];forwardIds=[];
    }
    queueVersion++;
    const playing=audio.active;
    if(playing)queueMicrotask(()=>{if(playing===audio.active)audio.syncQueue()});
  }
  $('shuffle').setAttribute('aria-pressed',String(shuffle));
  function engineNote(){
    $('quality').disabled=engine==='web';
    $('engineNote').textContent=engine==='web'?'YouTube tự chọn chất lượng.':engine==='auto'?
      'Ưu tiên ExoPlayer. Tự chuyển sang GeckoView khi không có luồng âm thanh riêng.':
      'Chỉ dùng ExoPlayer cho nhạc. Bật Video để xem bằng GeckoView.';
  }
  $('engine').value=engine;$('quality').value=quality;engineNote();
  $('engine').onchange=$('quality').onchange=()=>{
    engine=$('engine').value;quality=$('quality').value;engineNote();
    save({engine,quality});
    if(!current||!videoId()||stage.enabled){notice('Áp dụng cho lần phát nhạc tiếp theo.');return}
    const m=media();const ms=Math.round((m?.currentTime||0)*1000);
    const paused=!!m?.paused&&m?.phase!=='failed';
    if(useNative())startAudio(current,ms,paused);
    else if(audio.active)toWeb(current,ms,paused,false);
  };
  // Only carry time across engines for the same item.
  let timingId='',knownSeconds=0;
  function durationFor(track){
    if(!track)return 0;
    if(track.id===timingId&&knownSeconds>0)return knownSeconds;
    const value=String(track.duration||'').trim();
    if(!/^\d{1,4}(:[0-5]\d){1,2}$/.test(value))return 0;
    return value.split(':').reduce((total,n)=>total*60+Number(n),0);
  }
  function startAudio(t,ms,paused){
    handoff++;fallbackId='';clearRequest();
    stage.set(false);state.last=t;
    audio.start(t,quality,ms,paused,durationFor(t));
    save({...playbackState(),requested:null,last:t});
    refresh();
  }
  function updateAudio(a,s={}){
    if(a!==audio.active)return;
    const changed=current?.id!==a.id;
    if(s.nativeSession){
      if(stage.enabled||a.fromVideo&&pending){stage.set(false);clearRequest()}
      if(changed&&s.direction)direction=s.direction;
      if(Array.isArray(s.historyIds)&&Array.isArray(s.forwardIds)){
        historyIds=s.historyIds;forwardIds=s.forwardIds;
      }
      if(changed){
        state.last=a.track;
        queueVersion++;
        save({last:a.track,historyIds,forwardIds,requested:null});
      }
    }
    if(current&&current.id===a.id&&(current.title!==a.track.title||$('title').textContent!==nfc(a.track.title))){
      Object.assign(current,a.track);
      $('title').textContent=nfc(current.title);
      $('artist').textContent=nfc(current.author||'YouTube');
      if(fav[a.id])fav[a.id]={...current};
      save({last:current,...(fav[current.id]?{fav}:{})});
    }
    refresh();
  }
  function fallback(a){
    if(a!==audio.active)return;
    if(a.fromVideo||document.hidden){
      a.paused=true;stage.set(false);clearRequest();
      refresh();
      if(!document.hidden)notice('Không có luồng phát nền. Bấm Video để tiếp tục từ vị trí đã lưu.');
      return;
    }
    if(engine==='exo'){
      a.paused=true;
      notice('ExoPlayer chưa phát được. Chọn Tự động hoặc GeckoView trong Cài đặt.');
      refresh();return;
    }
    // Bound automatic handoffs even if a WebView is recreated during recovery.
    const now=Date.now(),recent=state.lastFallback;
    if(navigating||fallbackId===a.id||(recent?.id===a.id&&now>=recent.at&&now-recent.at<30000)){
      a.paused=true;refresh();
      notice('Chưa phát được. Chạm Phát để thử lại hoặc chọn Video.');
      return;
    }
    fallbackId=a.id;state.lastFallback={id:a.id,at:now};audio.fallback();
    notice('Đang chuyển sang GeckoView…');
    toWeb(a.track,a.ms,a.paused,false);
  }
  async function toWeb(t,ms,paused,video){
    const seq=++handoff;
    audio.stop();stage.set(video);
    pending={id:t.id,at:Date.now(),video,ms,paused,backup:fallbackId===t.id,duration:durationFor(t)};
    trying=0;lastAttempt=0;
    // If already on this watch page, let its media finish initializing in place.
    const same=Page.videoId()===t.id&&!Page.media(document)?.error;
    const saved=save({...playbackState(),last:t,requested:pending,...(pending.backup?{lastFallback:state.lastFallback}:{})});
    if(same){tryStart();refresh();return}
    navigating=true;
    await saved;
    if(seq!==handoff)return;
    location.assign(youtube+'/watch?v='+t.id+'&autoplay='+(paused?0:1)+(ms>1000?'&t='+Math.floor(ms/1000)+'s':''));
    setTimeout(()=>{navigating=false},2200);
  }
  function notice(text){
    $('notice').textContent=text;$('notice').hidden=false;clearTimeout(timer);
    timer=setTimeout(()=>$('notice').hidden=true,3200);
  }
  const pad=n=>String(n).padStart(2,'0');
  function theme(){
    const d=new Date(),now=pad(d.getHours())+':'+pad(d.getMinutes());
    const {dusk,dawn}=prefs;
    const manual=!prefs.auto||Date.now()<prefs.until;
    const night=manual?prefs.dark:(dusk>dawn?now>=dusk||now<dawn:now>=dusk&&now<dawn);
    root.classList.toggle('dark',night);
    const themeIcon=night?'sun':'moon';
    if($('themeBtn').dataset.i!==themeIcon){
      $('themeBtn').dataset.i=themeIcon;$('themeBtn').innerHTML=icon(themeIcon);
    }
    $('note').textContent=!prefs.auto?'Đang dùng chế độ thủ công.':manual?'Giữ lựa chọn đến mốc hẹn tiếp theo.':'Tự động lặp lại mỗi ngày.';
  }
  $('themeBtn').onclick=()=>{
    prefs.dark=!root.classList.contains('dark');
    prefs.until=!prefs.auto?0:Math.min(...[prefs.dusk,prefs.dawn].map(time=>{
      let d=new Date();d.setHours(...time.split(':').map(Number),0,0);
      if(+d<=Date.now())d.setDate(d.getDate()+1);return +d;
    }));
    save({theme:prefs});theme();
  };
  for(const name of ['dusk','dawn','auto']){
    const input=$(name),prop=name==='auto'?'checked':'value';
    input[prop]=prefs[name];
    input.onchange=()=>{
      if(!$('dawn').value||!$('dusk').value||$('dawn').value===$('dusk').value){
        input[prop]=prefs[name];notice('Chọn hai giờ khác nhau.');return;
      }
      prefs.dark=root.classList.contains('dark');
      prefs[name]=input[prop];prefs.until=0;save({theme:prefs});theme();
    };
  }
  theme();setInterval(()=>{if(prefs.auto&&!document.hidden)theme()},15000);
  let connected=null, loginChecked=false;
  const loginPending=!!state.loginAt&&Date.now()-state.loginAt<5*60*1000;
  function updateAccount(){
    const value=Page.session(document);
    if(value===null&&document.readyState==='loading')return;
    if(loginChecked&&(value===null||value===connected))return;
    const previous=connected;
    connected=value;loginChecked=true;
    $('google').classList.toggle('connected',value===true);
    $('google').innerHTML=value===true?'<b>✓</b> Đã kết nối':'<b>G</b> Kết nối';
    $('google').setAttribute('aria-label',value===true?'Đã kết nối YouTube':'Kết nối Google');
    if(value===true&&(previous===false||loginPending)){
      notice('Đã kết nối tài khoản YouTube.');
      save({loginAt:0});
      if(loginPending&&location.pathname==='/feed/playlists'){
        root.classList.remove('web');show('google');
      }
    }
    if(panel==='google')show('google');
  }
  function info(msg){
    const p=document.createElement('p');p.textContent=msg;$('rows').appendChild(p);
  }
  function action(label,fn){
    const b=document.createElement('button');b.className='action';b.textContent=label;b.onclick=fn;$('actions').appendChild(b);
  }
  function thumbnail(img,id,ribbon=false){
    if(img.dataset.track===id)return;
    const base='https://i.ytimg.com/vi/'+id+'/';
    img.dataset.track=id;img.hidden=false;
    img.onerror=()=>{
      if(img.dataset.track!==id)return;
      if(img.hasAttribute('srcset'))img.removeAttribute('srcset');
      else img.hidden=true;
    };
    // Let the browser account for screen density and split-window changes.
    img.sizes=ribbon?'24vw':'(min-width:535px) and (min-aspect-ratio:1/1) min(16vw, 210px), min(29vw, 210px)';
    img.srcset=base+'mqdefault.jpg 320w, '+base+'hqdefault.jpg 480w';
    img.src=base+'mqdefault.jpg';
  }
  function ribbon(track){
    const visible=track&&!wide.matches&&!panel;
    $('upnext').hidden=!visible;
    $('nextTitle').textContent=visible?nfc(track.title):'';
    $('nextTime').textContent=visible?track.duration||'':'';
    if(visible){
      thumbnail($('nextArt'),track.id,true);
      $('upnext').onclick=()=>play(track,queue,source);
    }else $('upnext').onclick=null;
  }
  const aside=shadow.querySelector('aside');
  let list=null,frame=0,rendered=false;
  function renderWindow(){
    frame=0;
    if(!list)return;
    const {box,count,at,fn,remove}=list;
    const h=count>12?Math.round(Math.max(104,Math.min(168,innerWidth*.12))):0;
    let first=0,end=count;
    if(h){
      const y=aside.getBoundingClientRect().top-box.getBoundingClientRect().top;
      first=Math.max(0,Math.floor(y/h)-3);
      end=Math.min(count,first+Math.ceil(aside.clientHeight/h)+7);
      box.style.height=count*h+'px';
    }
    if(list.first===first&&list.end===end&&list.h===h)return;
    Object.assign(list,{first,end,h});
    const old=list.nodes,now=new Map();
    for(let i=first;i<end;i++){
      const t=at(i),key=(t.list?'list:':'track:')+t.id;
      let line=old.get(key);
      if(!line||line.track!==t||now.has(key)){
        line=document.createElement('div');line.className='row';line.track=t;
        const b=document.createElement('button');b.className='item';
        if(t.list)b.innerHTML=icon('list');
        else if(LT.vid(t.id)){
          const img=document.createElement('img');img.alt='';img.loading='lazy';img.decoding='async';
          thumbnail(img,t.id);b.appendChild(img);
        }
        const span=document.createElement('span'),title=document.createElement('b'),author=document.createElement('small');
        span.append(title,author);b.appendChild(span);
        if(t.duration){
          const time=document.createElement('time');time.textContent=t.duration;b.appendChild(time);
        }
        line.appendChild(b);
        if(remove){
          const x=document.createElement('button');x.innerHTML=icon('close');x.setAttribute('aria-label','Bỏ ghim '+t.title);
          x.onclick=()=>remove(t);line.appendChild(x);
        }
      }
      const b=line.firstElementChild,span=b.querySelector('span');
      if(span.firstChild.textContent!==nfc(t.title))span.firstChild.textContent=nfc(t.title);
      if(span.lastChild.textContent!==nfc(t.author))span.lastChild.textContent=nfc(t.author);
      b.onclick=()=>fn(t);
      if(h){line.style.top=i*h+'px';line.style.height=h+'px'}
      now.set(now.has(key)?key+':'+i:key,line);
    }
    for(const [k,line] of old)if(now.get(k)!==line)line.remove();
    let cursor=box.firstChild;
    for(const line of now.values()){
      if(cursor!==line)box.insertBefore(line,cursor);
      cursor=line.nextSibling;
    }
    list.nodes=now;
  }
  function scheduleWindow(){
    if(list&&!frame)frame=requestAnimationFrame(renderWindow);
  }
  aside.addEventListener('scroll',scheduleWindow,{passive:true});
  new ResizeObserver(scheduleWindow).observe(aside);
  function rows(items,fn,remove,offset=0,count=items.length){
    const box=list?.box||document.createElement('div');
    box.className=count>12?'window':'';
    if(count<=12)box.style.height='';
    if(!box.parentNode)$('rows').appendChild(box);
    const nodes=list?.nodes||new Map();
    list={box,count,at:i=>items[(i+offset)%items.length],fn,remove,nodes};
    renderWindow();
  }
  function show(mode='',title){
    rendered=true;
    if(mode||panel||root.classList.contains('open')||!wide.matches||queue.length<2||!list?.count){
      list=null;$('rows').replaceChildren();
    }
    operation++;panel=mode;
    if(mode)ribbon(null);
    root.classList.toggle('open',!!mode);
    $('heading').textContent=nfc(title)||({library:'Danh sách phát',search:'Tìm kiếm',settings:'Cài đặt',google:'Kết nối Google',queue:'Hàng chờ'}[mode]||'Tiếp theo');
    $('close').hidden=!mode;
    $('settings').hidden=mode!=='settings';$('browse').hidden=mode==='settings';
    $('actions').replaceChildren();
    $('form').hidden=mode!=='library'&&mode!=='search';
    $('query').value='';$('query').placeholder=mode==='library'?'Link playlist hoặc @tênkênh':'Tên bài, ca sĩ hoặc link YouTube';
    aside.scrollTop=0;
    $('player').inert=!!mode&&!wide.matches;stage.sync();
    if(mode==='search'){
      action('Tìm trên trang YouTube',()=>web('/results?search_query='+encodeURIComponent($('query').value)));
      $('query').focus();
    }else if(mode==='google'){
      if(connected===true){
        $('heading').textContent='Tài khoản YouTube';
        info('Đã kết nối. Bạn có thể mở danh sách phát của mình.');
      }else{
        info(connected===false?'Chưa đăng nhập YouTube.':'Chưa xác nhận được trạng thái đăng nhập. Bạn có thể kiểm tra trong thư viện YouTube.');
        action('Đăng nhập trên YouTube',async()=>{
          await save({loginAt:Date.now()});web('/signin?next=%2Ffeed%2Fplaylists');
        });
      }
      action('Đọc playlist tài khoản',()=>lookup('library',''));
      action('Mở thư viện YouTube',()=>web('/feed/playlists'));
    }else if(mode==='library'){
      action('Hàng chờ · '+queue.length,()=>show('queue'));
      action('Yêu thích · '+Object.keys(fav).length,()=>{
        show('results','Yêu thích');const items=Object.values(fav);
        if(!items.length)info('Bấm trái tim trên bài đang phát để lưu tại máy.');
        rows(items,t=>play(t,items,'',true));
      });
      action('Playlist tài khoản',()=>lookup('library',''));
      const saved=Object.values(pins);
      if(saved.length)info('Đã ghim · Chạm để tải lại từ YouTube');
      else info('Dán liên kết vào ô trên hoặc chia sẻ playlist từ ứng dụng YouTube sang LingTube.');
      rows(saved.map(p=>({id:p.id,title:p.title,list:true,author:p.rows.length+' bài đã lưu'})),
        t=>lookup('playlist',t.id,pins[t.id]?.seed),t=>{delete pins[t.id];save({pins});show('library')});
    }else if(!mode||mode==='queue'){
      const id=videoId()||current?.id||state.last?.id;
      const i=queue.findIndex(t=>t.id===id);
      if(!mode){
        ribbon(queue.length>1||i===-1?queue[(i+1)%queue.length]:null);
        if(!wide.matches)return;
      }
      const count=queue.length-(!mode&&i>=0?1:0);
      if(!count){
        info('Chọn một bài hoặc mở playlist để bắt đầu.');
        action('Tìm trên YouTube',()=>show('search'));action('Thêm playlist',()=>show('library'));
      }
      rows(queue,t=>play(t,queue,source),null,mode?0:i+1,count);
    }
  }
  function web(path){
    if(audio.active){
      const a=audio.active;audio.stop();
      if(!path)path='/watch?v='+a.id+'&t='+Math.floor(a.currentTime)+'s';
    }
    stage.set(false);root.classList.add('web');
    if(path)location.assign(youtube+path);
  }
  $('return').onclick=()=>{root.classList.remove('web');show();refresh();updateAccount()};
  $('native').onclick=()=>web();
  const native=msg=>browser.runtime.sendNativeMessage('lingtube',msg).catch(()=>notice('Không kết nối được với Android.'));
  $('outside').onclick=()=>native('external');
  $('ubo').onclick=()=>native('blocker');
  $('close').onclick=()=>show();
  for(const [id,mode] of [['google','google'],['libraryBtn','library'],['searchBtn','search'],['settingsBtn','settings']])
    $(id).onclick=()=>{
      if(mode==='google')updateAccount();
      show(panel===mode?'':mode);
    };
  $('video').onclick=()=>{
    if(!videoId()&&!current){notice('Chọn một bài để xem video.');return}
    if(navigating)return;
    if(audio.active){
      const a=audio.active;
      toWeb(a.track,a.ms,a.phase==='failed'?false:a.paused,true);return;
    }
    if(stage.enabled&&useNative()&&current&&current.id!==fallbackId){
      const m=media();
      startAudio(current,Math.round((m?.currentTime||0)*1000),!!m?.paused);return;
    }
    stage.set(!stage.enabled);
    if(stage.enabled&&!videoId())play(current,queue,source);
    else if(stage.enabled&&!media())notice('Đang chờ hình ảnh từ YouTube…');
  };
  wide.onchange=()=>{if(!panel)show();else $('player').inert=!wide.matches};
  async function read(kind,key,seed=''){
    let timeout;
    try{
      const result=await Promise.race([
        browser.runtime.sendMessage({action:'read',kind,key,seed}),
        new Promise(resolve=>{timeout=setTimeout(()=>resolve(null),11500)})
      ]);
      return result||{error:'Không nhận được dữ liệu từ YouTube.'};
    }catch{return {error:'Không kết nối được với YouTube.'}}
    finally{clearTimeout(timeout)}
  }
  function single(key){
    const t=queue.find(item=>item.id===key)||fav[key]||{id:key,title:'YouTube',author:''};
    show('results','Một video');
    const items=original.some(item=>item.id===key)?original:[...original,t];
    action('Phát ngay',()=>play(t,items));
    action('Thêm vào hàng chờ',async()=>{
      updateList(items,videoId(),true);source='';await save(queueState());show('queue');
    });
    info('Đây là liên kết một video ('+key+'). Để thêm cả playlist, mở danh sách phát trên YouTube rồi chọn Chia sẻ ngay dưới tên danh sách.');
  }
  async function loadPage(kind,key,seed){
    const path=LT.path(kind,key,seed);
    await save({live:{kind,key,seed,at:Date.now(),path}});
    location.assign(youtube+path+'#lt-results');
  }
  async function lookup(kind,key,seed='',live=false){
    if(kind==='video'){
      if(panel==='library'||!panel)single(key);
      else play({id:key,title:'YouTube',author:''},[{id:key,title:'YouTube',author:''}]);
      return;
    }
    show('results',({library:'Playlist tài khoản',playlist:'Danh sách phát',channel:key,search:'Kết quả'})[kind]);
    const token=operation;
    info(live?'Đang đọc trang YouTube…':'Đang tải…');
    const data=live?await Page.rendered(kind,()=>operation===token):await read(kind,key,seed);
    if(operation!==token)return;
    $('rows').replaceChildren();
    const cache=kind==='playlist'&&Object.hasOwn(pins,key)?pins[key]:null;
    const fresh=data?.rows?.length>0;
    if(!fresh&&!live&&!cache&&(!videoId()||media()?.paused)&&navigator.onLine){
      await loadPage(kind,key,seed);
      return;
    }
    const result=fresh?data:cache;
    if(!fresh&&!live)action('Đọc trực tiếp trên YouTube',()=>loadPage(kind,key,seed));
    if(!fresh)info((data?.error||'Chưa tìm thấy nội dung khả dụng.')+(cache?' Đang dùng bản lưu.':''));
    const original=()=>action('Mở trên YouTube',()=>live?web():web(LT.path(kind,key,seed)));
    if(!result){original();return}
    const items=result.rows;
    if(kind==='playlist'){
      const title=result.title||cache?.title||'Playlist '+key;
      $('heading').textContent=nfc(title);
      const pin=()=>{pins[key]={id:key,title,rows:items,seed};save({pins})};
      if(cache&&fresh){
        pin();
        if(source===key){updateList(items,videoId(),true);save(queueState())}
      }
      action('Phát từ đầu · '+items.length+' bài',()=>play(items[0],items,key));
      if(!cache)action('Ghim danh sách',()=>{pin();notice('Đã ghim');show('library')});
      else action('Làm mới',()=>lookup(kind,key,seed));
    }
    original();
    if(result.more)info('Đang hiện phần đầu. Mở trên YouTube để xem toàn bộ.');
    rows(items,t=>t.list?lookup('playlist',t.id):play(t,items,kind==='playlist'?key:''));
  }
  $('form').onsubmit=e=>{
    e.preventDefault();
    const q=$('query').value.trim();
    if(!q)return;
    const link=LT.link(q);
    if(link)lookup(link.kind,link.key,link.seed);
    else if(panel==='library')notice('Nhập @tênkênh hoặc liên kết playlist YouTube.');
    else lookup('search',q);
  };
  let pending=state.requested, lastAttempt=0, trying=0, navigating=false;
  if(pending?.backup&&pending.id===videoId()){
    fallbackId=pending.id;notice('Đang dùng GeckoView dự phòng.');
  }
  if(pending?.video&&pending.id===videoId()&&Date.now()-pending.at<30000)stage.set(true);
  function clearRequest(){
    if(!pending)return;
    pending=null;lastAttempt=0;trying=0;
    save({requested:null});
  }
  function tryStart(){
    // Reattaching Android audio can finish before the pending web handoff is cleared.
    if(audio.active||!pending||pending.id!==videoId()||navigating)return;
    const m=media(),now=Date.now();
    if(now-pending.at>25000||trying>=6){
      clearRequest();
      notice('Chưa phát được. Bấm Phát hoặc mở trang YouTube trong Cài đặt.');
      return;
    }
    if(!m)return;
    if(pending.ms!=null){
      if(document.querySelector('.ad-showing'))return;
      if(pending.paused&&!m.paused)m.pause();
      if(m.readyState>=1){
        if(Number.isFinite(m.duration))try{m.currentTime=Math.min(pending.ms/1000,m.duration)}catch{}
        delete pending.ms;
        if(pending.paused){m.pause();clearRequest();return}
      }else if(pending.paused)return;
    }
    if(!m.paused&&!m.ended&&m.readyState>=2){
      if(pending.restart&&m.currentTime>0)try{m.currentTime=0}catch{}
      clearRequest();return;
    }
    if(now-lastAttempt<1250)return;
    if(!m.currentSrc&&!m.src&&!m.readyState&&!m.querySelector('source')){
      const start=document.querySelector('.ytp-large-play-button,ytm-player .player-controls-play-pause-button');
      if(start&&trying<2){lastAttempt=now;trying++;start.click()}
      return;
    }
    lastAttempt=now;trying++;
    if(m.ended||pending.restart){
      try{m.currentTime=0;pending.restart=false}catch{}
    }
    const id=pending.id;
    m.play().catch(e=>{
      if(!pending||pending.id!==id||m!==media())return;
      if(e.name==='NotAllowedError'){
        clearRequest();notice('Chạm Phát để YouTube bắt đầu phát.');
      }
    });
  }
  async function play(t,items,playlist='',restart=false,stepped=false){
    if(!LT.vid(t?.id)){notice('Không đọc được mã video.');return}
    if(navigating)return;
    if(!stepped)direction=1;
    if(items!==queue)updateList(items,t.id);
    else if(!stepped&&videoId()&&videoId()!==t.id){
      historyIds=historyIds.concat(videoId()).slice(-300);forwardIds=[];
    }
    queueVersion++;source=playlist;
    fallbackId='';
    if(!stage.enabled&&useNative()){
      root.classList.remove('web');
      const redraw=t.id===lastId;panel='';
      startAudio(t,0,false);if(redraw)show();return;
    }
    audio.stop();
    const same=videoId()===t.id&&media()&&!media().error;
    pending={id:t.id,at:Date.now(),restart,video:stage.enabled,direction};
    trying=0;lastAttempt=0;
    state.last=t;
    const saved=save({...playbackState(),last:t,requested:pending});
    root.classList.remove('web');show();
    if(same){tryStart();return}
    navigating=true;
    await saved;
    location.assign(youtube+'/watch?v='+t.id+'&autoplay=1');
    setTimeout(()=>{navigating=false;refresh()},2200);
  }
  window.addEventListener('pageshow',()=>{navigating=false});
  function step(delta){
    if(navigating)return;
    const id=videoId()||current?.id;
    const i=queue.findIndex(t=>t.id===id);
    if(queue.length>1&&i>=0){
      direction=delta;
      const trail=delta<0?historyIds:forwardIds;
      let target;
      if(shuffle)while(trail.length&&!target){
        const prior=trail.pop();target=queue.find(t=>t.id===prior&&prior!==id);
      }
      if(delta<0)forwardIds=forwardIds.concat(id).slice(-300);
      else historyIds=historyIds.concat(id).slice(-300);
      play(target||queue[(i+delta+queue.length)%queue.length],queue,source,false,true);return;
    }
    if(!id&&queue.length){
      play(queue[delta>0?0:queue.length-1],queue,source);return;
    }
    if(audio.active){
      if(delta<0)audio.active.currentTime=0;
      else notice('Không có bài tiếp theo trong hàng chờ.');
      return;
    }
    if(videoId()){
      const target=document.querySelector(delta>0?'button.ytp-next-button, a.ytp-next-button, ytm-player .player-controls-next-button':'button.ytp-prev-button, a.ytp-prev-button, ytm-player .player-controls-previous-button');
      if(target&&!target.disabled&&target.getAttribute('aria-disabled')!=='true'&&target.getClientRects().length){
        target.click();return;
      }
      if(delta>0){
        const related=document.querySelector('ytm-playlist-panel-renderer,ytd-playlist-panel-renderer,ytm-watch-next-secondary-results-renderer,#related');
        const available=related?LT.anchors(related,'search').rows.filter(t=>t.id!==id):[];
        if(available.length){play(available[0],[current,...available]);return}
      }
      if(delta<0&&media()){media().currentTime=0;notice('Đã trở về đầu bài.');return}
    }
    notice(delta>0?'Không có bài tiếp theo trong hàng chờ.':'Chưa có bài trước.');
  }
  $('shuffle').onclick=()=>{
    shuffle=!shuffle;
    queue=order(original,videoId()||current?.id);queueVersion++;
    if(!shuffle){historyIds=[];forwardIds=[]}
    $('shuffle').setAttribute('aria-pressed',String(shuffle));
    save(queueState());audio.syncQueue();
    if(!panel||panel==='queue')show(panel);
    notice(shuffle?'Đã bật trộn bài.':'Đã khôi phục thứ tự gốc.');
  };
  $('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1);
  $('heart').onclick=()=>{
    if(videoId()!==lastId)refresh();
    if(!current){notice('Chọn bài trước khi thêm vào Yêu thích.');return}
    if(fav[current.id])delete fav[current.id];
    else fav[current.id]={id:current.id,title:current.title,author:current.author};
    save({fav});$('heart').classList.toggle('active',!!fav[current.id]);
    notice(fav[current.id]?'Đã thêm vào Yêu thích.':'Đã bỏ khỏi Yêu thích.');
  };
  $('cover').onclick=()=>{if(stage.enabled)stage.expand();else if(current)$('play').click();else show('search')};
  $('play').onclick=()=>{
    const m=media();
    if(!videoId()){if(current)play(current,queue,source);else show('search');return}
    if(!m){notice('Đang tải. Mở trang YouTube trong Cài đặt để kiểm tra.');return}
    clearRequest();
    if(audio.active&&(audio.active.ended||['expired','failed'].includes(audio.active.phase))){
      startAudio(current,audio.active.ended?0:audio.active.ms,false);return;
    }
    if(m.error&&current){play(current,queue,source);return}
    if(m.paused||m.ended){
      if(m.ended)m.currentTime=0;
      m.play().catch(()=>notice('Bấm phát trong Cài đặt → Mở trang YouTube.'));
    }else m.pause();
  };
  const clock=sec=>Math.floor(sec/60)+':'+pad(Math.floor(sec%60));
  function drawProgress(){
    const bar=$('progress');
    bar.style.setProperty('--pct',(100*Number(bar.value)/(Number(bar.max)||1)).toFixed(2)+'%');
  }
  $('progress').oninput=()=>{seeking=true;drawProgress();$('elapsed').textContent=clock(+$('progress').value)};
  $('progress').onchange=()=>{if(media())media().currentTime=Number($('progress').value);seeking=false};
  $('progress').onpointercancel=()=>seeking=false;
  function ended(){
    if(queue.length>1&&queue.some(t=>t.id===videoId())&&(audio.active||!document.querySelector('.ad-showing')))step(1);
  }
  function refresh(){
    if(!host.isConnected)document.documentElement.appendChild(host);
    const id=videoId();
    const m=id?media():null;
    if(!id&&!root.classList.contains('web')){
      const preview=media();
      if(preview&&!preview.paused)preview.pause();
    }
    if(seenMedia!==m){
      seenMedia?.removeEventListener('ended',ended);
      seenMedia=m;m?.addEventListener('ended',ended);
    }
    if(pending&&pending.id===id)tryStart();
    if(lastId!==id||(!current&&state.last)){
      lastId=id;
      current=audio.active?.track||(id&&LT.vid(id)?queue.find(t=>t.id===id)||(state.last?.id===id?state.last:{id,title:'YouTube',author:''}):state.last);
        ambience.load(current?.id||'',direction);
      if(current){
        $('title').textContent=nfc(current.title);$('artist').textContent=nfc(current.author||'YouTube');
        $('heart').classList.toggle('active',!!fav[current.id]);
      }else{
        $('title').textContent='Chọn bài để nghe';
        $('artist').textContent='Tìm kiếm hoặc thêm danh sách phát';
        $('heart').classList.remove('active');
      }
      if(!panel)show();
    }
    if(!audio.active&&id&&current&&current.title==='YouTube'){
      const title=document.querySelector('meta[property="og:title"]')?.content||document.title.replace(/ - YouTube$/,'');
      if(title&&title!=='YouTube'&&title!=='Home'){
        $('title').textContent=current.title=nfc(title);
        if(fav[id])fav[id].title=title;
        save({last:current,...(fav[current.id]?{fav}:{})});
      }
    }
    stage.sync();
    const detail=m?.videoHeight?' · '+m.videoWidth+' × '+m.videoHeight:'';
    const a=audio.active;
    const format=a?.phase==='expired'?'Đã tạm dừng · Chạm Phát để tiếp tục':a?.phase==='loading'?(a.reconnecting?'Đang kết nối lại…':'Đang tải âm thanh…'):a?.phase==='failed'?'Không có luồng phù hợp':
      [a?.codec,a?.rate>0?'≈ '+a.rate+' kbps':''].filter(Boolean).join(' · ')||'Chỉ âm thanh';
    const audioInfo=a?'ExoPlayer · '+format+(a.phase==='ready'&&a.codec?' · Chỉ âm thanh':''):'GeckoView'+(id&&id===fallbackId?' dự phòng':'')+detail+' · '+(id?'YouTube tự chọn âm thanh. Chưa xác định bitrate.':'Chưa phát bài nào.');
    const sub=nfc(a?(current?.author&&a.phase==='ready'&&a.codec?current.author+' · '+format:format):current?.author||'YouTube');
    if(current&&$('artist').textContent!==sub)$('artist').textContent=sub;
    if($('streamInfo').textContent!==audioInfo)$('streamInfo').textContent=audioInfo;
    const status=m&&!m.paused?'pause':'play';
    if(playerStatus!==status){
      $('play').innerHTML=icon(status);$('play').setAttribute('aria-label',status==='play'?'Phát':'Tạm dừng');playerStatus=status;
    }
    const sec=Math.max(0,Number(m?.currentTime)||0);
    if(id!==timingId){
      timingId=id;knownSeconds=0;lastPos=-1;
      if(id&&current?.id===id)knownSeconds=durationFor(current);
      if(id&&pending?.id===id&&pending.duration>0)knownSeconds=pending.duration;
    }
    if(m?.duration>0&&Number.isFinite(m.duration))knownSeconds=m.duration;
    const dur=m?.duration===Infinity?Infinity:knownSeconds>=sec?knownSeconds:0;
    if(!seeking&&(lastPos!==sec||Number($('progress').max)!==(Number.isFinite(dur)&&dur>0?dur:1))){
      const valid=Number.isFinite(dur)&&dur>0;
      const length=valid?clock(dur):dur===Infinity?'Trực tiếp':id?'–:––':'0:00';
      if($('progress').disabled===valid)$('progress').disabled=!valid;
      if(Number($('progress').max)!==(valid?dur:1))$('progress').max=valid?dur:1;
      $('progress').value=valid?sec:0;
      if($('elapsed').textContent!==clock(sec))$('elapsed').textContent=clock(sec);
      if($('duration').textContent!==length)$('duration').textContent=length;
      drawProgress();lastPos=sec;
    }
  }
  async function syncPins(){
    const snapshot=queueVersion,id=source;
    if(!id||!navigator.onLine||!Object.hasOwn(pins,id))return;
    const data=await read('playlist',id,pins[id].seed);
    if(!data?.rows?.length||!Object.hasOwn(pins,id)||source!==id||snapshot!==queueVersion)return;
    pins[id]={...pins[id],title:data.title||pins[id].title,rows:data.rows};
    updateList(data.rows,videoId(),true);
    await save({pins,...queueState(),synced:Date.now(),syncedId:id});
    if(!panel)show();
  }
  // Keep a light, recent checkpoint for the Android video-to-audio handoff.
  let webKey='',webVersion=-1,webToken='';
  function publishVideo(){
    if(document.hidden||audio.active)return;
    const m=Page.media(document),id=Page.videoId();
    if(!m||!LT.vid(id)||root.classList.contains('web')||document.querySelector('.ad-showing')){
      if(webKey){webKey='';audio.web({id:''})}
      return;
    }
    const full=webKey!==id||webVersion!==queueVersion;
    if(webKey!==id)webToken='video_'+Date.now().toString(36);
    webKey=id;webVersion=queueVersion;
    audio.web({id,token:webToken,quality,title:current?.title?.slice(0,300),author:current?.author?.slice(0,150),
      ms:Math.round(1000*(m.currentTime||0)),duration:Number.isFinite(m.duration)?Math.round(m.duration*1000):0,
      paused:m.paused||m.ended,...(full?queueInfo():{})});
  }
  async function reconnect(){
    if(document.hidden)return;
    await audio.attach(!Page.videoId()&&!pending,quality);
    if(audio.active){stage.set(false);clearRequest()}
    theme();refresh();updateAccount();webKey='';publishVideo();
  }
  await Promise.race([initialLayout,new Promise(done=>setTimeout(done,140))]);
  await audio.attach(!Page.videoId()&&!pending,quality);
  if(audio.active){stage.set(false);clearRequest()}
  refresh();if(!rendered)show();
  for(const ev of ['playing','pause','seeked','ended'])document.addEventListener(ev,publishVideo,true);
  window.addEventListener('pageshow',ev=>{if(ev.persisted)reconnect()});
  window.addEventListener('focus',()=>{layout();if(!audio.active&&!document.hidden)reconnect()});
  // Native audio publishes its own snapshots. Only poll Gecko's HTML player.
  setInterval(()=>{if(!document.hidden&&!audio.active){refresh();publishVideo()}},900);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){layout();reconnect()}});
  // Android can deliver a share to an existing tab by changing only its fragment.
  function receiveShare(){
    const link=LT.link(new URLSearchParams(location.hash.slice(1)).get('ltshare')||'');
    if(!link)return false;
    // Consume it so the same link can be shared a second time.
    try{history.replaceState(history.state,'',location.pathname+location.search)}catch{}
    root.classList.remove('web');
    if(link.kind==='video')single(link.key);
    else lookup(link.kind,link.key,link.seed);
    return true;
  }
  window.addEventListener('hashchange',receiveShare);
  const live=state.live;
  const here=new URL(location.href);
  const matches=live&&Date.now()-live.at<60000&&(()=>{
    const route=new URL(live.path,youtube);
    return here.pathname===route.pathname&&[...route.searchParams].every(([k,v])=>here.searchParams.get(k)===v);
  })();
  const shared=receiveShare();
  if(!shared&&matches){
    save({live:null});lookup(live.kind,live.key,live.seed,true);
  }
  else if(!shared&&!['/','/watch','/index'].includes(location.pathname)&&!videoId())web();
  if(!shared&&!matches&&(source!==state.syncedId||Date.now()-(state.synced||0)>1800000))syncPins();
  updateAccount();
  document.addEventListener('DOMContentLoaded',updateAccount,{once:true});
  let attempts=0;
  const check=setInterval(()=>{updateAccount();if(++attempts>=8)clearInterval(check)},1600);
})();
