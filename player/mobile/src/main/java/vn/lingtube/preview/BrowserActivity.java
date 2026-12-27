package vn.lingtube.preview;

import android.app.*;
import android.content.*;
import android.net.Uri;
import android.os.*;
import android.view.*;
import android.widget.*;
import org.json.*;
import java.io.*;
import java.util.concurrent.*;

public final class BrowserActivity extends Activity {
    FrameLayout root;
    LocalUi ui;
    Network network;
    WebPlayer web;
    String filmScript,extractScript;
    private boolean ready,handed,destroyed,restarting;
    private int heartbeat;
    private int attempts,version;
    private String share;
    private Boolean logged;
    private final Handler main=new Handler(Looper.getMainLooper());
    private final ExecutorService work=Executors.newFixedThreadPool(2);
    private Future<?> task;
    private final Runnable watchdog=()->{if(!ready)recover();};
    private String asset(String file){
        try(InputStream in=getAssets().open("lingtube/"+file);ByteArrayOutputStream out=new ByteArrayOutputStream()){
            int n;byte[] b=new byte[8192];while((n=in.read(b))!=-1)out.write(b,0,n);
            return out.toString("UTF-8");
        }catch(IOException e){throw new IllegalStateException(e);}
    }
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        FrameLayout frame=new FrameLayout(this);root=new FrameLayout(this);frame.addView(root);
        if(Build.VERSION.SDK_INT>=30){
            getWindow().setDecorFitsSystemWindows(false);
            frame.setOnApplyWindowInsetsListener((v,i)->{
                android.graphics.Insets p=i.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
                v.setPadding(p.left,p.top,p.right,p.bottom);return WindowInsets.CONSUMED;
            });
        }
        setContentView(frame);
        filmScript=asset("film.js");extractScript=asset("extract.js");
        network=new Network(this,()->{
            if(ui!=null)ui.event("network",network.online||network.route());
            if(web!=null)web.connection();
        });
        receive(getIntent());mount();
    }
    private void mount(){
        if(destroyed)return;
        ready=false;restarting=false;
        root.removeAllViews();web=new WebPlayer(this);
        try{
            ui=new LocalUi(this);root.addView(ui);ui.loadUrl(LocalUi.START);
            main.postDelayed(watchdog,11000);
        }catch(RuntimeException|LinkageError e){attempts=3;recover();}
    }
    void recover(){
        if(destroyed||restarting)return;
        restarting=true;ready=false;version++;main.removeCallbacks(watchdog);
        Diagnostics.event(this,"ui_recover");
        main.post(()->{
            if(destroyed)return;
            if(web!=null){web.close();web=null;}
            root.removeAllViews();
            if(ui!=null){ui.dispose();ui=null;}
            if(++attempts<=2){mount();return;}
            Button retry=new Button(this);
            retry.setText("LingTube\nKiểm tra Android System WebView · Chạm để mở lại");
            retry.setOnClickListener(v->{attempts=0;mount();});root.addView(retry);
        });
    }
    void notice(String text){if(ui!=null)ui.event("notice",text);}
    void account(boolean connected)throws JSONException{
        if(logged!=null&&logged==connected)return;
        logged=connected;ui.save(new JSONObject().put("account",connected));ui.event("account",connected);
    }
    private void receive(Intent intent){
        if(!Intent.ACTION_SEND.equals(intent.getAction()))return;
        String s=intent.getStringExtra(Intent.EXTRA_TEXT);
        if(s!=null&&s.length()<=8192){share=s;sendShare();}
    }
    private void sendShare(){if(share!=null&&ready){ui.event("share",share);share=null;}}
    @Override public void onNewIntent(Intent i){super.onNewIntent(i);receive(i);}
    private JSONObject audio(JSONObject q)throws Exception{
        switch(q.optString("op")){
            case "layout":
                android.content.pm.PackageInfo info=getPackageManager().getPackageInfo(getPackageName(),0);
                return new JSONObject().put("version",info.versionName)
                    .put("arch",android.os.Process.is64Bit()?"ARM64":"ARM32").put("build",info.versionCode).put("split",isInMultiWindowMode());
            case "web":web.checkpoint(q);return new JSONObject();
            case "fallback":Diagnostics.event(this,"web_fallback");return new JSONObject();
            case "start":web.stop();break;
        }
        return new JSONObject(PlaybackService.message(this,q));
    }
    void command(int id,String op,JSONObject q)throws Exception{
        if(destroyed||restarting)return;
        switch(op){
            case "pong":if(q.optInt("id")==heartbeat)heartbeat++;break;
            case "restore":
                JSONObject data=ui.restore().put("eq",EqRenderer.read(this));
                if(data.has("account"))logged=data.optBoolean("account");
                ui.reply(id,data);break;
            case "save":ui.save(q);break;
            case "ready":
                ready=true;attempts=0;main.removeCallbacks(watchdog);sendShare();
                if(logged!=null)ui.event("account",logged);
                ui.event("network",network.route());break;
            case "eq":EqRenderer.set(this,q.optBoolean("enabled"));break;
            case "audio":ui.reply(id,audio(q));break;
            case "box":web.place(q);break;
            case "quality":web.toggleQuality(q.optInt("key"));break;
            case "control":web.control(q);break;
            case "stopWeb":web.stop();break;
            case "watch":web.watch(q);break;
            case "open":cancel();web.read(0,q);break;
            case "read":lookup(id,q);break;
            case "related":web.related(id,q.optInt("key"));break;
            case "audioHistory":
                if(!isFinishing()&&!isDestroyed())new AlertDialog.Builder(this)
                    .setTitle("Nhật ký âm thanh và video").setMessage(Diagnostics.audioHistory(this))
                    .setPositiveButton("Đóng",null).show();
                break;
            case "blocker":web.info();break;
            case "external":external();break;
            case "exit":moveTaskToBack(true);break;
        }
    }
    void external(){
        try{startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse("https://m.youtube.com/feed/playlists")));}
        catch(ActivityNotFoundException ex){notice("Không có trình duyệt.");}
    }
    private void cancel(){
        version++;
        if(task!=null)task.cancel(true);
        if(web!=null)web.endRead(null);
    }
    private static JSONObject page(int id,Library.Results r,boolean more)throws JSONException{
        JSONArray items=LocalUi.rows(r.tracks);
        for(int n=0;n<r.ids.size();n++)items.put(new JSONObject().put("id",r.ids.get(n)).put("title",r.names.get(n)).put("list",true));
        return new JSONObject().put("job",id).put("title",r.title).put("rows",items).put("more",more).put("partial",r.partial);
    }
    private void lookup(int id,JSONObject q){
        cancel();
        int current=version;
        String kind=q.optString("kind"),key=q.optString("key");
        boolean list=kind.equals("playlist");
        if(!(list||kind.equals("search"))||list&&(!key.matches("[\\w-]{2,120}")||key.startsWith("RD")||key.equals("WL")||key.equals("LL"))){
            web.read(id,q);return;
        }
        task=work.submit(()->{
            boolean[] sent={false};
            try{
                Library.Results r=Library.lookup(list?"":key,list?key:"",first->{
                    try{
                        if(first.tracks.isEmpty())return;
                        JSONObject p=page(id,first,true);sent[0]=true;
                        main.post(()->{if(current==version)ui.reply(id,p);});
                    }catch(JSONException ignored){}
                });
                JSONObject data=page(id,r,false);
                if(data.getJSONArray("rows").length()>0){
                    main.post(()->{
                        if(current!=version)return;
                        if(sent[0])ui.event("more",data);else ui.reply(id,data);
                    });
                    return;
                }
            }catch(Exception|LinkageError ignored){}
            main.post(()->{if(current==version&&!sent[0])web.read(id,q);});
        });
    }
    private final MediaKeys idleKeys=new MediaKeys();
    @Override public boolean dispatchKeyEvent(KeyEvent event){
        String op=MediaKeys.map(event.getKeyCode());
        if(!op.isEmpty()){
            if(MediaControls.foreground(event))return true;
            if(ready&&ui!=null&&!PlaybackService.running()&&
                (op.equals("next")||op.equals("prev")||op.equals("toggle")||op.equals("play"))){
                if(event.getAction()==KeyEvent.ACTION_DOWN&&event.getRepeatCount()==0&&!event.isCanceled()
                    &&idleKeys.accept(op,"idle",event.getDownTime(),SystemClock.uptimeMillis())){
                    Diagnostics.event(this,"media_idle_"+op);
                    try{ui.event("transport",new JSONObject().put("op",op));}catch(JSONException ignored){}
                }
                return true;
            }
        }
        return super.dispatchKeyEvent(event);
    }
    @Override public void onBackPressed(){
        if(web!=null&&web.back())return;
        if(ready)ui.event("back",true);else moveTaskToBack(true);
    }
    private final Runnable background=()->{
        if(web!=null&&web.handoff())handed=true;
        if(ui!=null)ui.onPause();
    };
    @Override public void onWindowFocusChanged(boolean focused){
        super.onWindowFocusChanged(focused);
        PlaybackService.visibility(InterruptionGate.WINDOW,focused);
    }
    @Override public void onStart(){
        super.onStart();
        PlaybackService.visibility(InterruptionGate.HIDDEN,true);
    }
    @Override public void onPause(){
        PlaybackService.visibility(InterruptionGate.ACTIVITY,false);
        super.onPause();
    }
    @Override public void onResume(){
        main.removeCallbacks(background);
        super.onResume();network.check();
        PlaybackService.visibility(InterruptionGate.ACTIVITY,true);
        if(ui!=null){ui.onResume();if(ready){ui.event("resume",handed);handed=false;
            int stamp=++heartbeat;
            ui.event("ping",stamp);
            main.postDelayed(()->{if(stamp==heartbeat&&ready&&!isFinishing())recover();},6500);}}
    }
    @Override public void onStop(){
        PlaybackService.visibility(InterruptionGate.HIDDEN,false);
        heartbeat++;
        // DUDU may transiently stop the activity while moving a split window.
        if(Build.VERSION.SDK_INT<=30&&!isFinishing())main.postDelayed(background,320);
        else background.run();
        super.onStop();
    }
    @Override public void onDestroy(){
        if(!isChangingConfigurations()&&web!=null)web.handoff();
        destroyed=true;cancel();main.removeCallbacksAndMessages(null);
        network.close();work.shutdownNow();
        if(web!=null)web.close();
        root.removeAllViews();if(ui!=null)ui.dispose();
        super.onDestroy();
    }
}
