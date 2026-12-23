'use strict';
function createStage(root,$,wide){
  let film=null,box='',parents=[],large=false,enabled=false;
  const doc=document.documentElement;
  const cover=$('cover'),hole=$('hole');
  function clear(){
    doc.removeAttribute('data-lt-stage');
    if(film)film.removeAttribute('data-lt-film');
    for(const el of parents)el.removeAttribute('data-lt-parent');
    for(const key of ['x','y','w','h'])doc.style.removeProperty('--lt-'+key);
    parents=[];film=null;box='';
    root.classList.remove('screen','large');
  }
  function place(){
    if(!film)return;
    const bounds=$('player').getBoundingClientRect();
    const r=cover.getBoundingClientRect();
    const rect=large?[0,0,innerWidth,innerHeight]:[r.x,r.y,r.width,r.height];
    const next=rect.join(',')+'/'+bounds.y+'/'+bounds.bottom;
    if(box===next)return;
    box=next;
    const [x,y,w,h]=rect;
    for(const [i,key] of ['x','y','w','h'].entries())doc.style.setProperty('--lt-'+key,rect[i]+'px');
    const top=large?0:Math.max(bounds.y,y),bottom=large?h:Math.min(bounds.bottom,y+h);
    const sky=$('sky').style;
    sky.setProperty('--x',x+'px');sky.setProperty('--y',top+'px');
    sky.setProperty('--end',x+w+'px');sky.setProperty('--bot',Math.max(top,bottom)+'px');
    Object.assign(hole.style,{left:x+'px',top:top+'px',width:w+'px',height:Math.max(0,bottom-top)+'px'});
  }
  function sync(){
    const v=enabled&&Page.videoId()&&!root.classList.contains('web')&&
      (wide.matches||!root.classList.contains('open'))&&Page.media(document);
    if(!v){if(film)clear();return}
    if(film!==v||parents[0]!==v.parentElement){
      clear();film=v;film.setAttribute('data-lt-film','');
      for(let el=v.parentElement;el&&el!==doc;el=el.parentElement){
        el.setAttribute('data-lt-parent','');parents.push(el);
      }
      doc.setAttribute('data-lt-stage','');
    }
    root.classList.add('screen');
    root.classList.toggle('large',large);
    place();
  }
  function zoom(on){
    large=!!(on&&film);sync();
    cover.setAttribute('aria-label',large?'Thu nhỏ video':enabled?'Phóng to video':'Ảnh bìa');
  }
  function set(on){
    enabled=!!on;
    $('video').setAttribute('aria-pressed',String(enabled));
    $('video').innerHTML=icon(enabled?'headset':'video')+(enabled?'Chỉ nghe':'Video');
    zoom(false);
  }
  new ResizeObserver(place).observe(cover);
  $('player').addEventListener('scroll',place,{passive:true});
  window.addEventListener('resize',sync);
  window.addEventListener('keydown',e=>{if(large&&e.key==='Escape')zoom(false)});
  return {get enabled(){return enabled},sync,set,expand:()=>zoom(!large)};
}
