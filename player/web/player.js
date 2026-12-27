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
  const state={...await browser.storage.local.get(null)};Lite.account=state.account??null;Lite.online=state.online!==false;
  const pins=state.pins||{},fav=Object.create(null);
  for(const [key,t] of Object.entries(state.fav||{})){
    const id=Page.fallbackId(t)||(LT.vid(key)?key:null);
    if(id)fav[id]={id,title:t?.title||'YouTube',author:t?.author||''};
  }
  const prefs={auto:false,dusk:'17:00',dawn:'06:00',dark:false,until:0,...state.theme};
  let queue=state.queue||[], source=state.source||'', panel='', operation=0, queueVersion=0;
  let lastId='',seenMedia=null, timer, seeking=false, lastPos=-1, playerStatus='', current=null;
  const audio=createAudio(fallback,updateAudio,queueInfo,id=>queue.find(t=>t.id===id)||
    (state.last?.id===id?state.last:{id,title:'YouTube',author:''}));
  const videoId=()=>audio.active?.id||Page.videoId();
  const media=()=>audio.active||Page.media(document);
  let engine=state.engine||'auto',quality=state.quality||'best';
  let fallbackId='';
  const useNative=()=>engine!=='web'&&typeof browser.runtime.sendNativeMessage==='function';
  const save=patch=>browser.storage.local.set(patch).catch(()=>{
    if(patch.queue===storedQueue)storedQueue=null;
    notice('Không lưu được thay đổi.');
  });
  const wide=matchMedia('(min-width:535px) and (min-aspect-ratio:1/1)');
  const stage=createStage(root,$,wide);
  const ambience=createAmbient(root,$);
  let eq=state.eq!==false;
  function updateEq(){
    const disabled=!!Lite.stream&&!Lite.stream.nativeVideo;
    const b=$('eq');
    b.disabled=disabled;b.setAttribute('aria-pressed',String(eq&&!disabled));
    b.title=disabled?'EQ không hỗ trợ khi phát bằng WebView':'Bass & Treble+';
  }
  $('eq').onclick=()=>{
    eq=!eq;Lite.send('eq',{enabled:eq});updateEq();
    notice(eq?'EQ · Bass & Treble+':'Đã tắt EQ');
  };
  $('effects').checked=state.effects!==false;
  $('effects').onchange=()=>{
    ambience.settle();save({effects:$('effects').checked});
  };
  let sizeTimer,layoutRevision=0;
  function setSplit(split){
    if(root.classList.toggle('split',split))ambience.settle();
  }
  const embedded=()=>screen.width>screen.height&&innerWidth<screen.width*.83||innerWidth<=534&&innerHeight<=740&&innerWidth<innerHeight;
  if(embedded())setSplit(true);
  async function layout(){
    const rev=++layoutRevision;
    const state=await audio.layout();
    if(rev!==layoutRevision)return;
    if(typeof state?.split==='boolean'||embedded())setSplit(!!state?.split||embedded());
    const version=state?.version||browser.runtime.getManifest?.().version;
    if(version)$('versionText').textContent=['Phiên bản '+version,state?.arch,state?.build?'Build '+state.build:''].filter(Boolean).join(' · ');
  }
  $('appVersion').onclick=()=>Lite.send('audioHistory');
  const initialLayout=layout();
  window.addEventListener('resize',()=>{clearTimeout(sizeTimer);sizeTimer=setTimeout(layout,150)});

  let direction=state.requested?.direction===-1?-1:1;
  let shuffle=!!state.shuffle,original=shuffle&&state.original||queue;
  let historyIds=state.historyIds||[],forwardIds=state.forwardIds||[];
  function queueInfo(){
    return {ids:queue.map(t=>t.id),names:queue.map(t=>(t.title||"").slice(0,96)),shuffle,historyIds,forwardIds,direction};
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
    else if(Lite.stream)queueMicrotask(publishVideo);
  }
  $('shuffle').setAttribute('aria-pressed',String(shuffle));
  function engineNote(){
    $('quality').disabled=engine==='web';
    $('engineNote').textContent=engine==='web'?'YouTube tự chọn chất lượng.':engine==='auto'?
      'Ưu tiên ExoPlayer. Tự chuyển sang WebView khi không có luồng âm thanh riêng.':
      'Chỉ dùng ExoPlayer cho nhạc. Video ưu tiên ExoPlayer, có WebView dự phòng.';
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
    fallbackId='';
    Lite.stop();stage.set(false);state.last=t;
    audio.start(t,quality,ms,paused,durationFor(t));
    save({...playbackState(),requested:null,last:t});
    refresh();
  }
  function updateAudio(a,s={}){
    if(a!==audio.active)return;
    const changed=current?.id!==a.id;
    if(s.nativeSession){
      if(stage.enabled)stage.set(false)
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
      a.paused=true;stage.set(false);
      refresh();
      if(!document.hidden)notice('Không có luồng phát nền. Bấm Video để tiếp tục từ vị trí đã lưu.');
      return;
    }
    if(engine==='exo'){
      a.paused=true;
      notice('ExoPlayer chưa phát được. Chọn Tự động hoặc WebView trong Cài đặt.');
      refresh();return;
    }
    // Bound automatic handoffs even if a WebView is recreated during recovery.
    const now=Date.now(),recent=state.lastFallback;
    if(fallbackId===a.id||(recent?.id===a.id&&now>=recent.at&&now-recent.at<30000)){
      a.paused=true;refresh();
      notice('Chưa phát được. Chạm Phát để thử lại hoặc chọn Video.');
      return;
    }
    fallbackId=a.id;state.lastFallback={id:a.id,at:now};audio.fallback();
    notice('Đang chuyển sang WebView…');
    toWeb(a.track,a.ms,a.paused,false);
  }
  function toWeb(t,ms,paused,video){
    audio.stop();webKey='';state.last=t;
    Lite.watch(t,ms,paused,durationFor(t),video,quality);stage.set(video);
    save({...playbackState(),requested:null,last:t,...(fallbackId===t.id?{lastFallback:state.lastFallback}:{})});
    refresh();publishVideo();
  }
  function notice(text){
    $('notice').textContent=text;$('notice').hidden=false;clearTimeout(timer);
    timer=setTimeout(()=>$('notice').hidden=true,text.length>38?3000:1550);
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
  let list=null,frame=0,rendered=false,delayed=null,morePage=null;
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
    if(mode!=='results')delayed=null;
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
      if(saved.length)info('Đã ghim · Chạm để mở');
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
    Lite.send('open',{path:path||(videoId()?'/watch?v='+videoId():'/')});
  }
  $('return').onclick=()=>{root.classList.remove('web');show();refresh();updateAccount()};
  $('native').onclick=()=>web();
  const native=msg=>browser.runtime.sendNativeMessage('lingtube',msg).catch(()=>notice('Không kết nối được với Android.'));
  $('outside').onclick=()=>native('external');
  $('ubo').onclick=()=>native('blocker');
  $('close').onclick=()=>show();
  for(const [id,mode] of [['google','google'],['libraryBtn','library'],['searchBtn','search'],['settingsBtn','settings']])
    $(id).onclick=()=>{
      if(mode==='google'){if(connected||!Lite.online)lookup('library','');else connect();return}
      show(panel===mode?'':mode);
    };
  $('video').onclick=()=>{
    if(!videoId()&&!current){notice('Chọn một bài để xem video.');return}
    if(audio.active){
      const a=audio.active;
      toWeb(a.track,a.ms,a.phase==='failed'?false:a.paused,true);return;
    }
    if(!stage.enabled&&Lite.stream&&current){
      toWeb(current,Math.round(1000*Lite.stream.currentTime),Lite.stream.paused,true);return;
    }
    if(stage.enabled&&Lite.stream?.nativeVideo&&!useNative()&&current){
      toWeb(current,Math.round(1000*Lite.stream.currentTime),Lite.stream.paused,false);return;
    }
    if(stage.enabled&&useNative()&&current&&(Lite.stream?.nativeVideo||current.id!==fallbackId)){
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
        browser.runtime.sendMessage({action:'read',kind,key,seed,path:LT.path(kind,key,seed)}),
        new Promise(resolve=>{timeout=setTimeout(()=>resolve(null),21500)})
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
  function connect(){save({loginAt:Date.now()});web('/signin?next=%2Ffeed%2Fplaylists')}
  async function lookup(kind,key,seed='',force=false){
    if(kind==='video'){
      if(panel==='library'||!panel)single(key);
      else play({id:key,title:'YouTube',author:''},[{id:key,title:'YouTube',author:''}]);
      return;
    }
    show('results',({library:'Playlist tài khoản',playlist:'Danh sách phát',channel:key,search:'Kết quả'})[kind]);
    const token=operation,cache=kind==='playlist'&&Object.hasOwn(pins,key)?pins[key]:null;
    const local=cache?.local;
    function display(result,fresh){
      if(operation!==token)return;
      $('rows').replaceChildren();$('actions').replaceChildren();
      const items=result?.rows||[];
      if(!items.length){
        info(result?.error||'Chưa tìm thấy nội dung khả dụng.');
        if(kind==='library'||kind==='playlist')action('Kết nối Google',connect);
        action('Thử lại',()=>lookup(kind,key,seed,true));return;
      }
      if(kind==='playlist'){
        const title=result.title||cache?.title||'Playlist '+key;
        $('heading').textContent=nfc(title);
        const pin=()=>{pins[key]={id:key,title,rows:items,seed};save({pins})};
        if(fresh&&pins[key]&&(!result.more||items.length>=pins[key].rows.length))pin();
        action('Phát từ đầu · '+items.length+' bài',()=>play(items[0],items,key));
        if(!pins[key])action('Ghim danh sách',()=>{pin();notice('Đã ghim');show('library')});
        else if(!local)action('Làm mới',()=>lookup(kind,key,seed,true));
      }
      if(result.more)info('Đang tải thêm bài…');
      rows(items,t=>t.list?lookup('playlist',t.id):play(t,items,kind==='playlist'?key:''));
    }
    if(cache)display(cache,false);
    if(local)return;
    if(kind==='library'&&state.libraryCache?.rows?.length&&Lite.account)display(state.libraryCache,false);
    if(!Lite.online){
      delayed={token,kind,key,seed};info('Đang chờ kết nối mạng…');return;
    }
    if(!cache)info('Đang tải…');
    const data=await read(kind,key,seed);
    if(operation!==token)return;
    if(data?.rows?.length){
      if(kind==='library'){state.libraryCache=data;save({libraryCache:data})}
      if(!cache||!data.more||data.rows.length>=cache.rows.length)display(data,true);
      if(data.more)morePage={id:data.job,display,key};
    }else if(!cache)display(data,false);
    else if(force)notice('Chưa cập nhật được. Đang dùng bản lưu.');
  }
  Lite.on('more',data=>{
    if(data.job!==morePage?.id||!data.rows?.length)return;
    const {display,key}=morePage;
    if(!data.partial||!pins[key]||data.rows.length>=pins[key].rows.length){
      if(pins[key]){pins[key].rows=data.rows;save({pins})}
      if(source===key){updateList(data.rows,videoId(),true);save(queueState());if(!panel)show()}
      display(data,true);
    }
    morePage=null;
  });
  $('form').onsubmit=e=>{
    e.preventDefault();
    const q=$('query').value.trim();
    if(!q)return;
    const link=LT.link(q);
    if(link)lookup(link.kind,link.key,link.seed);
    else if(panel==='library')notice('Nhập @tênkênh hoặc liên kết playlist YouTube.');
    else lookup('search',q);
  };
  async function play(t,items,playlist='',restart=false,stepped=false){
    if(!LT.vid(t?.id)){notice('Không đọc được mã video.');return}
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
    show();toWeb(t,0,false,stage.enabled);
  }
  function step(delta){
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
      if(delta<0&&media()){media().currentTime=0;notice('Đã trở về đầu bài.');return}
      if(delta>0&&Lite.stream){
        const key=Lite.stream.key;
        Lite.ask('related',{key},2800).then(data=>{
          if(Lite.stream?.key!==key)return;
          const available=(data?.rows||[]).filter(t=>LT.vid(t.id)&&t.id!==id);
          if(available.length)play(available[0],[current,...available]);
          else notice('Không có bài tiếp theo trong hàng chờ.');
        });
        return;
      }
    }
    notice(delta>0?'Không có bài tiếp theo trong hàng chờ.':'Chưa có bài trước.');
  }
  $('shuffle').onclick=()=>{
    shuffle=!shuffle;
    queue=order(original,videoId()||current?.id);queueVersion++;
    if(!shuffle){historyIds=[];forwardIds=[]}
    $('shuffle').setAttribute('aria-pressed',String(shuffle));
    save(queueState());audio.syncQueue();if(Lite.stream)publishVideo();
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
  $('cover').onclick=()=>{if(stage.enabled){if(!stage.large)stage.expand()}else if(current)$('play').click();else show('search')};
  $('play').onclick=()=>{
    const m=media();
    if(!videoId()){if(current)play(current,queue,source);else show('search');return}
    if(!m){notice('Đang tải…');return}
    if(audio.active&&(audio.active.ended||['expired','failed'].includes(audio.active.phase))){
      startAudio(current,audio.active.ended?0:audio.active.ms,false);return;
    }
    if(m.error&&current){toWeb(current,Math.round(1000*(m.currentTime||0)),false,stage.enabled);return}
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
    updateEq();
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
      const title=Lite.stream?.title;
      if(title&&title!=='YouTube'&&title!=='Home'){
        $('title').textContent=current.title=nfc(title);
        if(fav[id])fav[id].title=title;
        save({last:current,...(fav[current.id]?{fav}:{})});
      }
    }
    stage.sync();
    const detail=m?.videoHeight?' · '+m.videoWidth+' × '+m.videoHeight:'';
    const a=audio.active;
    const format=a?.phase==='waiting'?'Đang chờ kết nối…':a?.phase==='expired'?'Đã tạm dừng · Chạm Phát để tiếp tục':a?.phase==='loading'?(a.reconnecting?'Đang kết nối lại…':'Đang tải âm thanh…'):a?.phase==='failed'?'Không có luồng phù hợp':
      [a?.codec,a?.rate>0?'≈ '+a.rate+' kbps':''].filter(Boolean).join(' · ')||'Chỉ âm thanh';
    const audioInfo=m?.nativeVideo?'ExoPlayer · Video '+(m.hd?'HD':'SD')+detail:a?'ExoPlayer · '+format+(a.phase==='ready'&&a.codec?' · Chỉ âm thanh':''):'WebView'+(id&&id===fallbackId?' dự phòng':'')+detail+' · '+(id?'YouTube tự chọn âm thanh. Chưa xác định bitrate.':'Chưa phát bài nào.');
    const sub=nfc(a?(current?.author&&a.phase==='ready'&&a.codec?current.author+' · '+format:format):m?.error?'Chưa phát được · Chạm Phát để thử lại':m&&!m.readyState?(Lite.online?'Đang tải…':'Đang chờ kết nối…'):current?.author||'YouTube');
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
    if(panel||document.hidden||Lite.stream||!id||!Lite.online||pins[id]?.local||!Object.hasOwn(pins,id))return;
    const data=await read('playlist',id,pins[id].seed);
    if(data?.more||!data?.rows?.length||!Object.hasOwn(pins,id)||source!==id||snapshot!==queueVersion)return;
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
    audio.web({id,key:m.key,buffering:!m.readyState,token:webToken,quality,title:current?.title?.slice(0,300),author:current?.author?.slice(0,150),
      ms:Math.round(1000*(m.currentTime||0)),duration:Number.isFinite(m.duration)?Math.round(m.duration*1000):0,
      paused:m.paused||m.ended,...(full?queueInfo():{})});
  }
  async function reconnect(){
    if(document.hidden)return;
    await audio.attach(!Page.videoId(),quality);
    if(audio.active)stage.set(false);
    theme();refresh();updateAccount();webKey='';publishVideo();
  }
  Lite.on('transport',cmd=>{
    const m=media();
    if(cmd.key!==undefined&&cmd.key!==Lite.stream?.key)return;
    switch(cmd.op){
      case 'prev':step(-1);break;
      case 'next':step(1);break;
      case 'item':if(queue[cmd.value])play(queue[cmd.value],queue,source);break;
      case 'toggle':$('play').click();break;
      case 'play':if(!m||m.paused||m.ended)$('play').click();break;
      case 'pause':if(m&&!m.paused)m.pause();break;
      case 'seek':if(m)m.currentTime=cmd.value/1000;break;
      case 'stop':Lite.stop();stage.set(false);refresh();return;
    }
    if(Lite.stream){refresh();publishVideo()}
  });
  Lite.on('update',()=>{refresh();publishVideo()});
  Lite.on('account',value=>{
    Lite.account=value;
    if(!value&&state.libraryCache){state.libraryCache=null;save({libraryCache:null})}
    updateAccount();
  });
  Lite.on('login',()=>lookup('library',''));
  Lite.on('notice',notice);
  Lite.on('network',value=>{
    const was=Lite.online;Lite.online=value;
    if(was!==value)refresh();
    if(value&&!was&&current&&$('photo').hidden)ambience.retry();
    if(value&&delayed){
      const d=delayed;delayed=null;
      if(d.token===operation)lookup(d.kind,d.key,d.seed);
    }
  });
  Lite.on('resume',handed=>{
    if(handed){Lite.stop();stage.set(false)}
    layout();reconnect();
  });
  Lite.on('ping',id=>Lite.send('pong',{id}));
  Lite.on('back',()=>{
    if(stage.large)stage.expand();
    else if(panel)show();
    else Lite.send('exit');
  });
  Lite.on('share',raw=>{
    const link=LT.link(raw);
    if(link?.kind==='video')single(link.key);
    else if(link)lookup(link.kind,link.key,link.seed);
    else notice('Không nhận ra liên kết YouTube.');
  });
  Lite.on('pick',link=>lookup(link.kind,link.key,link.seed));
  refresh();if(!rendered)show();
  await initialLayout;
  await reconnect();
  Lite.send('ready');
  if(source!==state.syncedId||Date.now()-(state.synced||0)>1800000)setTimeout(syncPins,3200);
})();
