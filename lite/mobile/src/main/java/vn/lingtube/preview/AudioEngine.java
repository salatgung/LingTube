package vn.lingtube.preview;

import android.os.Handler;
import android.os.Looper;
import androidx.media3.common.*;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.exoplayer.DefaultLoadControl;
import android.os.SystemClock;
import androidx.media3.datasource.DefaultHttpDataSource;
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory;
import org.json.*;
import java.io.IOException;
import java.util.List;
import java.util.concurrent.*;

/** Owned by PlaybackService. All mutations and player callbacks run on its main thread. */
final class AudioEngine {
    private final PlaybackService service;
    private final Handler main=new Handler(Looper.getMainLooper());
    private final ExecutorService executor=Executors.newFixedThreadPool(2);
    private Future<?> task;
    private ExoPlayer player,reusable;
    private Player.Listener listener;
    private Future<?> lookup;
    private int ticket;
    private String aheadId="",aheadMode="";
    private AudioSource.Result ahead;
    private long validUntil;
    private boolean usingAhead,heard;
    private final Runnable prefetch=this::prefetchNext;
    private final Runnable expireAhead=this::discardAhead;
    private AudioSource.Result result;
    final PlaybackQueue queue=new PlaybackQueue();
    String id="",token="",phase="idle",title="",author="",quality="best";
    String failureKind="";
    boolean paused,fromVideo;
    int direction=1,sequence;
    private int generation,index,retries;
    private long position,knownDuration;
    boolean reconnecting;
    private final Runnable timeout=()->retry(true);

