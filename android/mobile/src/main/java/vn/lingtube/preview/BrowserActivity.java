package vn.lingtube.preview;

import android.app.*;
import android.content.*;
import android.graphics.Color;
import android.net.Uri;
import android.os.*;
import android.view.*;
import android.widget.*;
import java.util.*;
import org.json.*;
import java.util.regex.*;
import org.mozilla.geckoview.*;

public final class BrowserActivity extends Activity {
    private static final String HOME="https://m.youtube.com/";
    private static final String ADDON="player@lingtube.local";
    private static final String UBO="uBlock0@raymondhill.net";
    private static final String XPI="https://addons.mozilla.org/firefox/downloads/latest/ublock-origin/latest.xpi";
    private static GeckoRuntime runtime;
    private GeckoSession session;
    private GeckoView view;
    private JSONObject webTrack;
    private long webUpdated;
    private org.mozilla.geckoview.MediaSession webMedia;
    private boolean visible,needsRecovery,restarting;
    private static long recoveryWindow;
    private static int recoveries;
    private WebExtensionController extensions;
    private boolean canBack, installing, signingIn;
    private TextView account;
    private ProgressBar loading;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        Diagnostics.event(this,runtime==null?"process_start":"activity_create");
        if(runtime==null)runtime=GeckoRuntime.create(getApplicationContext());
        LinearLayout frame=new LinearLayout(this);
        frame.setOrientation(LinearLayout.VERTICAL);
        frame.setBackgroundColor(Color.BLACK);
        account=new TextView(this);
        account.setTextColor(Color.WHITE);
        account.setTextSize(15);
        account.setPadding(24,18,24,18);
        account.setVisibility(View.GONE);
        frame.addView(account);
        view=new GeckoView(this);
        FrameLayout content=new FrameLayout(this);
        content.addView(view);
        loading=new ProgressBar(this);
        content.addView(loading,new FrameLayout.LayoutParams(-2,-2,Gravity.CENTER));
        frame.addView(content,new LinearLayout.LayoutParams(-1,0,1));
        setContentView(frame);
        if(Build.VERSION.SDK_INT>=30){
            getWindow().setDecorFitsSystemWindows(false);
            frame.setOnApplyWindowInsetsListener((v,i)->{
                android.graphics.Insets p=i.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.ime()|WindowInsets.Type.displayCutout());
                v.setPadding(p.left,p.top,p.right,p.bottom);
                return WindowInsets.CONSUMED;
            });
            frame.requestApplyInsets();
        }
        extensions=runtime.getWebExtensionController();
        session=new GeckoSession(new GeckoSessionSettings.Builder().suspendMediaWhenInactive(true).build());
        session.setContentDelegate(new GeckoSession.ContentDelegate(){
            @Override public void onCrash(GeckoSession s){lostContent(s,"content_crash");}
            @Override public void onKill(GeckoSession s){lostContent(s,"content_kill");}
        });
        session.setMediaSessionDelegate(new org.mozilla.geckoview.MediaSession.Delegate(){
            @Override public void onActivated(GeckoSession s,org.mozilla.geckoview.MediaSession m){webMedia=m;}
            @Override public void onDeactivated(GeckoSession s,org.mozilla.geckoview.MediaSession m){if(webMedia==m)webMedia=null;}
            @Override public void onPlay(GeckoSession s,org.mozilla.geckoview.MediaSession m){
                webMedia=m;
                if(PlaybackService.running())m.pause();
            }
        });
        session.setPermissionDelegate(new GeckoSession.PermissionDelegate(){
            @Override public GeckoResult<Integer> onContentPermissionRequest(GeckoSession s,ContentPermission p){
                String h=p.uri==null?null:Uri.parse(p.uri).getHost();
                boolean play=p.permission==PERMISSION_AUTOPLAY_AUDIBLE||p.permission==PERMISSION_AUTOPLAY_INAUDIBLE;
                boolean youtube="m.youtube.com".equals(h)||"www.youtube.com".equals(h);
                return GeckoResult.fromValue(play&&youtube?ContentPermission.VALUE_ALLOW:ContentPermission.VALUE_DENY);
            }
        });
        session.setNavigationDelegate(new GeckoSession.NavigationDelegate(){
            @Override public void onCanGoBack(GeckoSession s,boolean value){canBack=value;}
            @Override public GeckoResult<AllowOrDeny> onLoadRequest(GeckoSession s,LoadRequest r){
                Uri u=Uri.parse(r.uri);
                String h=u.getHost();
                boolean allowed="https".equals(u.getScheme()) && u.getUserInfo()==null && (u.getPort()==-1||u.getPort()==443)
                    && Arrays.asList("m.youtube.com","www.youtube.com","youtube.com","music.youtube.com","accounts.google.com","accounts.youtube.com","consent.google.com","consent.youtube.com","myaccount.google.com").contains(h);
                if(!allowed && r.hasUserGesture)toast("Chỉ mở liên kết YouTube hoặc tài khoản Google.");
                return GeckoResult.fromValue(allowed?AllowOrDeny.ALLOW:AllowOrDeny.DENY);
            }
            @Override public void onLocationChange(GeckoSession s,String url,List<GeckoSession.PermissionDelegate.ContentPermission> p,Boolean gesture){
                String h=url==null?null:Uri.parse(url).getHost();
                signingIn=h!=null&&!h.equals("www.youtube.com")&&!h.equals("m.youtube.com")&&!h.equals("youtube.com");
                account.setText("‹  Trở lại      "+h);
                account.setVisibility(signingIn?View.VISIBLE:View.GONE);
            }
        });
        account.setOnClickListener(v->session.loadUri(HOME));
        session.setProgressDelegate(new GeckoSession.ProgressDelegate(){
            @Override public void onPageStart(GeckoSession s,String url){
                Diagnostics.event(BrowserActivity.this,"page_start");
            }
            @Override public void onPageStop(GeckoSession s,boolean ok){
                loading.setVisibility(View.GONE);
                if(!ok&&!isFinishing())toast("Không tải được trang. Kiểm tra kết nối hoặc chạm Quay lại.");
            }
        });
        session.open(runtime);
        view.setSession(session);
        extensions.setPromptDelegate(new WebExtensionController.PromptDelegate(){
            @Override public GeckoResult<WebExtension.PermissionPromptResponse> onInstallPromptRequest(WebExtension e,String[] permissions,String[] origins,String[] data){
                GeckoResult<WebExtension.PermissionPromptResponse> result=new GeckoResult<>();
                if(!UBO.equals(e.id)||isFinishing()||isDestroyed()){
                    result.complete(new WebExtension.PermissionPromptResponse(false,false,false));return result;
                }
                new AlertDialog.Builder(BrowserActivity.this).setTitle("Cài uBlock Origin?")
                    .setMessage("Tiện ích từ Mozilla Add-ons có thể đọc và sửa nội dung trang, chặn yêu cầu mạng trong LingTube.\n\nQuyền yêu cầu\n"+String.join(", ",permissions)+"\n"+String.join(", ",origins)+"\n"+String.join(", ",data))
                    .setPositiveButton("Cài đặt",(d,i)->result.complete(new WebExtension.PermissionPromptResponse(true,false,false)))
                    .setNegativeButton("Bỏ qua",(d,i)->result.complete(new WebExtension.PermissionPromptResponse(false,false,false)))
                    .setOnCancelListener(d->result.complete(new WebExtension.PermissionPromptResponse(false,false,false))).show();
                return result;
            }
        });
        extensions.ensureBuiltIn("resource://android/assets/lingtube/",ADDON).accept(addon->{
            if(isDestroyed())return;
            session.getWebExtensionController().setMessageDelegate(addon,new WebExtension.MessageDelegate(){
                @Override public GeckoResult<Object> onMessage(String app,Object msg,WebExtension.MessageSender from){
                    if(!from.isTopLevel()||from.url==null||!(from.url.startsWith(HOME)||from.url.startsWith("https://www.youtube.com/")))return null;
                    if(msg instanceof String && ((String)msg).startsWith("audio:")){
                        return GeckoResult.fromValue((Object)routeAudio(((String)msg).substring(6)));
                    }
                    if("blocker".equals(msg))manageBlocker(false);
                    if("external".equals(msg))openExternal();
                    return GeckoResult.fromValue((Object)true);
                }
            },"lingtube");
            String url=startUrl();
            if(Intent.ACTION_SEND.equals(getIntent().getAction()))setIntent(new Intent(this,BrowserActivity.class).setAction(Intent.ACTION_MAIN));
            session.loadUri(url);
            manageBlocker(true);
        },err->{
            if(isDestroyed())return;
            loading.setVisibility(View.GONE);
            new AlertDialog.Builder(this).setTitle("Không khởi tạo được giao diện").setMessage(err.getMessage())
                .setPositiveButton("Mở YouTube",(d,i)->session.loadUri(HOME)).show();
        });
    }
    @Override protected void onNewIntent(Intent intent){
        super.onNewIntent(intent);
        setIntent(intent);
        if(Intent.ACTION_SEND.equals(intent.getAction())&&session!=null){
            session.loadUri(startUrl());
            setIntent(new Intent(this,BrowserActivity.class).setAction(Intent.ACTION_MAIN));
        }
    }
    private String startUrl(){
        if(Intent.ACTION_SEND.equals(getIntent().getAction())){
            String text=getIntent().getStringExtra(Intent.EXTRA_TEXT);
            if(text==null&&getIntent().getClipData()!=null&&getIntent().getClipData().getItemCount()>0){
                ClipData.Item item=getIntent().getClipData().getItemAt(0);
                if(item.getText()!=null)text=item.getText().toString();
                else if(item.getUri()!=null)text=item.getUri().toString();
            }
            if(text!=null){
                Matcher m=Pattern.compile("https://(?:(?:www[.]|m[.]|music[.])?youtube[.]com|youtu[.]be)/[^\\s]+").matcher(text);
                if(m.find())return HOME+"#ltshare="+Uri.encode(m.group());
            }
        }
        return HOME;
    }
    private void openExternal(){
        try{startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse("https://www.youtube.com/feed/playlists")));}
        catch(ActivityNotFoundException e){toast("Chưa có ứng dụng mở YouTube.");}
    }
    private void toast(String s){if(!isDestroyed())Toast.makeText(this,s,Toast.LENGTH_LONG).show();}
    private void manageBlocker(boolean startup){
        if(installing){toast("Đang tải uBlock Origin…");return;}
        extensions.list().accept(all->{
            if(isDestroyed()||isFinishing())return;
            WebExtension found=null;
            for(WebExtension e:all)if(UBO.equals(e.id))found=e;
            final WebExtension u=found;
            SharedPreferences prefs=getSharedPreferences("setup",MODE_PRIVATE);
            if(startup&&(u!=null||prefs.getBoolean("asked",false)))return;
            if(u==null){
                if(startup){prefs.edit().putBoolean("asked",true).apply();install();return;}
                new AlertDialog.Builder(this).setTitle("uBlock Origin chưa cài").setMessage("Tải bản có chữ ký từ Mozilla Add-ons?")
                  .setPositiveButton("Tải",(d,i)->install()).setNegativeButton("Hủy",null).show();
                return;
            }
            boolean enabled=u.metaData.enabled;
            new AlertDialog.Builder(this).setTitle("uBlock Origin "+u.metaData.version)
                .setMessage(enabled?"Đang bật":"Đang tắt")
                .setPositiveButton(enabled?"Tắt":"Bật",(d,i)->{
                    int source=WebExtensionController.EnableSource.USER;
                    (enabled?extensions.disable(u,source):extensions.enable(u,source)).accept(
                        result->toast("Đã đổi trạng thái. Áp dụng khi tải lại trang."),e->toast("Không thể thay đổi."));
                }).setNeutralButton("Cập nhật",(d,i)->extensions.update(u).accept(
                    result->toast(result==null?"Đã là bản mới nhất":"Đã cập nhật"),e->toast("Không cập nhật được")))
                .setNegativeButton("Đóng",null).show();
        },e->toast("Không đọc được tiện ích. Thử lại trong Cài đặt."));
    }
    private void install(){
        if(installing)return;
        installing=true;
        extensions.install(XPI).accept(u->{installing=false;toast("Đã cài uBlock Origin. Áp dụng từ lần tải trang tiếp theo.");},
            err->{installing=false;toast("Chưa cài uBlock Origin. Thử lại trong Cài đặt.");});
    }
    @Override public void onBackPressed(){
        if(signingIn)session.loadUri(HOME);
        else if(canBack)session.goBack();
        else super.onBackPressed();
    }
    private JSONObject layoutInfo() throws JSONException {
        // Some head-unit launchers embed a narrow task without declaring multi-window.
        android.util.DisplayMetrics display=new android.util.DisplayMetrics();
        getWindowManager().getDefaultDisplay().getRealMetrics(display);
        int width=view.getWidth();
        boolean embedded=display.widthPixels>display.heightPixels&&width>0&&width<display.widthPixels*0.83;
        JSONObject info=new JSONObject().put("split",isInMultiWindowMode()||embedded)
            .put("arch",android.os.Process.is64Bit()?"ARM64":"ARM32");
        try{
            android.content.pm.PackageInfo pkg=getPackageManager().getPackageInfo(getPackageName(),0);
            info.put("version",pkg.versionName).put("build",pkg.versionCode);
        }catch(android.content.pm.PackageManager.NameNotFoundException ignored){}
        return info;
    }
    private String routeAudio(String raw){
        if(isDestroyed()||raw.length()>120000)return "{}";
        try{
            JSONObject request=new JSONObject(raw);
            String op=request.optString("op");
            if(op.equals("layout"))return layoutInfo().toString();
            if(op.equals("fallback")){
                Diagnostics.event(this,"web_fallback");return "{}";
            }
            if(op.equals("web")){
                if(!visible||PlaybackService.running())return "{}";
                if(!AudioEngine.validId(request.optString("id"))){webTrack=null;return "{}";}
                if(!request.has("ids")&&webTrack!=null&&request.optString("id").equals(webTrack.optString("id"))){
                    for(String k:new String[]{"ids","shuffle","historyIds","forwardIds"})request.put(k,webTrack.opt(k));
                }
                webTrack=request;webUpdated=SystemClock.elapsedRealtime();
                return "{}";
            }
            if(op.equals("start"))webTrack=null;
            return PlaybackService.message(this,request);
        }catch(JSONException invalid){return "{}";}
    }
    private void handOffVideo(){
        JSONObject track=webTrack;
        webTrack=null;
        if(track==null||PlaybackService.running())return;
        boolean play=!track.optBoolean("paused",true)&&SystemClock.elapsedRealtime()-webUpdated<4000;
        PlaybackService.saveVideo(this,track);
        if(!play)return;
        if(webMedia!=null)webMedia.pause();
        try{
            track.put("op","start").put("paused",false).put("fromVideo",true);
            PlaybackService.message(this,track);
        }catch(JSONException ignored){}
    }
    private void lostContent(GeckoSession lost,String event){
        if(session!=lost||needsRecovery||restarting||isFinishing()||isDestroyed())return;
        Diagnostics.event(this,event);
        needsRecovery=true;webMedia=null;
        if(webTrack!=null){PlaybackService.saveVideo(this,webTrack);webTrack=null;}
        // Wait for a visible window. The audio service stays alive across recreation.
        view.post(this::recoverIfVisible);
    }
    private void recoverIfVisible(){
        if(!visible||!needsRecovery||restarting||isFinishing()||isDestroyed())return;
        long now=SystemClock.elapsedRealtime();
        if(now-recoveryWindow>60000){recoveries=0;recoveryWindow=now;}
        if(recoveries>=2){
            loading.setVisibility(View.GONE);
            account.setText("Chạm để mở lại giao diện LingTube");
            account.setVisibility(View.VISIBLE);
            account.setOnClickListener(v->{recoveries=0;recoverIfVisible();});
            return;
        }
        recoveries++;restarting=true;
        Diagnostics.event(this,"restore_ui");
        setIntent(new Intent(this,BrowserActivity.class).setAction(Intent.ACTION_MAIN));
        recreate();
    }
    @Override public void onTrimMemory(int level){
        super.onTrimMemory(level);
        if(level!=TRIM_MEMORY_UI_HIDDEN)Diagnostics.event(this,"ui_trim_"+level);
    }
    @Override public void onMultiWindowModeChanged(boolean multi,android.content.res.Configuration config){
        super.onMultiWindowModeChanged(multi,config);
        Diagnostics.event(this,multi?"split_enter":"split_leave");
    }
    @Override protected void onResume(){
        super.onResume();
        visible=true;
        if(needsRecovery){recoverIfVisible();return;}
        if(PlaybackService.running()&&webMedia!=null)webMedia.pause();
    }
    @Override protected void onPause(){
        // Start foreground audio while this window is still eligible. A second
        // split-screen window taking focus does not hide the video.
        if(!isInMultiWindowMode()&&!isChangingConfigurations()){
            visible=false;
            handOffVideo();
        }
        super.onPause();
    }
    @Override protected void onStop(){
        visible=false;
        if(!isChangingConfigurations())handOffVideo();
        super.onStop();
    }
    @Override protected void onDestroy(){
        webTrack=null;webMedia=null;
        extensions.setPromptDelegate(null);
        view.releaseSession();
        if(session.isOpen())session.close();
        super.onDestroy();
    }
}
