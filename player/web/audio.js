'use strict';
// Android owns playback. This page subscribes while visible and can be replaced.
function createAudio(onFallback,onUpdate,queueInfo,trackFor){
  let active=null,revision=0;
  const send=async payload=>{
    if(typeof browser.runtime.sendNativeMessage!=='function')return null;
    let timer;
    try{
      const data=await Promise.race([
        browser.runtime.sendNativeMessage('lingtube','audio:'+JSON.stringify(payload)),
        new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('timeout')),3500)})
      ]);
      return typeof data==='string'?JSON.parse(data):data;
    }catch{return null}
    finally{clearTimeout(timer)}
  };
  function silenceWeb(){
    const v=Page.media(document);
    if(v&&!v.paused)v.pause();
  }
  class Session extends EventTarget{
    constructor(track,quality,ms,paused,duration=0){
      super();
      this.id=track.id;this.track=track;this.quality=quality;
      this.token=Date.now().toString(36)+'_'+Math.random().toString(36).slice(2);
      this.ms=ms;this.paused=paused;this.phase='loading';
      this.duration=duration;this.revision=0;
    }
    get ended(){return this.phase==='ended'}
    get currentTime(){return this.ms/1000}
    set currentTime(sec){
      if(Number.isFinite(sec)){
        this.ms=Math.max(0,Math.round(sec*1000));this.command('seek');
      }
    }
    play(){this.paused=false;return this.command('resume')}
    pause(){this.paused=true;return this.command('pause')}
    schedule(){
      clearTimeout(this.timer);
      if(!document.hidden&&active===this)this.timer=setTimeout(()=>this.command('status'),this.paused?1600:this.phase==='loading'?500:950);
    }
    apply(s){
      if(s.nativeSession&&LT.vid(s.id)&&s.id!==this.id){
        this.id=s.id;this.track=trackFor(s.id);this.duration=0;this.phase="loading";
      }
      this.sequence=s.sequence;
      this.fromVideo=!!s.fromVideo;
      if(Number.isFinite(s.ms))this.ms=s.ms;
      if(Number.isFinite(s.duration)&&s.duration>0)this.duration=s.duration/1000;
      this.reconnecting=!!s.reconnecting&&s.phase==='loading';
      if(s.title)this.track.title=s.title.normalize("NFC");
      if(s.author)this.track.author=s.author.normalize("NFC");
      if(s.phase==='failed'){
        const first=this.phase!=='failed';
        this.phase='failed';
        if(first)onFallback(this);
        if(active===this)this.schedule();
        return;
      }
      this.phase=s.phase;this.paused=!!s.paused;
      this.codec=s.codec;this.rate=s.rate;
      if(this.ended||s.phase==='expired')this.paused=true;
      onUpdate(this,s);
      // Only legacy players rely on the document to advance the queue.
      if(this.ended&&!s.nativeSession){this.dispatchEvent(new Event('ended'));return}
      if(s.phase!=='expired')this.schedule();
    }
    async command(op){
      clearTimeout(this.timer);
      const rev=++this.revision;
      const extra=op==='start'?{...queueInfo(),duration:Math.round(1000*this.duration),title:this.track.title?.slice(0,300),author:this.track.author?.slice(0,150)}:{};
      const s=await send({op,token:this.token,id:this.id,quality:this.quality,ms:this.ms,paused:this.paused,sequence:this.sequence,...extra});
      if(active!==this||rev!==this.revision)return;
      if(!s?.phase&&op==='status'){this.schedule();return}
      this.apply(s?.phase?s:{phase:'failed'});
    }
  }
  function detach(){
    revision++;
    if(active)clearTimeout(active.timer);
    active=null;
  }
  function stop(){
    const old=active;
    detach();
    if(old)send({op:'stop',token:old.token});
  }
  function start(track,quality,ms=0,paused=false,duration=0){
    if(active?.id===track.id&&active.duration>0)duration=active.duration;
    detach();active=new Session(track,quality,ms,paused,duration);
    silenceWeb();
    active.command('start');
  }
  async function attach(bookmark,quality){
    if(active){if(active.phase!=='expired')await active.command('status');return}
    const rev=++revision;
    const s=await send({op:'attach',bookmark,quality});
    if(rev!==revision||active||!s?.nativeSession||!LT.vid(s.id)||!s.token)return;
    active=new Session(trackFor(s.id),s.quality||quality,s.ms,!!s.paused);
    active.token=s.token;
    silenceWeb();
    active.apply(s);
  }
  function syncQueue(){
    if(active)send({op:'queue',token:active.token,...queueInfo()});
  }
  document.addEventListener('play',event=>{
    if(active&&event.target instanceof HTMLMediaElement)event.target.pause();
  },true);
  window.addEventListener('pagehide',detach);
  return {get active(){return active},start,stop,attach,syncQueue,layout:()=>send({op:'layout'}),fallback:()=>send({op:'fallback'}),web:data=>send({op:'web',...data})};
}