    private final Network net;
    private final Handler monitor=new Handler(Looper.getMainLooper());
    AudioEngine(PlaybackService owner){service=owner;net=new Network(owner,this::connection);}
    private void connection(){
        if(net.online&&phase.equals("waiting")&&!paused){
            retries=0;phase="loading";reconnecting=true;service.changed();resolve();
        }
    }
    private void waitForNetwork(){
        if(player!=null){duration();position=position();}
        release();phase="waiting";reconnecting=true;index=0;
        service.changed();
        if(!paused)monitor.postDelayed(this::watchNetwork,10000);
    }
    private void watchNetwork(){
        if(!phase.equals("waiting")||paused)return;
        net.check();connection();
        if(phase.equals("waiting"))monitor.postDelayed(this::watchNetwork,10000);
    }
    // Only one future track may hold extraction data. No second decoder or stream.
    void discardAhead(){
        main.removeCallbacks(prefetch);
        main.removeCallbacks(expireAhead);
        ticket++;
        if(lookup!=null)lookup.cancel(true);
        lookup=null;ahead=null;aheadId="";aheadMode="";
    }
    void queueChanged(){
        discardAhead();
        if(playing())main.postDelayed(prefetch,1800);
    }
    private void prefetchNext(){
        if(!playing()||paused||lookup!=null||ahead!=null)return;
        String key=queue.peekNext(id),mode=quality;
        if(key==null||id.equals(key))return;
        // For long mixes delay extraction so the URL is still usable at the end.
        long remaining=duration()-position();
        if(remaining>270000){main.postDelayed(prefetch,remaining-180000);return;}
        int stamp=++ticket;
        lookup=executor.submit(()->{
            try{
                AudioSource.Result data=AudioSource.resolve(key,mode);
                main.post(()->{
                    if(stamp!=ticket)return;
                    lookup=null;
                    if(data.choices.isEmpty()||!key.equals(queue.peekNext(id))||!mode.equals(quality))return;
                    aheadId=key;aheadMode=mode;ahead=data;
                    validUntil=SystemClock.elapsedRealtime()+300000;
                    main.postDelayed(expireAhead,300000);
                });
            }catch(Exception|LinkageError ignored){
                main.post(()->{if(stamp==ticket)lookup=null;});
            }
        });
    }
    private void clearMedia(){
        heard=false;
        ExoPlayer p=player;player=null;
        if(p!=null){
            if(listener!=null)p.removeListener(listener);
            listener=null;p.stop();p.clearMediaItems();
        }
    }
    private void release(){
        generation++;
        monitor.removeCallbacksAndMessages(null);
        main.removeCallbacksAndMessages(null);
        discardAhead();
        if(task!=null)task.cancel(true);
        task=null;result=null;usingAhead=false;
        clearMedia();
    }
    void close(){
        net.close();
        release();
        if(reusable!=null){reusable.release();reusable=null;}
        executor.shutdownNow();
    }
    long position(){return player==null?position:Math.max(0,player.getCurrentPosition());}
    long duration(){
        long now=player==null?0:player.getDuration();
        if(now>0)knownDuration=now;
        return knownDuration;
    }
    boolean playing(){return player!=null&&player.isPlaying();}
    boolean audibleBeforePause(){return heard&&!paused&&player!=null&&phase.equals("ready");}
    boolean readyToReturn(){
        return paused&&player!=null&&player.getPlayerError()==null&&!player.getPlayWhenReady()
            &&player.getPlaybackState()==Player.STATE_READY&&phase.equals("ready");
    }
    boolean stopped(){return phase.equals("ended")||phase.equals("failed");}
    static boolean validId(String id){return id.matches("[A-Za-z0-9_-]{11}");}
    private static void readIds(JSONArray source,List<String> dest,int limit){
        dest.clear();
        if(source==null)return;
        for(int i=0;i<source.length()&&i<limit;i++){
            String item=source.optString(i);
            if(validId(item))dest.add(item);
        }
    }
    void updateQueue(JSONObject request){
        readIds(request.optJSONArray("ids"),queue.ids,5000);
        readIds(request.optJSONArray("historyIds"),queue.history,300);
        readIds(request.optJSONArray("forwardIds"),queue.forward,300);
        queue.shuffled=request.optBoolean("shuffle");
    }
    void start(JSONObject request){
        token=request.optString("token");
        quality=request.optString("quality","best");
        fromVideo=request.optBoolean("fromVideo");
        updateQueue(request);
        direction=request.optInt("direction",1);
        if(id.equals(request.optString("id")))duration();
        else knownDuration=0;
        long hint=request.optLong("duration");
        if(hint>0)knownDuration=clamp(hint);
        begin(request.optString("id"),request.optString("title"),request.optString("author"),
            clamp(request.optLong("ms")),request.optBoolean("paused"));
    }
    private long requestedAt;
    private void begin(String key,String label,String artist,long ms,boolean pause){
        requestedAt=SystemClock.elapsedRealtime();
        AudioSource.Result cached=key.equals(aheadId)&&quality.equals(aheadMode)
            &&SystemClock.elapsedRealtime()<validUntil?ahead:null;
        release();
        failureKind="";reconnecting=false;sequence++;id=key;title=label;author=artist;
        paused=pause;position=ms;index=0;retries=0;result=null;
        phase="loading";service.changed();
        if(cached!=null){usingAhead=true;accept(cached);}
        else resolve();
    }
    private void accept(AudioSource.Result found){
        Diagnostics.event(service,"resolve_ms_"+(SystemClock.elapsedRealtime()-requestedAt));
        result=found;
        if(found.choices.isEmpty()){
            Diagnostics.event(service,"stream_unavailable");
            retry(false);return;
        }
        if(!found.title.isEmpty())title=found.title;
        if(!found.author.isEmpty())author=found.author;
        prepare();
    }
    private void resolve(){
        if(!net.route()){net.online=false;waitForNetwork();return;}
        int current=++generation;
        final String key=id,mode=quality;
        main.postDelayed(timeout,11500);
        task=executor.submit(()->{
            try{
                final AudioSource.Result found=AudioSource.resolve(key,mode);
                main.post(()->{
                    if(current!=generation)return;
                    task=null;accept(found);
                });
            }catch(Exception|LinkageError failure){
                main.post(()->{if(current==generation)retry(failure instanceof IOException);});
            }
        });
    }
    private void retry(boolean network){
        if(!net.available()){net.online=false;waitForNetwork();return;}
        if(player!=null){duration();position=position();}
        release();
        if(network&&retries<1){
            reconnecting=true;Diagnostics.event(service,"stream_retry_"+(retries+1));
            retries++;long delay=650;
            phase="loading";index=0;
            main.postDelayed(this::resolve,delay);
        }else{
            Diagnostics.event(service,network?"stream_network_failed":"stream_failed");
            failureKind=network?"network":"stream";reconnecting=false;phase="failed";paused=true;
        }
        service.changed();
    }
    private void prepare(){
        clearMedia();
        final int serial=++generation;
        final AudioChoice choice=result.choices.get(index);
        try{
            if(reusable==null){
                DefaultHttpDataSource.Factory http=new DefaultHttpDataSource.Factory()
                    .setConnectTimeoutMs(4500).setReadTimeoutMs(5500).setUserAgent("LingTubeLite/0.9.4");
                DefaultLoadControl load=new DefaultLoadControl.Builder()
                    .setBufferDurationsMsForStreaming(8000,22000,850,2200)
                    .setTargetBufferBytes(2*1024*1024).setBackBuffer(0,false).build();
                reusable=new ExoPlayer.Builder(service,new EqRenderer(service)).setLoadControl(load)
                    .setMediaSourceFactory(new DefaultMediaSourceFactory(http)).build();
                reusable.setAudioAttributes(new AudioAttributes.Builder().setUsage(C.USAGE_MEDIA)
                    .setContentType(C.AUDIO_CONTENT_TYPE_MUSIC).build(),true);
                reusable.setHandleAudioBecomingNoisy(true);
                reusable.setWakeMode(C.WAKE_MODE_NETWORK);
            }
            final ExoPlayer p=reusable;
            player=p;
            listener=new Player.Listener(){
                @Override public void onPlayerError(PlaybackException ex){
                    if(serial!=generation||player!=p)return;
                    duration();position=position();
                    main.post(()->{
                        if(serial!=generation||player!=p)return;
                        if(usingAhead){
                            Diagnostics.event(service,"refresh_cached_stream");
                            reconnecting=true;release();phase="loading";index=0;service.changed();resolve();return;
                        }
                        int next=index+1;
                        while(next<result.choices.size()&&result.choices.get(next).codec.equals(choice.codec))next++;
                        if(index==0&&next<result.choices.size()&&result.choices.get(next).trackRank==choice.trackRank){
                            index=next;phase="loading";prepare();
                        }else retry(ex.getCause() instanceof IOException ||
                            (ex.errorCode>=2000&&ex.errorCode<3000));
                    });
                }
                @Override public void onPlaybackStateChanged(int state){
                    if(serial!=generation||player!=p||p.getPlayerError()!=null)return;
                    if(state==Player.STATE_READY){
                        if(reconnecting)Diagnostics.event(service,"stream_recovered");
                        reconnecting=false;duration();phase="ready";main.removeCallbacks(timeout);
                    }else if(state==Player.STATE_BUFFERING){
                        phase="loading";main.removeCallbacks(timeout);main.postDelayed(timeout,20000);
                    }else if(state==Player.STATE_ENDED){
                        main.removeCallbacks(timeout);
                        main.post(()->{
                            if(serial!=generation||player!=p||p.getPlaybackState()!=Player.STATE_ENDED)return;
                            if(!paused&&queue.hasNext(id)){step(1);return;}
                            phase="ended";paused=true;position=0;release();service.changed();
                        });
                        return;
                    }
                    service.changed();
                }
                @Override public void onPlayWhenReadyChanged(boolean value,int reason){
                    if(serial!=generation||player!=p||p.getPlayerError()!=null)return;
                    if(!value&&reason==Player.PLAY_WHEN_READY_CHANGE_REASON_AUDIO_FOCUS_LOSS&&audibleBeforePause())
                        service.interrupted("focus");
                    if(!value)heard=false;
                    paused=!value;service.changed();
                }
                @Override public void onIsPlayingChanged(boolean playing){
                    if(serial!=generation||player!=p)return;
                    if(playing){
                        heard=true;
                        Diagnostics.event(service,"audio_playing");
                    }else if(p.getPlaybackSuppressionReason()==Player.PLAYBACK_SUPPRESSION_REASON_TRANSIENT_AUDIO_FOCUS_LOSS)
                        Diagnostics.event(service,"audio_suppressed");
                    main.removeCallbacks(prefetch);
                    if(playing&&requestedAt>0){Diagnostics.event(service,"playing_ms_"+(SystemClock.elapsedRealtime()-requestedAt));requestedAt=0;}
                    if(playing)main.postDelayed(prefetch,1400);
                    else if(!p.getPlayWhenReady())discardAhead();
                    service.changed();
                }
            };
            p.addListener(listener);
            main.removeCallbacks(timeout);main.postDelayed(timeout,20000);
            p.setMediaItem(MediaItem.fromUri(choice.url),position);
            p.setPlayWhenReady(!paused);p.prepare();
            service.changed();
        }catch(RuntimeException|LinkageError failure){retry(false);}
    }
    void pause(){
        discardAhead();paused=true;
        if(phase.equals("waiting")||phase.equals("loading")&&player==null){release();phase="expired";reconnecting=false;}
        if(player!=null)player.pause();
        service.changed();
    }
    void resume(){
        if(phase.equals("waiting")||phase.equals("expired")||stopped()){begin(id,title,author,position,false);return;}
        paused=false;
        if(player!=null)player.play();
        service.changed();
    }
    private static long clamp(long ms){return Math.max(0,Math.min(604800000L,ms));}
    void seek(long ms){
        position=clamp(ms);
        if(player!=null)player.seekTo(position);
        if(playing()&&ahead==null&&lookup==null){
            main.removeCallbacks(prefetch);main.postDelayed(prefetch,1800);
        }
        service.changed();
    }
    void jump(int index){
        if(index<0||index>=queue.ids.size())return;
        String target=queue.ids.get(index);
        if(target.equals(id)){seek(0);return;}
        queue.history.add(id);
        if(queue.history.size()>300)queue.history.remove(0);
        queue.forward.clear();
        direction=1;knownDuration=0;begin(target,"","",0,false);
    }
    void step(int delta){
        String next=queue.step(id,delta);
        if(next==null){if(delta<0)seek(0);return;}
        direction=delta;
        knownDuration=0;begin(next,"","",0,false);
    }
    JSONObject snapshot(boolean includeTrail) throws JSONException{
        JSONObject s=new JSONObject().put("nativeSession",true).put("token",token).put("id",id)
            .put("failure",failureKind).put("phase",phase).put("reconnecting",reconnecting).put("paused",paused).put("ms",position()).put("duration",duration())
            .put("title",title).put("author",author).put("quality",quality).put("sequence",sequence)
            .put("direction",direction).put("fromVideo",fromVideo);
        if(includeTrail)s.put("historyIds",new JSONArray(queue.history)).put("forwardIds",new JSONArray(queue.forward));
        if(player!=null&&result!=null){
            AudioChoice a=result.choices.get(index);
            Format f=player.getAudioFormat();
            String codec=a.codec;
            if(f!=null&&f.sampleMimeType!=null){
                if(f.sampleMimeType.equals("audio/opus"))codec="Opus";
                if(f.sampleMimeType.equals("audio/mp4a-latm"))codec="AAC";
            }
            s.put("codec",codec).put("rate",f!=null&&f.averageBitrate>0?Math.round(f.averageBitrate/1000f):a.kbps);
        }
        return s;
    }
}
