'use strict';
function createStage(root,$,wide){
  let enabled=false,large=false,box='';
  const cover=$('cover');
  let defer=0,pending=0,previousMode='',lastSize='';
  function resizing(){
    defer=Date.now()+130;
    clearTimeout(pending);pending=setTimeout(sync,140);
  }
  function sync(){
    const stream=Lite.stream;
    const button=$('qual');
    button.hidden=!(enabled&&stream);
    const level=stream?.level||'';
    button.disabled=!stream?.nativeVideo||!level||level==='Auto';
    const display=level||(stream?.nativeVideo?'…':'Auto');
    if(button.firstChild.textContent!==display){
      button.firstChild.textContent=display;
      button.setAttribute('aria-label','Chất lượng video '+display);
    }
    const visible=!!(enabled&&stream&&(wide.matches||!root.classList.contains('open')));
    if(!visible)large=false;
    root.classList.toggle('screen',visible);
    root.classList.toggle('large',large);
    const mode=String(visible)+'/'+large;
    const size=innerWidth+'x'+innerHeight;
    if(visible&&mode===previousMode){
      if(size!==lastSize&&defer===0)resizing();
      lastSize=size;
      if(Date.now()<defer)return;
      defer=0;
    }else{
      clearTimeout(pending);defer=0;
    }
    previousMode=mode;lastSize=size;
    const rect=cover.getBoundingClientRect(),p=$('player').getBoundingClientRect();
    const state={visible,large,w:innerWidth,h:innerHeight,x:rect.x,y:rect.y,width:rect.width,height:rect.height,
      top:large?0:p.top,bottom:large?innerHeight:p.bottom};
    const key=JSON.stringify(state);
    if(box!==key){box=key;Lite.send('box',state)}
  }
  function zoom(on){large=!!(on&&enabled);sync();cover.setAttribute('aria-label',large?'Điều khiển video':enabled?'Phóng to video':'Ảnh bìa')}
  function set(on){
    const keep=large&&enabled&&on;
    enabled=!!on;$('video').setAttribute('aria-pressed',String(enabled));
    $('video').innerHTML=icon(enabled?'headset':'video')+(enabled?'Chỉ nghe':'Video');
    zoom(keep);
  }
  $('qual').onclick=()=>{
    if(!enabled||!Lite.stream?.nativeVideo||$('qual').disabled)return;
    Lite.send('quality',{key:Lite.stream.key});
  };
  Lite.on('quality',q=>{
    if(!Lite.stream||Lite.stream.key!==q.key)return;
    Lite.stream.level=q.level;sync();
  });
  new ResizeObserver(sync).observe(cover);
  $('player').addEventListener('scroll',sync,{passive:true});
  window.addEventListener('resize',resizing);
  Lite.on('zoom',value=>zoom(value===true));
  return {get enabled(){return enabled},get large(){return large},sync,set,expand:()=>zoom(!large)};
}