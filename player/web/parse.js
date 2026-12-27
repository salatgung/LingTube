'use strict';
const LT=(()=>{
  const vid=s=>typeof s==='string'&&/^[\w-]{11}$/.test(s);
  const lid=s=>typeof s==='string'&&/^[\w-]{2,120}$/.test(s)&&!(s in Object.prototype);
  const domains=['youtu.be','youtube.com','www.youtube.com','music.youtube.com','m.youtube.com'];
  const handle=s=>/^@[\p{L}\p{N}\p{M}_.-]{1,80}$/u.test(s);
  function link(raw){
    const text=String(raw||'').trim().replace(/[\u200b-\u200d\ufeff]/g,'').replace(/&amp;/gi,'&');
    if(handle(text))return {kind:'channel',key:text};
    if(lid(text)&&/^(?:(?:PL|OLAK5uy_|RD|UU|FL|UULF)[\w-]{8,110}|WL|LL)$/.test(text))return {kind:'playlist',key:text};
    const part=text.match(/(?:^|[\s<("])((?:https?:\/\/)?(?:(?:(?:www|music|m)\.)?youtube\.com|youtu\.be)\/[^\s<>"']+)/i)?.[1];
    if(!part)return;
    try{
      const url=new URL((/^https?:/i.test(part)?part:'https://'+part).replace(/[),.;!>\]]+$/,''));
      if(!domains.includes(url.hostname)||url.username||url.password)return;
      const path=url.pathname.split('/').filter(Boolean);
      const list=url.searchParams.get('list');
      const id=url.hostname==='youtu.be'?path[0]:['shorts','live','embed'].includes(path[0])?path[1]:url.searchParams.get('v');
      if(lid(list))return {kind:'playlist',key:list,seed:vid(id)?id:''};
      if(vid(id))return {kind:'video',key:id};
      const who=decodeURIComponent(path[0]||'');
      if(handle(who))return {kind:'channel',key:who};
    }catch{}
  }
  function path(kind,key,seed){
    if(kind==='library')return '/feed/playlists';
    if(kind==='playlist'&&lid(key)){
      if(key.startsWith('RD')&&vid(seed))return '/watch?v='+seed+'&list='+key;
      return '/playlist?list='+key;
    }
    if(kind==='channel'&&handle(key))return '/'+encodeURIComponent(key).replace('%40','@')+'/playlists';
    if(kind==='search'&&key.trim())return '/results?search_query='+encodeURIComponent(key.trim().slice(0,180));
    throw Error('Liên kết không hợp lệ');
  }
  // Mobile pages may quote the entire JSON object as a JavaScript string.
  // Decode literal escapes only. Never execute scripts from the response.
  function literal(s,start){
    let out='',from=start+1;
    for(let i=from;i<s.length;i++){
      if(s[i]===s[start])return out+s.slice(from,i);
      if(s[i]!=='\\')continue;
      out+=s.slice(from,i);
      const c=s[++i],n=c==='x'?2:c==='u'?4:0;
      if(n){
        const h=s.slice(i+1,i+1+n);
        if(!/^[\da-f]+$/i.test(h)||h.length!==n)throw Error('escape');
        out+=String.fromCharCode(parseInt(h,16));i+=n;
      }else out+=({n:'\n',r:'\r',t:'\t',f:'\f',b:'\b'}[c]??c);
      from=i+1;
    }
    throw Error('literal');
  }
  function initial(html){
    const re=/(?:\bytInitialData\b|window\[\s*["']ytInitialData["']\s*\]|["']ytInitialData["'])\s*(?:=|:)\s*(?:JSON\.parse\(\s*)?(?=[{"'])/g;
    let match;
    while((match=re.exec(html))){
      const start=re.lastIndex;
      try{
        if(html[start]!=='{')return JSON.parse(literal(html,start));
        let depth=0,quoted=false;
        for(let i=start;i<html.length;i++){
          const c=html[i];
          if(quoted&&c==='\\'){i++;continue}
          if(c==='"')quoted=!quoted;
          if(quoted)continue;
          if(c==='{')depth++;
          if(c==='}'&&!--depth)return JSON.parse(html.slice(start,i+1));
        }
      }catch{}
    }
    throw Error('Không đọc được dữ liệu trang.');
  }
  const label=x=>String(x?.simpleText||x?.content||(Array.isArray(x?.runs)&&x.runs.map(r=>r?.text).join(''))||(typeof x==='string'?x:'')||'').trim().slice(0,190);
  const lists=kind=>kind==='channel'||kind==='library';
  function parse(data,kind){
    const rows=[],seen=new Set(),wantList=lists(kind);
    let more=false;
    function add(id,title,author,list,duration){
      if(!title||seen.has(id)||!(list?lid(id):vid(id))||wantList!==list)return;
      seen.add(id);rows.push({id,title,author,list,...(/^\d{1,3}(:\d{2}){1,2}$/.test(duration)?{duration}:{})});
    }
    function walk(o){
      if(!o||typeof o!=='object'||o.adSlotRenderer||o.promotedSparklesWebRenderer)return;
      const video=o.videoRenderer||o.playlistVideoRenderer||o.compactVideoRenderer||o.videoWithContextRenderer||o.playlistPanelVideoRenderer||o.gridVideoRenderer||o.videoCardRenderer;
      const pl=o.playlistRenderer||o.gridPlaylistRenderer||o.compactPlaylistRenderer||o.playlistCardRenderer;
      if(video){
        if(video.isPlayable!==false)add(video.videoId||video.navigationEndpoint?.watchEndpoint?.videoId,label(video.title||video.headline),label(video.shortBylineText||video.ownerText||video.longBylineText||video.channelName),false,label(video.lengthText||video.thumbnailOverlays?.find(t=>t.thumbnailOverlayTimeStatusRenderer)?.thumbnailOverlayTimeStatusRenderer.text));
        return;
      }
      if(pl){add(pl.playlistId,label(pl.title),label(pl.shortBylineText),true);return}
      const mv=o.lockupViewModel||o.listItemViewModel;
      if(mv){
        const meta=mv.metadata?.lockupMetadataViewModel||mv.metadata;
        const command=mv.rendererContext?.commandContext?.onTap?.innertubeCommand||mv.onTap?.innertubeCommand;
        const browse=command?.browseEndpoint?.browseId;
        const isList=String(mv.contentType).includes('PLAYLIST')||!!browse?.startsWith('VL');
        const id=isList?(browse?.startsWith('VL')?browse.slice(2):mv.contentId||command?.watchEndpoint?.playlistId):command?.watchEndpoint?.videoId||mv.contentId;
        add(id,label(meta?.title||mv.title||mv.headline),label(meta?.metadata?.contentMetadataViewModel?.metadataRows?.[0]?.metadataParts?.[0]?.text||mv.subtitle),isList,label(mv.contentImage?.thumbnailViewModel?.overlays?.find(t=>t.thumbnailOverlayBadgeViewModel)?.thumbnailOverlayBadgeViewModel?.thumbnailBadges?.[0]?.thumbnailBadgeViewModel?.text));
        return;
      }
      if(o.continuationItemRenderer)more=true;
      for(const item of Object.values(o))walk(item);
    }
    const body=data.contents||data.response?.contents||data;
    walk(kind==='playlist'&&body.twoColumnWatchNextResults?.playlist?body.twoColumnWatchNextResults.playlist:body);
    const title=label(data.metadata?.playlistMetadataRenderer?.title||data.header?.playlistHeaderRenderer?.title||data.header?.pageHeaderRenderer?.pageTitle||data.header?.pageHeaderRenderer?.content?.pageHeaderViewModel?.title?.dynamicTextViewModel?.text);
    return {title,rows,more};
  }
  function anchors(doc,kind){
    const rows=[],seen=new Set(),wantList=lists(kind);
    const items=doc.querySelectorAll('a[href*="/watch?"],a[href*="/playlist?"],a[href*="/shorts/"],a[href*="/live/"]');
    for(const a of items){
      let u;
      try{u=new URL(a.getAttribute('href'),'https://m.youtube.com/')}catch{continue}
      if(!domains.includes(u.hostname))continue;
      const id=wantList?u.searchParams.get('list'):u.searchParams.get('v')||u.pathname.match(/^\/(?:shorts|live)\/([\w-]+)/)?.[1];
      if(!(wantList?lid(id):vid(id))||seen.has(id))continue;
      const box=a.closest('ytm-playlist-video-renderer,ytm-video-with-context-renderer,ytm-compact-video-renderer,ytm-playlist-panel-video-renderer,ytm-compact-playlist-renderer,yt-lockup-view-model,ytd-video-renderer,ytd-playlist-video-renderer,ytd-grid-playlist-renderer,ytd-compact-video-renderer')||a;
      const text=box.querySelector('#video-title,h3,h4,.media-item-headline,.compact-media-item-headline,.yt-lockup-metadata-view-model__title')?.textContent||a.getAttribute('title')||a.getAttribute('aria-label')||a.textContent||box.querySelector('img')?.alt;
      const title=label(text?.replace(/\s+/g,' '));
      if(!title||/^[\d:]+$/.test(title))continue;
      seen.add(id);
      rows.push({id,title,author:label(box.querySelector('#channel-name,.media-item-byline,ytm-badge-and-byline-renderer')?.textContent),list:wantList});
      if(rows.length>=150)break;
    }
    return {rows,title:label(doc.querySelector('meta[property="og:title"]')?.content||doc.title?.replace(/ - YouTube$/,'')),more:rows.length>=100};
  }
  function htmlResult(html,kind){
    let result;
    try{result=parse(initial(html),kind)}catch{}
    if(!result?.rows.length&&typeof DOMParser!=='undefined'&&html.includes('<a ')){
      result=anchors(new DOMParser().parseFromString(html,'text/html'),kind);
    }
    return result||{rows:[]};
  }
  return {link,vid,lid,path,initial,parse,anchors,htmlResult};
})();
