package vn.lingtube.preview;

import android.app.*;
import android.content.*;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.*;
import org.json.*;
import java.net.*;
import java.io.InputStream;
import java.util.concurrent.*;

/** Private, same-process playback owner. Gecko is just one of its controllers. */
public final class PlaybackService extends Service {
    private static final String CHANNEL="lingtube_playback",STOP="vn.lingtube.preview.STOP";
    private static final int NOTICE=710,IMMUTABLE=PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT;
    private static PlaybackService live;
    private static JSONObject pending;
    private final Handler main=new Handler(Looper.getMainLooper());
    private final ExecutorService artwork=Executors.newSingleThreadExecutor();
    private AudioEngine engine;
    private MediaSession session;
    private Bitmap art;
    private String artId="",lastNotice="";
    private Future<?> coverTask;
    private int artGeneration;
    private boolean closed,foreground;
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
    // Both Gecko message delivery and Android service callbacks use the main looper.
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
                    pending=null;live.engine.start(r);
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
                if(op.equals("queue"))for(String key:new String[]{"ids","historyIds","forwardIds","shuffle"})pending.put(key,r.opt(key));
                return loading(pending);
            }
            if(!running()||live==null||!token.equals(live.engine.token)){
                if(op.equals("stop")&&!running())store(c).edit().remove("bookmark").apply();
                return "{\"phase\":\"expired\",\"paused\":true}";
            }
            AudioEngine a=live.engine;
            if(op.equals("stop")){live.finishPlayback(true);return "{}";}
            if(op.equals("queue")){a.updateQueue(r);a.queueChanged();live.updateControls();}
            if(op.equals("pause"))a.pause();
            if(op.equals("resume"))a.resume();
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
        getSystemService(NotificationManager.class).createNotificationChannel(
            new NotificationChannel(CHANNEL,"Phát nhạc",NotificationManager.IMPORTANCE_LOW));
    }
    private void initialize(){
        closed=false;live=this;
        engine=new AudioEngine(this);
        session=new MediaSession(this,"LingTube");
        session.setSessionActivity(openApp());
        session.setCallback(new MediaSession.Callback(){
            @Override public void onPlay(){if(!closed)engine.resume();}
            @Override public void onPause(){if(!closed)engine.pause();}
            @Override public void onStop(){if(!closed)finishPlayback(false);}
            @Override public void onSkipToPrevious(){if(!closed)engine.step(-1);}
            @Override public void onSkipToNext(){if(!closed)engine.step(1);}
            @Override public void onSeekTo(long pos){if(!closed)engine.seek(pos);}
            @Override public void onCustomAction(String name,Bundle extras){if(!closed&&STOP.equals(name))finishPlayback(false);}
        },main);
        session.setActive(true);
        main.postDelayed(checkpoint,5000);
    }
    @Override public int onStartCommand(Intent intent,int flags,int startId){
        String op=intent==null?null:intent.getAction();
        if(pending!=null){
            if(session==null||closed)initialize();
            JSONObject request=pending;pending=null;
            engine.start(request);
        }else if(session==null||closed){
            // A controller may have cancelled the pending start during handoff.
            if(op==null){
                startForeground(NOTICE,new Notification.Builder(this,CHANNEL)
                    .setSmallIcon(android.R.drawable.ic_media_play).setContentTitle("LingTube").build());
                stopForeground(STOP_FOREGROUND_REMOVE);
            }
            stopSelf(startId);return START_NOT_STICKY;
        }
        if("prev".equals(op))engine.step(-1);
        if("next".equals(op))engine.step(1);
        if("pause".equals(op))engine.pause();
        if("play".equals(op))engine.resume();
        if(STOP.equals(op))finishPlayback(false);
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
            a.phase.equals("loading")?PlaybackState.STATE_BUFFERING:PlaybackState.STATE_PAUSED;
        long actions=PlaybackState.ACTION_PLAY|PlaybackState.ACTION_PAUSE|PlaybackState.ACTION_PLAY_PAUSE|
            PlaybackState.ACTION_STOP|PlaybackState.ACTION_SEEK_TO|PlaybackState.ACTION_SKIP_TO_PREVIOUS;
        if(a.queue.hasNext(a.id))actions|=PlaybackState.ACTION_SKIP_TO_NEXT;
        session.setPlaybackState(new PlaybackState.Builder().setActions(actions)
            .addCustomAction(STOP,"Dừng",android.R.drawable.ic_menu_close_clear_cancel)
            .setState(state,a.position(),a.playing()?1f:0f).build());
        String label=a.title.isEmpty()?"LingTube":a.title;
        String detail=a.phase.equals("failed")?"Không tải được nhạc · Bấm phát để thử lại":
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
        closed=true;
        if(live==this)live=null;
        if(forget)store(this).edit().remove("bookmark").apply();
        else remember();
        main.removeCallbacksAndMessages(null);
        if(coverTask!=null)coverTask.cancel(true);
        engine.close();
        session.setActive(false);session.release();session=null;
        foreground=false;lastNotice="";artId="";art=null;
        stopForeground(STOP_FOREGROUND_REMOVE);stopSelf();
    }
    @Override public void onDestroy(){
        if(!closed&&session!=null)finishPlayback(false);
        artwork.shutdownNow();
        super.onDestroy();
    }
}
