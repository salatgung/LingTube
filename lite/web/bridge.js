'use strict';
if(!Object.hasOwn)Object.hasOwn=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
if(!window.queueMicrotask)window.queueMicrotask=f=>Promise.resolve().then(f);
if(!Element.prototype.replaceChildren)Element.prototype.replaceChildren=function(...nodes){this.textContent='';this.append(...nodes)};
const Lite=(()=>{
  const pending=new Map(),events=new EventTarget();
  let seq=0,port,init;
  const ready=new Promise(r=>init=r);
  function emit(name,data){events.dispatchEvent(new CustomEvent(name,{detail:data}))}
  function on(name,fn){events.addEventListener(name,e=>fn(e.detail))}
  window.addEventListener('message',e=>{
    if(port||e.data!=='lt-init'||!e.ports?.length)return;
    port=e.ports[0];
    port.onmessage=msg=>{
      const data=JSON.parse(msg.data);
      if(data.event){emit(data.event,data.value);return}
      const task=pending.get(data.id);if(!task)return;
      clearTimeout(task.timer);pending.delete(data.id);task.done(data.value);
    };
    init();
  });
  async function ask(op,body={},limit=16000){
    await ready;
    return new Promise(done=>{
      const id=++seq;
      const timer=setTimeout(()=>{pending.delete(id);done(null)},limit);
      pending.set(id,{done,timer});
      port.postMessage(JSON.stringify({id,op,body}));
    });
  }
  async function send(op,body={}){await ready;port.postMessage(JSON.stringify({op,body}))}
  let dirty={},timer;
  function flush(){
    if(timer)clearTimeout(timer);timer=0;
    const patch=dirty;dirty={};if(Object.keys(patch).length)send('save',patch);
  }
  function save(patch){
    Object.assign(dirty,patch);if(!timer)timer=setTimeout(flush,75);return Promise.resolve();
  }
  window.addEventListener('pagehide',flush);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)flush()});
  let session=null;
  class Stream extends EventTarget{
    constructor(t,ms,paused,seconds){
      super();this.id=t.id;this.title=t.title;this.at=ms/1000;this.duration=seconds;this.paused=paused;this.ended=false;this.readyState=0;
      this.key=++seq;
    }
    get currentTime(){return this.at}
    set currentTime(sec){this.at=sec;send('control',{key:this.key,action:'seek',sec})}
    play(){this.paused=false;this.ended=false;this.error=null;return send('control',{key:this.key,action:'play'})}
    pause(){this.paused=true;send('control',{key:this.key,action:'pause'})}
  }
  function stop(){if(session){session=null;send('stopWeb')}}
  function watch(t,ms,paused,seconds,video,quality){
    session=new Stream(t,ms,paused,seconds);
    session.nativeVideo=video;
    send('watch',{video,quality,key:session.key,id:t.id,ms,paused,title:t.title,author:t.author,duration:Math.round(seconds*1000)});
  }
  on('media',s=>{
    if(!session||s.key!==session.key)return;
    const ended=!session.ended&&s.ended;
    Object.assign(session,s);
    if(ended)session.dispatchEvent(new Event('ended'));
    emit('update');
  });
  return {ask,send,on,save,watch,stop,get stream(){return session},account:null,online:true};
})();
const browser={
 storage:{local:{get:async()=>await Lite.ask('restore')||{},set:Lite.save}},
 runtime:{
    getURL:name=>name,
    sendNativeMessage:(_,msg)=>msg.startsWith('audio:')?Lite.ask('audio',JSON.parse(msg.slice(6)),3500):Lite.send(msg),
    sendMessage:q=>Lite.ask('read',q,21000),
    getManifest:()=>({version:'0.9.4'})
 }
};