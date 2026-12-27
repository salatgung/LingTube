(want=>{
  if(!document.body||Page.videoId()!==want.id)return null;
  const v=Page.media(document);
  if(!v||v.closest('.ad-showing')||document.querySelector('.ad-showing'))return null;
  const root=document.documentElement;
  if(!document.getElementById('lt-style')){
    const el=document.createElement('style');el.id='lt-style';el.textContent=STYLES;root.appendChild(el);
  }
  root.setAttribute('data-lt-stage','');
  if(!v.hasAttribute('data-lt-film')){
    document.querySelectorAll('[data-lt-film]').forEach(el=>el.removeAttribute('data-lt-film'));
    for(let p=v.parentElement;p&&p!==root;p=p.parentElement)p.setAttribute('data-lt-parent','');
    v.setAttribute('data-lt-film','');v.playsInline=true;
  }
  if(v.readyState>=1&&v._ltSeek!==want.seek){
    try{if(Number.isFinite(v.duration)&&(want.sec>0||want.seek>0))v.currentTime=Math.min(want.sec,v.duration);v._ltSeek=want.seek}catch{}
  }
  // Act once per explicit command. A status sample never fights Android audio focus.
  const command=want.key+':'+want.play+':'+want.paused;
  if(want.paused){
    if(!v.paused)v.pause();
    v._ltCommand=command;
  }else if(v.readyState>=1&&v._ltCommand!==command){
    v._ltCommand=command;
    if(v.muted)v.muted=false;
    if(v.volume===0)v.volume=1;
    if(v.ended&&want.seek>0&&want.sec===0)v.currentTime=0;
    if(v.paused&&!v.ended)v.play().catch(()=>{});
  }
  let frames=-1;
  try{frames=v.getVideoPlaybackQuality?.().totalVideoFrames??v.webkitDecodedFrameCount??-1}catch{}
  const safe=getComputedStyle(v).visibility==='visible'&&getComputedStyle(document.body).visibility==='hidden';
  return {key:want.key,at:v.readyState?v.currentTime:want.sec,duration:Number.isFinite(v.duration)?v.duration:0,
    nativeVideo:false,frames,paused:want.paused||v.ended||v.paused,ended:v.ended,readyState:safe?v.readyState:0,videoWidth:v.videoWidth,videoHeight:v.videoHeight,
    login:want.checkAccount?Page.session(document):null,error:!!v.error,title:document.title.replace(/ - YouTube$/,'')};
})