package vn.lingtube.preview;

import android.webkit.*;
import android.net.Uri;
import android.graphics.*;
import android.view.*;
import android.widget.*;
import android.os.*;
import org.json.*;
import java.util.*;

/** Isolated remote views. Only snapshots are read, no native JS interface. */
final class WebPlayer implements MediaControls.Owner {
    final BrowserActivity host;
    final Handler main=new Handler(Looper.getMainLooper());
    private final Filters filters;
    private WebView film,reader;
    private FrameLayout surface;
    private VideoEngine video;
    private int dp(int value){return Math.round(value*host.getResources().getDisplayMetrics().density);}
    private MediaControls controls;
    @Override public void transport(String op,long value){
        if(want==null||dead)return;
        try{host.ui.event("transport",new JSONObject().put("op",op).put("value",value).put("key",want.getInt("key")));}
        catch(JSONException ignored){}
    }
    private long lastWebProgress,webTime;
    private String geometry="";
    private void label(String value){
        if(want==null)return;
        try{host.ui.event("quality",new JSONObject().put("key",want.getInt("key")).put("level",value));}
        catch(JSONException ignored){}
    }
    void toggleQuality(int key){
        if(video!=null&&want!=null&&want.optInt("key")==key)video.toggle();
    }
    private LinearLayout sheet;
    private JSONObject want,box,checkpoint;
    private boolean injected,painted,loading,waiting,reading,login,visible,dead,started;
    private int job,attempt,readGen,revision;
    private long deadline,opened;
    private String kind,readUrl;
    private static final String YT="https://m.youtube.com";
    WebPlayer(BrowserActivity a){host=a;filters=new Filters(a);}
    void warm(){
        if(started||dead)return;
        started=true;filters.start(()->main.post(()->{
            if(!dead){style(film);style(reader);}
        }));
    }
    void info(){
        warm();
        new android.app.AlertDialog.Builder(host).setTitle("Orbit · Brave")
            .setMessage((filters.ready()?"Bộ lọc đang hoạt động.":"Bộ lọc đang khởi tạo hoặc chưa sẵn sàng.")+
             "\nEasyList, uBlock filters, Privacy và Quick fixes. Tự kiểm tra cập nhật khi khởi tạo bộ lọc.")
            .setPositiveButton("Đóng",null).show();
    }
    static boolean youtube(Uri u){
        return "https".equals(u.getScheme())&&Arrays.asList("m.youtube.com","www.youtube.com","youtube.com","music.youtube.com").contains(u.getHost());
    }
    static boolean allowed(Uri u){
        return youtube(u)||"https".equals(u.getScheme())&&Arrays.asList("accounts.google.com","accounts.youtube.com","consent.youtube.com","consent.google.com","myaccount.google.com").contains(u.getHost());
    }
    private static boolean youtube(WebView w){return w!=null&&w.getUrl()!=null&&youtube(Uri.parse(w.getUrl()));}
    private void style(WebView w){
        if(!youtube(w))return;
        String css=filters.css(w.getUrl());
        if(!css.isEmpty())w.evaluateJavascript("(()=>{const s=document.createElement('style');s.textContent="+JSONObject.quote(css)+";document.documentElement.appendChild(s)})()",null);
    }
    private WebView create(boolean movie){
        warm();
        WebView w=new WebView(host);
        WebSettings s=w.getSettings();
        s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setMediaPlaybackRequiresUserGesture(!movie);
        w.setBackgroundColor(movie?Color.BLACK:Color.WHITE);
        w.setWebViewClient(new WebViewClient(){
            volatile String origin=YT+"/";
            @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest req){
                if(!req.isForMainFrame())return false;
                Uri uri=req.getUrl();
                if(movie)return !youtube(uri)||want==null||!want.optString("id").equals(uri.getQueryParameter("v"));
                return !allowed(uri);
            }
            @Override public void onPageStarted(WebView v,String url,Bitmap icon){
                origin=url;
                if(v==film){revision++;injected=false;painted=false;v.setAlpha(0);}
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){
                if(r.isForMainFrame()&&!allowed(r.getUrl()))return LocalUi.deny();
                return youtube(Uri.parse(origin))&&filters.block(r,origin)?LocalUi.deny():null;
            }
            @Override public void onPageFinished(WebView v,String url){
                if(v!=film&&v!=reader)return;
                style(v);
                if(v==reader){main.removeCallbacks(scan);main.post(scan);}
            }
            @Override public boolean onRenderProcessGone(WebView v,RenderProcessGoneDetail d){
                if(v==film){failFilm();stop();}
                if(v==reader)endRead(null);
                return true;
            }
        });
        return w;
    }
    void watch(JSONObject request)throws JSONException{
        String id=request.optString("id");
        if(!AudioEngine.validId(id))return;
        stop();
        checkpoint=null;revision++;injected=false;painted=false;attempt=0;loading=false;
        want=new JSONObject().put("id",id).put("key",request.optInt("key")).put("paused",request.optBoolean("paused"))
            .put("checkAccount",true).put("sec",request.optLong("ms")/1000d).put("seek",0).put("play",0);
        {
            surface=new FrameLayout(host);surface.setBackgroundColor(Color.BLACK);
            ProgressBar progress=new ProgressBar(host);
            progress.setTag("busy");
            surface.addView(progress,new FrameLayout.LayoutParams(dp(29),dp(29),Gravity.CENTER));
            View click=new View(host);click.setContentDescription("Phóng to hoặc thu nhỏ video");
            click.setOnClickListener(v->host.ui.event("zoom",true));
            surface.addView(click,new FrameLayout.LayoutParams(-1,-1));
            host.root.addView(surface,new FrameLayout.LayoutParams(2,2));
            if(sheet!=null)sheet.bringToFront();
        }
        controls=MediaControls.claim(host,this);
        place(box);
        if(request.optBoolean("video")){
            video=new VideoEngine(host,surface,request,new VideoEngine.Listener(){
                public void snapshot(JSONObject data){
                    if(data.optInt("readyState")>0)busy(false);
                    host.ui.event("media",data);
                }
                public void label(String value){WebPlayer.this.label(value);}
                public void fallback(long ms,boolean paused){
                    video=null;
                    Diagnostics.event(host,"video_web_fallback");
                    try{want.put("sec",ms/1000d).put("paused",paused);}catch(JSONException ignored){}
                    webFilm();
                }
            });
            video.start();
        }else webFilm();
    }
    private void busy(boolean yes){
        if(surface!=null)surface.findViewWithTag("busy").setVisibility(yes?View.VISIBLE:View.GONE);
    }
    private void webFilm(){
        busy(true);label("Auto");
        try{host.ui.event("media",new JSONObject().put("key",want.getInt("key")).put("nativeVideo",false)
            .put("readyState",0).put("videoWidth",0).put("videoHeight",0));}catch(JSONException ignored){}
        film=create(true);film.setAlpha(0);
        surface.addView(film,0,new FrameLayout.LayoutParams(-1,-1));
        lastWebProgress=SystemClock.elapsedRealtime();webTime=-1;load();
    }
    private void load(){
        main.removeCallbacks(poll);
        waiting=!host.network.route();
        if(waiting){host.notice("Đang chờ kết nối mạng…");return;}
        opened=SystemClock.elapsedRealtime();
        film.loadUrl(YT+"/watch?v="+want.optString("id")+"&autoplay="+(want.optBoolean("paused")?0:1));
        main.postDelayed(poll,360);
    }
    void connection(){
        if(video!=null&&host.network.online)video.start();
        if(film!=null&&host.network.online&&(waiting||!painted&&SystemClock.elapsedRealtime()-opened>8000))load();
    }
    void place(JSONObject rect){
        box=rect;if(surface==null)return;
        boolean show=box!=null&&box.optBoolean("visible")&&box.optDouble("w",0)>0&&box.optDouble("h",0)>0;
        String next=show?rect.toString()+"/"+host.root.getWidth()+"/"+host.root.getHeight():"hidden";
        if(next.equals(geometry))return;
        geometry=next;
        surface.setAlpha(show?1:0);
        if(!show){
            if(surface.getWidth()>2){surface.setTranslationX(-surface.getWidth()-8);return;}
            int width=Math.max(320,host.root.getWidth()/2);
            surface.setLayoutParams(new FrameLayout.LayoutParams(width,width*9/16));
            surface.setTranslationX(-width-8);return;
        }
        float sx=host.root.getWidth()/(float)box.optDouble("w"),sy=host.root.getHeight()/(float)box.optDouble("h");
        int width=Math.max(1,Math.round(sx*(float)box.optDouble("width"))),height=Math.max(1,Math.round(sy*(float)box.optDouble("height")));
        FrameLayout.LayoutParams lp=new FrameLayout.LayoutParams(width,height);
        lp.topMargin=Math.round(sy*(float)box.optDouble("y"));lp.leftMargin=Math.round(sx*(float)box.optDouble("x"));
        surface.setTranslationX(0);
        FrameLayout.LayoutParams before=(FrameLayout.LayoutParams)surface.getLayoutParams();
        if(before.width!=width||before.height!=height||lp.topMargin!=before.topMargin||lp.leftMargin!=before.leftMargin)
            surface.setLayoutParams(lp);
        surface.setClipBounds(new Rect(0,Math.max(0,(int)(sy*box.optDouble("top"))-lp.topMargin),width,Math.min(height,(int)(sy*box.optDouble("bottom"))-lp.topMargin)));
        surface.setOutlineProvider(new ViewOutlineProvider(){
            @Override public void getOutline(View v,Outline out){out.setRoundRect(0,0,v.getWidth(),v.getHeight(),box.optBoolean("large")?0:12*sx);}
        });
        surface.setClipToOutline(true);
    }
    void related(int id,int key){
        if(!youtube(film)||want==null||want.optInt("key")!=key){host.ui.reply(id,null);return;}
        WebView active=film;
        film.evaluateJavascript(host.extractScript.replace("INPUT",JSONObject.quote("related")),raw->{
            if(active!=film||dead)return;
            try{host.ui.reply(id,new JSONObject(raw==null?"":raw));}
            catch(JSONException ignored){host.ui.reply(id,null);}
        });
    }
    void control(JSONObject cmd)throws JSONException{
        if(want==null||cmd.optInt("key")!=want.optInt("key"))return;
        if(video!=null){
            video.control(cmd.optString("action"),cmd.optDouble("sec",0));return;
        }
        revision++;
        switch(cmd.optString("action")){
            case "seek":want.put("sec",cmd.optDouble("sec",0)).put("seek",want.optInt("seek")+1);break;
            case "pause":want.put("paused",true);break;
            case "play":want.put("paused",false).put("play",want.optInt("play")+1);break;
        }
        if(checkpoint!=null)checkpoint.put("paused",want.optBoolean("paused"));
        if(!waiting){main.removeCallbacks(poll);main.post(poll);}
    }
    private final Runnable poll=this::tick;
    private void tick(){
        if(film==null||waiting||dead)return;
        if(!loading&&youtube(film)){
            int rev=revision;WebView active=film;loading=true;
            String js=injected?"window.__ltFilm("+want+")":host.filmScript.replace("INPUT",want.toString());
            film.evaluateJavascript(js,raw->{
                if(active!=film)return;
                loading=false;if(rev!=revision)return;
                try{
                    JSONObject data=new JSONObject(raw==null?"":raw);
                    if(data.optInt("key")!=want.optInt("key"))return;
                    injected=true;
                    if(!data.isNull("login")){host.account(data.getBoolean("login"));want.put("checkAccount",false);}
                    if(data.optString("title").length()>300)data.put("title",data.optString("title").substring(0,300));
                    if(data.optBoolean("error")){failFilm();return;}
                    if(data.optInt("readyState")<2&&painted&&!want.optBoolean("paused")
                        &&SystemClock.elapsedRealtime()-lastWebProgress>3500){
                        Diagnostics.event(host,"web_buffer_ready_"+data.optInt("readyState"));
                        lastWebProgress=SystemClock.elapsedRealtime();
                    }
                    if(data.optInt("readyState")>=2){
                        if(!painted){painted=true;film.setAlpha(1);busy(false);}
                        long now=SystemClock.elapsedRealtime(),at=Math.round(data.optDouble("at",0)*1000);
                        if(data.optBoolean("paused")||at!=webTime)lastWebProgress=now;
                        else if(now-lastWebProgress>3500){
                            Diagnostics.event(host,"web_stall_ready_"+data.optInt("readyState"));lastWebProgress=now;
                        }
                        webTime=at;
                        if(data.optBoolean("ended"))want.put("paused",true);
                        host.ui.event("media",data);
                    }
                }catch(JSONException ignored){}
            });
        }
        if(!painted&&SystemClock.elapsedRealtime()-opened>18000){
            if(!host.network.route()){waiting=true;return;}
            if(attempt++==0){load();return;}
            failFilm();return;
        }
        main.postDelayed(poll,painted?(want.optBoolean("paused")?1800:900):420);
    }
    private void failFilm(){
        if(want==null)return;
        if(surface!=null){surface.setAlpha(0);surface.setTranslationX(-host.root.getWidth());}
        main.removeCallbacks(poll);
        try{host.ui.event("media",new JSONObject().put("key",want.optInt("key")).put("error",true).put("paused",true));}catch(JSONException ignored){}
        host.notice("Chưa phát được video. Bấm Phát để thử lại.");
    }
    void checkpoint(JSONObject v)throws JSONException{
        if(want==null||v.optInt("key")!=want.optInt("key")||!want.optString("id").equals(v.optString("id")))return;
        if(checkpoint==null)checkpoint=new JSONObject();
        for(Iterator<String> it=v.keys();it.hasNext();){String key=it.next();checkpoint.put(key,v.get(key));}
        if(controls!=null)controls.video(this,checkpoint,v.has("ids"));
    }
    boolean handoff(){
        if(want==null)return false;
        JSONObject q=checkpoint;
        if(q!=null&&video!=null)try{q.put("ms",video.position()).put("paused",video.paused());}catch(JSONException ignored){}
        stop();
        if(q!=null){
            if(q.optBoolean("paused"))PlaybackService.saveVideo(host,q);
            else try{PlaybackService.message(host,q.put("op","start").put("fromVideo",true));}catch(JSONException ignored){}
        }
        return true;
    }
    void stop(){
        if(controls!=null){controls.detach(this);controls=null;}
        main.removeCallbacks(poll);
        if(video!=null){video.close();video=null;}
        WebView old=film;film=null;
        if(surface!=null){
            host.root.removeView(surface);surface.removeAllViews();surface=null;
        }
        if(old!=null)old.destroy();
        geometry="";revision++;want=null;checkpoint=null;loading=false;waiting=false;
    }
    void read(int id,JSONObject q){
        String path=q.optString("path","/");
        if(!path.startsWith("/")||path.startsWith("//")||!youtube(Uri.parse(YT+path))){host.ui.reply(id,null);return;}
        if(reader!=null)endRead(null);
        job=id;kind=q.optString("kind","");visible=id==0;
        login=visible&&path.startsWith("/signin");readUrl=YT+path;
        deadline=SystemClock.elapsedRealtime()+12500;
        reader=create(false);
        sheet=new LinearLayout(host);sheet.setOrientation(LinearLayout.VERTICAL);
        if(visible){
            LinearLayout bar=new LinearLayout(host);bar.setBackgroundColor(Color.WHITE);
            Button close=new Button(host);close.setText("‹ LingTube");close.setAllCaps(false);
            close.setOnClickListener(v->endRead(null));bar.addView(close,new LinearLayout.LayoutParams(0,-2,1));
            Button choose=new Button(host);choose.setText(login?"Thư viện ngoài":"Mở nội dung này");choose.setAllCaps(false);
            choose.setOnClickListener(v->{if(login){endRead(null);host.external();}else pick();});bar.addView(choose,new LinearLayout.LayoutParams(0,-2,1));
            sheet.addView(bar);
            if(login){
                TextView help=new TextView(host);help.setText("Nếu Google từ chối đăng nhập, mở Thư viện ngoài rồi chia sẻ playlist sang LingTube Lite.");
                help.setBackgroundColor(Color.WHITE);help.setTextColor(Color.DKGRAY);help.setTextSize(13);help.setPadding(14,5,14,10);sheet.addView(help);
            }
        }else{sheet.setAlpha(0);sheet.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);}
        sheet.addView(reader,new LinearLayout.LayoutParams(-1,0,1));
        host.root.addView(sheet,visible?host.root.getChildCount():0,new FrameLayout.LayoutParams(-1,-1));
        reader.loadUrl(readUrl);
        main.postDelayed(scan,650);
    }
    private void pick(){
        if(reader==null||!youtube(reader))return;
        String url=reader.getUrl();
        if(url.contains("/feed/playlists")){endRead(null);host.ui.event("login",true);}
        else{endRead(null);host.ui.event("share",url);}
    }
    private final Runnable scan=this::inspect;
    private void inspect(){
        if(reader==null)return;
        if(!visible&&SystemClock.elapsedRealtime()>=deadline){endRead(null);return;}
        main.postDelayed(scan,visible?1200:500);
        if(reading||!youtube(reader))return;
        reading=true;int seq=readGen;
        reader.evaluateJavascript(host.extractScript.replace("INPUT",JSONObject.quote(kind)),raw->{
            if(seq!=readGen||reader==null)return;
            reading=false;
            try{
                JSONObject data=new JSONObject(raw==null?"":raw);
                if(!data.isNull("login")){
                    boolean ok=data.optBoolean("login");
                    host.account(ok);
                    if(login&&ok){
                        endRead(null);host.ui.event("login",true);return;
                    }
                    if(!visible&&!ok&&"library".equals(kind)){
                        endRead(data.put("error","Hãy kết nối Google để mở danh sách phát của bạn."));return;
                    }
                }
                if(!visible&&data.optJSONArray("rows")!=null&&data.getJSONArray("rows").length()>0){
                    data.put("more",false);endRead(data);
                }
            }catch(JSONException ignored){}
        });
    }
    void endRead(JSONObject result){
        if(reader==null)return;
        readGen++;reading=false;main.removeCallbacks(scan);
        WebView old=reader;reader=null;host.root.removeView(sheet);sheet.removeAllViews();sheet=null;
        old.destroy();
        if(visible)CookieManager.getInstance().flush();
        if(job!=0)host.ui.reply(job,result);
        visible=false;job=0;
    }
    boolean back(){
        if(!visible||reader==null)return false;
        endRead(null);return true;
    }
    void close(){dead=true;endRead(null);stop();main.removeCallbacksAndMessages(null);filters.close();}
}
