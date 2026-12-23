'use strict';
// Crossfade two cover samples. The soft layer follows the last title line.
function createAmbient(root,$){
  const layers=[$('skyA'),$('skyB')],sample=document.createElement('canvas');
  function anchorBackdrop(){
    const bottom=$('title').getBoundingClientRect().bottom-root.getBoundingClientRect().top;
    if($('title').getClientRects().length)$('sky').style.setProperty('--end-title',Math.max(0,bottom)+'px');
  }
  const observer=new ResizeObserver(anchorBackdrop);
  for(const el of [root,$('title'),$('inner'),$('upnext')])observer.observe(el);
  $('player').addEventListener('scroll',anchorBackdrop,{passive:true});
  let photo=$('photo'),prior=$('prior');
  const shutter=$('shutter'),caption=$('caption'),outgoing=$('outgoing');
  const duration=720,meet=.42;
  let swap=null;
  const ease='cubic-bezier(.16,.74,.24,1)';
  let index=0,id='',pending=null,timeout=0;
  function animate(el,frames,duration,easing=ease){
    for(const effect of el.getAnimations())effect.cancel();
    return el.animate(frames,{duration,easing});
  }
  function clearPalette(){
    for(const key of ['--hue','--sun','--daylight','--moon'])root.style.removeProperty(key);
  }
  function palette(ctx){
    let pixels;
    try{pixels=ctx.getImageData(0,0,64,36).data}catch{clearPalette();return}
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
    root.style.setProperty('--hue',String(hue));
    root.style.setProperty('--sun','hsl('+hue+' 79% 23%)');
    root.style.setProperty('--daylight','hsl('+hue+' 86% 35%)');
    root.style.setProperty('--moon','hsl('+hue+' 92% 78%)');
  }
  function tint(img){
    const next=layers[1-index],last=layers[index],opacity=Number(getComputedStyle(last).opacity);
    sample.width=64;sample.height=36;
    const ctx=sample.getContext('2d',{willReadFrequently:true});
    const h=Math.min(img.naturalHeight,img.naturalWidth*9/16);
    ctx.drawImage(img,0,(img.naturalHeight-h)/2,img.naturalWidth,h,0,0,64,36);
    palette(ctx);
    const dst=next.getContext('2d');dst.clearRect(0,0,next.width,next.height);
    // Filter the cover only once per track. Overscan prevents pale edges.
    dst.filter='blur(1.15px)';
    dst.drawImage(img,0,(img.naturalHeight-h)/2,img.naturalWidth,h,-8,-4.5,next.width+16,next.height+9);
    dst.filter='none';
    index=1-index;
    // Keep the old sky underneath while the new one fades over it.
    last.after(next);
    last.style.opacity='0';next.style.opacity='1';
    animate(last,[{opacity},{opacity,offset:.95},{opacity:0}],duration,'linear');
    animate(next,[{opacity:0},{opacity:1}],duration,'ease-in-out');
  }
  function light(direction){
    const from=direction===1?'-114%':'238%',to=direction===1?'238%':'-114%';
    animate($('beam'),[{transform:'translateX('+from+')',opacity:0},{opacity:1,offset:.28},
      {opacity:1,offset:.68},{transform:'translateX('+to+')',opacity:0}],duration,'ease-in-out');
  }
  function moveQueue(direction){
    if(!root.classList.contains('open')){
      for(const el of [$('rows'),$('upnext')])animate(el,[{opacity:.23,transform:'translateY('+(direction*44)+'px)'},{opacity:1,transform:'none'}],460);
    }
  }
  function conceal(img){
    img.hidden=true;img.removeAttribute('src');
  }
  function transition(direction){
    // Both edges meet just before the cover switches. The second half
    // contracts each panel toward the seam, without distorting either photo.
    shutter.classList.toggle('reverse',direction<0);
    animate(shutter,[{opacity:0},{opacity:1,offset:.18},{opacity:1,offset:.9},{opacity:0}],duration,'linear');
    for(const [blade,side] of [[$('bladeL'),-1],[$('bladeR'),1]]){
      const full='translateX(0%) scaleX(1)';
      animate(blade,[
        {transform:'translateX('+(side*100)+'%) scaleX(1)',easing:'ease-in-out'},
        {transform:full,offset:meet-.01},
        {transform:full,offset:meet+.01,easing:'ease-in-out'},
        {transform:'translateX(0%) scaleX(0)'}
      ],duration,'linear');
    }
    animate($('seam'),[{opacity:0,offset:.35},{opacity:1,offset:.44},
      {opacity:1,offset:.83},{opacity:0,offset:.99}],duration,'linear');
    animate(outgoing,[{opacity:1},{opacity:1,offset:.15},{opacity:0,offset:meet},{opacity:0}],duration,'linear');
    animate(caption,[{opacity:0},{opacity:0,offset:meet},{opacity:1,offset:.77},{opacity:1}],duration,'linear');
    const old=prior;
    old.style.opacity='0';
    swap=animate(old,[{opacity:1},{opacity:1,offset:meet-.005},{opacity:0,offset:meet},{opacity:0}],duration,'linear');
    swap.onfinish=()=>{conceal(old);swap=null};
    light(direction);
  }
  function load(next,direction=1){
    if(next===id)return;
    id=next;
    moveQueue(direction);
    if(pending){pending.onload=pending.onerror=null;pending.removeAttribute('src');pending=null}
    clearTimeout(timeout);
    // Rapid skips resume from whichever cover was visible, even mid-wipe.
    const keepOld=swap&&swap.currentTime<duration*meet;
    if(swap){swap.onfinish=null;swap.cancel();swap=null}
    for(const el of [shutter,...shutter.children,caption,outgoing,photo,$('beam')]){
      for(const effect of el.getAnimations())effect.cancel();
    }
    if(!keepOld&&!photo.hidden){
      conceal(prior);
      [prior,photo]=[photo,prior];
      prior.id='prior';photo.id='photo';
    }
    conceal(photo);
    prior.style.opacity=photo.style.opacity='';
    if(!keepOld&&caption.style.opacity!=='0'){
      outgoing.firstElementChild.textContent=$('title').textContent;
      outgoing.lastElementChild.textContent=$('artist').textContent;
    }
    outgoing.style.opacity='1';caption.style.opacity='0';
    let started=false;
    function begin(){
      if(started)return;
      started=true;clearTimeout(timeout);
      outgoing.style.opacity='';caption.style.opacity='';
      transition(direction);
    }
    function reset(){
      if(started)return;
      clearPalette();
      for(const el of layers){
        const opacity=Number(getComputedStyle(el).opacity);
        el.style.opacity='0';
        animate(el,[{opacity},{opacity:0}],duration,'ease-in-out');
      }
      begin();
    }
    if(!next){reset();return}
    // Bound the wait for the incoming palette. A slow CDN must never hold
    // the old title or replay the shutter when the artwork eventually loads.
    timeout=setTimeout(reset,250);
    // Each candidate must be large enough to rule out YouTube's tiny missing-art tile.
    // Only the now-playing cover uses maxres. Use the same image for display and sampling.
    const choices=[['maxresdefault',640],['sddefault',600],['hqdefault',450],['mqdefault',300]];
    function request(i,anonymous=true){
      if(i>=choices.length){pending=null;reset();return}
      const [name,minWidth]=choices[i];
      const img=pending=new Image();
      img.decoding='async';img.fetchPriority='high';
      if(anonymous)img.crossOrigin='anonymous';
      const settle=ok=>{
        if(pending!==img||id!==next)return;
        img.onload=img.onerror=null;
        if(ok&&img.naturalWidth>=minWidth&&img.naturalHeight>=165){present(img);return}
        // A CDN can allow display but deny pixel sampling. Keep HD in that case.
        if(!ok&&anonymous&&i===0)request(i,false);
        else request(i+1,i+1<choices.length-1);
      };
      img.onload=()=>settle(true);
      img.onerror=()=>settle(false);
      img.src='https://i.ytimg.com/vi/'+next+'/'+name+'.jpg';
    }
    function present(img){
      pending=null;
      const late=started;
      try{tint(img)}catch{clearPalette()}
      img.alt='';img.id='photo';photo.replaceWith(img);photo=img;
      if(!late&&prior.hidden)animate(photo,[{opacity:0},{opacity:0,offset:meet-.005},{opacity:1,offset:meet},{opacity:1}],duration,'linear');
      if(late)animate(photo,[{opacity:0},{opacity:1}],220,'ease-out');
      begin();
    }
    request(0);
  }
  return {load};
}
