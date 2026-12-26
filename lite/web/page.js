'use strict';
const Page=(()=>{
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  function session(doc){
    // Only inspect YouTube's own visible account controls and login flag.
    // A redirect from accounts.google.com alone is not proof of sign-in.
    if(doc.querySelector('#avatar-btn img, ytd-topbar-menu-button-renderer #avatar-btn, ytm-topbar-menu-button-renderer img[src*="yt3."], ytm-pivot-bar-item-renderer[tab-identifier="FElibrary"] img[src*="yt3."], ytm-mobile-topbar-renderer img[src*="yt3."], ytm-account-item-renderer .account-photo'))return true;
    if(doc.querySelector('ytd-masthead a[href*="/signin"],ytm-mobile-topbar-renderer a[href*="/signin"],#masthead a[href*="/signin"]'))return false;
    for(const script of doc.querySelectorAll('script:not([src])')){
      const text=script.textContent;
      const flag=text.match(/["']LOGGED_IN["']\s*:\s*(true|false)/);
      if(flag)return flag[1]==='true';
    }
    return null;
  }
  function media(doc){
    return doc.querySelector('#movie_player video.html5-main-video,#movie_player video:not(.html5-ad-video)')||
      doc.querySelector('#player-container-id video,ytm-player video,video.html5-main-video')||
      Array.from(doc.querySelectorAll('video')).find(v=>!v.closest('ytm-reel-item-renderer,ytm-video-preview,ytd-video-preview,#inline-preview-player'));
  }
  async function rendered(kind,valid){
    let best,stable=0;
    for(let attempt=0;attempt<32&&valid();attempt++){
      if(document.readyState!=='loading'){
        const result=LT.anchors(document,kind);
        if(result.rows.length){
          if(best&&result.rows.length===best.rows.length)stable++;else stable=0;
          if(!best||result.rows.length>=best.rows.length)best=result;
          if(stable>=2)return best;
        }
        if(attempt===0||attempt===6){
          for(const script of document.querySelectorAll('script:not([src])')){
            const html=script.textContent;
            if(!html.includes('ytInitialData'))continue;
            const parsed=LT.htmlResult(html,kind);
            if(parsed.rows.length)return parsed;
          }
        }
      }
      await wait(300);
    }
    return best||{rows:[],error:'Trang YouTube chưa trả về nội dung đọc được. Kiểm tra quyền xem hoặc mở trang gốc.'};
  }
  function videoId(){
    const u=new URL(location.href);
    const key=u.searchParams.get('v')||u.pathname.match(/^\/(?:shorts|live)\/([\w-]+)/)?.[1];
    return LT.vid(key)?key:null;
  }
  function fallbackId(track){
    if(!track)return null;
    for(const key of [track.id,track.videoId,track.url,track.href]){
      if(LT.vid(key))return key;
      if(typeof key==='string'){
        const parsed=LT.link(key);
        if(parsed?.kind==='video')return parsed.key;
        if(parsed?.seed)return parsed.seed;
      }
    }
    return null;
  }
  return {session,media,rendered,videoId,fallbackId};
})();
