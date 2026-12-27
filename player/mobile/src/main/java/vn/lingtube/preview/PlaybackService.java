package vn.lingtube.preview;

import android.app.*;
import android.content.*;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.MediaMetadata;
import android.media.AudioManager;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.*;
import org.json.*;
import java.net.*;
import java.io.InputStream;
import java.util.concurrent.*;

/** Private, same-process playback owner. The UI is just one of its controllers. */
public final class PlaybackService extends Service implements MediaControls.Owner {
    private static final String CHANNEL="lingtube_playback",STOP=MediaControls.STOP;
    private static final int NOTICE=710,IMMUTABLE=PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT;
    private static PlaybackService live;
    private static JSONObject pending;
    private final Handler main=new Handler(Looper.getMainLooper());
    private final ExecutorService artwork=Executors.newSingleThreadExecutor();
    private AudioEngine engine;
    private boolean closed;
    private final InterruptionGate interruption=new InterruptionGate();
    private boolean watching;
    private final BroadcastReceiver routeChange=new BroadcastReceiver(){
        @Override public void onReceive(Context context,Intent intent){
            Diagnostics.event(context,Intent.ACTION_SCREEN_OFF.equals(intent.getAction())?"audio_screen_off":"audio_route");
            cancelReturn();
        }
    };
    private void cancelReturn(){
        main.removeCallbacks(tryReturn);
        interruption.clear();
    }
    static void visibility(int type,boolean visible){
        PlaybackService s=live;
        if(s==null||s.closed||s.engine==null)return;
        long now=SystemClock.elapsedRealtime();
        if(type==InterruptionGate.ACTIVITY)Diagnostics.event(s,visible?"audio_back":"audio_away");
        if(!visible){
            s.main.removeCallbacks(s.tryReturn);
            s.interruption.leave(type,now,s.engine.audibleBeforePause());
        }else if(s.interruption.returned(type,now)){
            s.main.removeCallbacks(s.tryReturn);
            s.main.postDelayed(s.tryReturn,InterruptionGate.SETTLE_MS);
        }
    }
    private boolean normalOutput(boolean checkOtherPlayer){
        try{
            AudioManager audio=getSystemService(AudioManager.class);
            return watching && audio!=null && audio.getMode()==AudioManager.MODE_NORMAL
                && (!checkOtherPlayer||!audio.isMusicActive())
                && getSystemService(PowerManager.class).isInteractive()
                && !getSystemService(KeyguardManager.class).isDeviceLocked();
        }catch(RuntimeException denied){return false;}
    }
    void interrupted(String cause){
        Diagnostics.event(this,"audio_interrupted_"+cause);
        if(normalOutput(false))interruption.interrupt(SystemClock.elapsedRealtime());
        else cancelReturn();
    }
    private final Runnable tryReturn=()->{
        if(closed||engine==null||!interruption.take(SystemClock.elapsedRealtime()))return;
        if(!engine.readyToReturn()||!normalOutput(true)){
            Diagnostics.event(this,"audio_return_blocked");return;
        }
        Diagnostics.event(this,"audio_return_once");
        engine.resume();
    };
    private MediaSession session;
    private MediaControls controls;
    private Bitmap art;
    private String artId="",lastNotice="";
    private Future<?> coverTask;
    private int artGeneration;
    private boolean foreground;
    private final Runnable retire=()->finishPlayback(false);
    private final Runnable checkpoint=new Runnable(){
        public void run(){
            if(closed)return;
            if(engine.playing())remember();
            main.postDelayed(this,5000);
        }
    };
    static boolean running(){return pending!=null||live!=null&&!live.closed;}
    private static SharedPreferences store(Context c){return c.getSharedPreferences("playback",MODE_PRIVATE);}
    private static void save(Context c,JSONObject state) throws JSONException{
        // Store only the last track and position, never an expiring playback URL.
        JSONObject bookmark=new JSONObject().put("nativeSession",true).put("phase","expired").put("paused",true)
            .put("id",state.optString("id")).put("token",state.optString("token")).put("quality",state.optString("quality"))
            .put("title",state.optString("title")).put("author",state.optString("author"))
            .put("duration",state.optLong("duration")).put("ms",state.optLong("ms"));
        store(c).edit().putString("bookmark",bookmark.toString()).apply();
    }
    private void remember(){
        if(engine.id.isEmpty())return;
        try{save(this,engine.snapshot(false));}catch(JSONException ignored){}
    }
    private static String loading(JSONObject request)throws JSONException{
        return new JSONObject().put("id",request.optString("id")).put("token",request.optString("token"))
            .put("phase","loading").put("duration",request.optLong("duration")).put("ms",request.optLong("ms")).put("paused",request.optBoolean("paused"))
            .put("fromVideo",request.optBoolean("fromVideo")).put("nativeSession",true).toString();
    }
    // Both The UI message delivery and Android service callbacks use the main looper.
    static String message(Context c,JSONObject r){
        String op=r.optString("op"),token=r.optString("token");
        try{
            if(op.equals("attach")){
                if(pending!=null)return loading(pending);
                if(running())return live.engine.snapshot(true).toString();
                return r.optBoolean("bookmark")?store(c).getString("bookmark","{}"):"{}";
            }
            if(!token.matches("[a-zA-Z0-9_-]{1,60}"))return "{}";
            if(op.equals("start")){
                if(!AudioEngine.validId(r.optString("id")))return "{}";
                if(live!=null&&!live.closed){
                    pending=null;live.startTrack(r);
                    return live.engine.snapshot(true).toString();
                }
                save(c,r);
                if(pending==null)c.startForegroundService(new Intent(c,PlaybackService.class));
                pending=r;
                return loading(r);
            }
            if(pending!=null&&token.equals(pending.optString("token"))){
                if(op.equals("stop")){
                    pending=null;store(c).edit().remove("bookmark").apply();return "{}";
                }
                if(op.equals("seek"))pending.put("ms",r.optLong("ms"));
                if(op.equals("pause")||op.equals("resume"))pending.put("paused",op.equals("pause"));
                if(op.equals("queue"))for(String key:new String[]{"ids","names","historyIds","forwardIds","shuffle"})pending.put(key,r.opt(key));
                return loading(pending);
            }
            if(!running()||live==null||!token.equals(live.engine.token)){
                if(op.equals("stop")&&!running())store(c).edit().remove("bookmark").apply();
                return "{\"phase\":\"expired\",\"paused\":true}";
            }
            AudioEngine a=live.engine;
            if(op.equals("stop")){live.finishPlayback(true);return "{}";}
            if(op.equals("queue")){a.updateQueue(r);live.controls.queue(a.queue.ids,r.optJSONArray("names"));a.queueChanged();live.updateControls();}
            if(op.equals("pause")||op.equals("resume")||op.equals("seek")||op.equals("next")||op.equals("prev"))live.cancelReturn();
            if(op.equals("pause")){Diagnostics.event(live,"audio_ui_pause");a.pause();}
            if(op.equals("resume"))a.resume();
            if(op.equals("next"))a.step(1);
            if(op.equals("prev"))a.step(-1);
            if(op.equals("seek")&&a.id.equals(r.optString("id")))a.seek(r.optLong("ms"));
            return a.snapshot(a.sequence!=r.optInt("sequence",-1)).toString();
        }catch(JSONException|RuntimeException error){
            android.util.Log.w("LingTube","Playback command unavailable",error);
            return "{\"phase\":\"failed\"}";
        }
    }
    static void saveVideo(Context c,JSONObject web){
        if(running()||!AudioEngine.validId(web.optString("id")))return;
        try{save(c,web);}catch(JSONException ignored){}
    }
    @Override public IBinder onBind(Intent intent){return null;}
    private PendingIntent openApp(){
        Intent launch=new Intent(this,BrowserActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP|Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(this,0,launch,IMMUTABLE);
    }
    private PendingIntent action(String op){
        return PendingIntent.getService(this,0,new Intent(this,PlaybackService.class).setAction(op),IMMUTABLE);
    }
    @Override public void onCreate(){
        super.onCreate();
        IntentFilter filter=new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY);
        filter.addAction(Intent.ACTION_SCREEN_OFF);
        try{
            if(Build.VERSION.SDK_INT>=33)registerReceiver(routeChange,filter,Context.RECEIVER_NOT_EXPORTED);
            else registerReceiver(routeChange,filter);
            watching=true;
        }catch(RuntimeException unavailable){Diagnostics.event(this,"audio_guard_unavailable");}
        getSystemService(NotificationManager.class).createNotificationChannel(
            new NotificationChannel(CHANNEL,"Phát nhạc",NotificationManager.IMPORTANCE_LOW));
    }
    private void initialize(){
        closed=false;live=this;
        engine=new AudioEngine(this);
        controls=MediaControls.claim(this,this);
        session=controls.session;
        main.postDelayed(checkpoint,5000);
    }
    private void startTrack(JSONObject request){
        cancelReturn();
        engine.updateQueue(request);
        controls.queue(engine.queue.ids,request.optJSONArray("names"));
        engine.start(request);
    }
    @Override public void transport(String op,long value){
        if(closed||engine==null)return;
        if(op.equals("cameraPause")){
            if(engine.audibleBeforePause())interrupted("camera");
            if(!engine.paused)engine.pause();
            return;
        }
        cancelReturn();
        switch(op){
            case "next":engine.step(1);break;
            case "prev":engine.step(-1);break;
            case "play":if(engine.paused||engine.stopped())engine.resume();break;
            case "pause":if(!engine.paused)engine.pause();break;
            case "toggle":if(engine.paused||engine.stopped())engine.resume();else engine.pause();break;
            case "seek":engine.seek(value);break;
            case "item":engine.jump((int)value);break;
            case "stop":finishPlayback(false);break;
        }
    }
    @Override public int onStartCommand(Intent intent,int flags,int startId){
        String op=intent==null?null:intent.getAction();
        if(pending!=null){
            if(session==null||closed)initialize();
            JSONObject request=pending;pending=null;
            startTrack(request);
        }else if(session==null||closed){
            // A controller may have cancelled the pending start during handoff.
            if(op==null){
                startForeground(NOTICE,new Notification.Builder(this,CHANNEL)
                    .setSmallIcon(android.R.drawable.ic_media_play).setContentTitle("LingTube").build());
                stopForeground(STOP_FOREGROUND_REMOVE);
            }
            stopSelf(startId);return START_NOT_STICKY;
        }
        if(op!=null)transport(STOP.equals(op)?"stop":op,0);
        return START_NOT_STICKY;
    }
    private void fetchArt(String id){
        final int serial=++artGeneration;
        art=null;artId=id;
        if(coverTask!=null)coverTask.cancel(true);
        coverTask=artwork.submit(()->{
            try{
                HttpURLConnection conn=(HttpURLConnection)new URL("https://i.ytimg.com/vi/"+id+"/mqdefault.jpg").openConnection();
                conn.setInstanceFollowRedirects(false);conn.setConnectTimeout(3500);conn.setReadTimeout(3500);
                try(InputStream stream=conn.getInputStream()){
                    Bitmap bitmap=BitmapFactory.decodeStream(stream);
                    main.post(()->{
                        if(serial==artGeneration&&!closed&&id.equals(artId)&&bitmap!=null){art=bitmap;changed();}
                    });
                }finally{conn.disconnect();}
            }catch(Exception ignored){}
        });
    }
    private Notification.Action button(int icon,String label,String op){
        return new Notification.Action.Builder(android.graphics.drawable.Icon.createWithResource(this,icon),label,action(op)).build();
    }
    private void updateControls(){
        if(closed)return;
        AudioEngine a=engine;
        int state=a.paused?PlaybackState.STATE_PAUSED:a.playing()?PlaybackState.STATE_PLAYING:
            (a.phase.equals("loading")||a.phase.equals("waiting"))?PlaybackState.STATE_BUFFERING:PlaybackState.STATE_PAUSED;
        controls.state(this,a.id,state,a.position(),a.playing());
        String label=a.title.isEmpty()?controls.title(a.id):a.title;
        if(label.isEmpty())label="LingTube";
        String detail=a.phase.equals("waiting")?"Đang chờ kết nối…":a.phase.equals("failed")?"Không tải được nhạc · Bấm phát để thử lại":
            a.phase.equals("loading")?(a.reconnecting?"Đang kết nối lại…":"Đang tải nhạc…"):a.author;
        String key=label+"|"+detail+"|"+a.duration()+"|"+a.paused+"|"+a.id+"|"+(art!=null);
        if(key.equals(lastNotice))return;
        lastNotice=key;
        MediaMetadata.Builder meta=new MediaMetadata.Builder().putString(MediaMetadata.METADATA_KEY_MEDIA_ID,a.id)
            .putString(MediaMetadata.METADATA_KEY_TITLE,label).putString(MediaMetadata.METADATA_KEY_ARTIST,detail)
            .putLong(MediaMetadata.METADATA_KEY_DURATION,a.duration());
        if(art!=null)meta.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART,art);
        session.setMetadata(meta.build());
        Notification n=new Notification.Builder(this,CHANNEL).setSmallIcon(android.R.drawable.ic_media_play)
            .setContentTitle(label).setContentText(detail).setLargeIcon(art).setContentIntent(openApp())
            .setCategory(Notification.CATEGORY_TRANSPORT).setVisibility(Notification.VISIBILITY_PUBLIC)
            .setOnlyAlertOnce(true).setShowWhen(false).setOngoing(!a.paused).setDeleteIntent(action(STOP))
            .setStyle(new Notification.MediaStyle().setMediaSession(session.getSessionToken()).setShowActionsInCompactView(0,1,2))
            .addAction(button(android.R.drawable.ic_media_previous,"Bài trước","prev"))
            .addAction(a.paused?button(android.R.drawable.ic_media_play,"Phát","play"):
                button(android.R.drawable.ic_media_pause,"Tạm dừng","pause"))
            .addAction(button(android.R.drawable.ic_media_next,"Bài tiếp","next"))
            .addAction(button(android.R.drawable.ic_menu_close_clear_cancel,"Dừng",STOP)).build();
        if(!foreground){startForeground(NOTICE,n);foreground=true;}
        else getSystemService(NotificationManager.class).notify(NOTICE,n);
    }
    void changed(){
        if(closed)return;
        if(!engine.id.equals(artId))fetchArt(engine.id);
        updateControls();
        remember();
        main.removeCallbacks(retire);
        if(engine.paused)main.postDelayed(retire,engine.stopped()?60000:600000);
    }
    @Override public void onTrimMemory(int level){
        super.onTrimMemory(level);
        if(closed||engine==null||level==TRIM_MEMORY_UI_HIDDEN||level<TRIM_MEMORY_RUNNING_LOW)return;
        engine.discardAhead();
        artGeneration++;
        if(coverTask!=null)coverTask.cancel(true);
        if(art!=null){art=null;updateControls();}
        Diagnostics.event(this,"audio_trim_"+level);
    }
    @Override public void onTaskRemoved(Intent intent){
        if(!closed&&engine!=null){
            if(engine.paused)finishPlayback(false);
            else remember();
        }
    }
    private void finishPlayback(boolean forget){
        if(closed)return;
        cancelReturn();closed=true;
        if(live==this)live=null;
        if(forget)store(this).edit().remove("bookmark").apply();
        else remember();
        main.removeCallbacksAndMessages(null);
        if(coverTask!=null)coverTask.cancel(true);
        engine.close();
        controls.detach(this);controls=null;session=null;
        foreground=false;lastNotice="";artId="";art=null;
        stopForeground(STOP_FOREGROUND_REMOVE);stopSelf();
    }
    @Override public void onDestroy(){
        if(!closed&&session!=null)finishPlayback(false);
        if(watching){unregisterReceiver(routeChange);watching=false;}
        artwork.shutdownNow();
        super.onDestroy();
    }
}
