'use strict';
// Sample two fixed-size layers once per cover. The soft layer follows the last title line.
function createAmbient(root,$){
  const layers=[$('skyA'),$('skyB')],sample=document.createElement('canvas');
  function anchorBackdrop(){
    const bottom=$('title').getBoundingClientRect().bottom-root.getBoundingClientRect().top;
    if($('title').getClientRects().length)$('sky').style.setProperty('--end-title',Math.max(0,bottom)+'px');
  }
  const observer=new ResizeObserver(anchorBackdrop);
  for(const el of [root,$('title'),$('inner'),$('upnext')])observer.observe(el);
  let frame=0;
  $('player').addEventListener('scroll',()=>{
    if(!frame)frame=requestAnimationFrame(()=>{frame=0;anchorBackdrop()});
  },{passive:true});
  let photo=$('photo'),prior=$('prior'),pending=null,id='',timeout=0;
  const shutter=$('shutter');
  const effects=new Set();
  function animate(el,frames,duration,finish){
    const a=el.animate(frames,{duration,easing:'linear'});
    effects.add(a);
    a.onfinish=()=>{effects.delete(a);finish?.()};
  }
  function conceal(el){el.hidden=true;el.removeAttribute('src')}
  function settle(){
    for(const a of effects){a.onfinish=null;a.cancel()}
    effects.clear();conceal(prior);
  }
  function clearPalette(){
    for(const key of ['--hue','--sun','--daylight','--moon'])root.style.removeProperty(key);
  }
  function palette(ctx){
    let pixels;
    try{pixels=ctx.getImageData(0,0,64,36).data}catch{return null}
    let r=0,g=0,b=0,weight=0;
    for(let i=0;i<pixels.length;i+=16){
      const x=pixels[i],y=pixels[i+1],z=pixels[i+2];
      const high=Math.max(x,y,z),low=Math.min(x,y,z);
      if(high<45||low>222||high-low<15)continue;
      const w=(high-low)*(i>pixels.length*.52?1.8:1);
      r+=x*w;g+=y*w;b+=z*w;weight+=w;
    }
    const hi=Math.max(r,g,b),d=hi-Math.min(r,g,b);
    let hue=166;
    if(weight&&d/weight>10){
      const h=60*(hi===r?(g-b)/d:hi===g?2+(b-r)/d:4+(r-g)/d);
      hue=(h+360)%360;
    }
    return hue;
  }
  // Draw both backgrounds off screen. A skipped request never changes visible pixels.
  let buffers=null;
  function prepare(img){
    sample.width=64;sample.height=36;
    const ctx=sample.getContext('2d',{willReadFrequently:true});
    const h=Math.min(img.naturalHeight,img.naturalWidth*9/16);
    ctx.drawImage(img,0,(img.naturalHeight-h)/2,img.naturalWidth,h,0,0,64,36);
    const hue=palette(ctx);
    if(!buffers)buffers=layers.map(()=>document.createElement('canvas'));
    for(let i=0;i<layers.length;i++){
      const buffer=buffers[i];
      buffer.width=layers[i].width;buffer.height=layers[i].height;
      const dst=buffer.getContext('2d');
      dst.filter=i===0?'blur(1.15px)':'blur(3.5px)';
      dst.drawImage(img,0,(img.naturalHeight-h)/2,img.naturalWidth,h,-12,-6.75,buffer.width+24,buffer.height+13.5);
    }
    return hue;
  }
  function publish(hue){
    if(hue==null)clearPalette();
    else{
      root.style.setProperty('--hue',String(hue));
      root.style.setProperty('--sun','hsl('+hue+' 79% 23%)');
      root.style.setProperty('--daylight','hsl('+hue+' 86% 35%)');
      root.style.setProperty('--moon','hsl('+hue+' 92% 78%)');
    }
    for(let i=0;i<layers.length;i++){
      const dst=layers[i].getContext('2d');
      dst.globalCompositeOperation='copy';dst.drawImage(buffers[i],0,0);
      layers[i].style.opacity='1';
    }
  }
  function transition(direction){
    const old=prior;
    if(old.hidden)return;
    old.style.opacity='0';
    const done=()=>conceal(old);
    if(root.classList.contains('split')||matchMedia('(prefers-reduced-motion: reduce)').matches){done();return}
    if(innerWidth<760){
      animate(old,[{opacity:1},{opacity:0}],180,done);
      return;
    }
    shutter.classList.toggle('reverse',direction<0);
    animate(shutter,[{opacity:0},{opacity:1,offset:.18},{opacity:1,offset:.9},{opacity:0}],300);
    for(const [blade,side] of [[$('bladeL'),-1],[$('bladeR'),1]]){
      const full='translateX(0%) scaleX(1)';
      animate(blade,[{transform:'translateX('+(side*100)+'%) scaleX(1)',easing:'ease-in-out'},
        {transform:full,offset:.40},{transform:full,offset:.44,easing:'ease-in-out'},
        {transform:'translateX(0%) scaleX(0)'}],300);
    }
    animate(old,[{opacity:1},{opacity:1,offset:.41},{opacity:0,offset:.42},{opacity:0}],300,done);
  }
  function load(next,direction=1){
    if(next===id)return;
    id=next;settle();clearTimeout(timeout);
    function cancel(){
      if(pending){pending.onload=pending.onerror=null;pending.removeAttribute('src');pending=null}
    }
    cancel();
    function reset(){
      cancel();clearTimeout(timeout);clearPalette();conceal(photo);
      for(const layer of layers)layer.style.opacity='0';
    }
    if(!next){reset();return}
    // Never clear the displayed cover just because the CDN is slow.
    timeout=setTimeout(reset,12000);
    const width=Math.min(root.classList.contains('split')?640:1280,$('cover').clientWidth*(devicePixelRatio||1));
    const choices=[['maxresdefault',640],['sddefault',600],['hqdefault',450],['mqdefault',300]]
      .slice(width<=320?3:width<=480?2:width<=700?1:0);
    function request(i,anonymous=true){
      if(i>=choices.length){reset();return}
      const [name,minWidth]=choices[i];
      const img=pending=new Image();
      img.decoding='async';img.fetchPriority='high';
      if(anonymous)img.crossOrigin='anonymous';
      const ready=async ok=>{
        if(pending!==img)return;
        img.onload=img.onerror=null;
        if(ok&&img.naturalWidth>=minWidth&&img.naturalHeight>=165){
          try{await img.decode()}catch{if(!img.naturalWidth)ok=false}
          if(pending!==img||next!==id)return;
          if(ok){
            clearTimeout(timeout);
            let hue,prepared=false;
            try{hue=prepare(img);prepared=true}catch{}
            requestAnimationFrame(()=>{
              if(pending!==img||next!==id)return;
              pending=null;
              if(prepared)publish(hue);
              else{clearPalette();for(const layer of layers)layer.style.opacity='0'}
              img.alt='';prior.replaceWith(img);
              prior=photo;prior.id='prior';photo=img;photo.id='photo';
              transition(direction);
            });
            return;
          }
        }
        if(!ok&&anonymous&&(i===0||i===choices.length-1))request(i,false);
        else request(i+1);
      };
      img.onload=()=>ready(true);img.onerror=()=>ready(false);
      img.src='https://i.ytimg.com/vi/'+next+'/'+name+'.jpg';
    }
    request(0);
  }
  return {load,settle};
}
