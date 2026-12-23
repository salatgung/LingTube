'use strict';
browser.runtime.onMessage.addListener((request,sender)=>{
  if(sender.id!==browser.runtime.id||request?.action!=='read')return;
  return (async()=>{
    const {kind,key,seed}=request;
    const path=LT.path(kind,key,seed);
    let reason='Chưa đọc được danh sách từ trang YouTube.';
    for(const origin of ['https://m.youtube.com','https://www.youtube.com']){
      const controller=new AbortController();
      const timeout=setTimeout(()=>controller.abort(),5200);
      try{
        const response=await fetch(origin+path,{credentials:'include',cache:'no-store',signal:controller.signal});
        if(!response.ok){
          reason='YouTube trả về lỗi '+response.status+'.';
          if(response.status===429)break;
          continue;
        }
        if(response.url&&/\/\/(accounts|consent)\./.test(response.url)){
          reason='YouTube yêu cầu xác nhận hoặc đăng nhập.';continue;
        }
        const result=LT.htmlResult(await response.text(),kind);
        if(result.rows.length)return result;
      }catch(e){reason=e.name==='AbortError'?'Quá thời gian tải.':'Không tải được trang YouTube.'}
      finally{clearTimeout(timeout)}
    }
    return {error:reason,rows:[]};
  })();
});
