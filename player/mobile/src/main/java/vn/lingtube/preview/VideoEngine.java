package vn.lingtube.preview;

import android.os.*;
import android.view.*;
import android.widget.FrameLayout;
import androidx.media3.common.*;
import androidx.media3.datasource.DefaultHttpDataSource;
import androidx.media3.exoplayer.*;
import androidx.media3.exoplayer.source.*;
import androidx.media3.exoplayer.analytics.AnalyticsListener;
import org.json.*;
import java.util.*;
import java.util.concurrent.*;

/** One foreground decoder. Resizing never reloads media or changes playback intent. */
final class VideoEngine {
    interface Listener {
        void snapshot(JSONObject state);
        void label(String value);
        void fallback(long time,boolean paused);
    }
    private final BrowserActivity host;
    private final Listener listener;
    private final Handler main=new Handler(Looper.getMainLooper());
    private final FrameLayout frame;
    private final SurfaceView screen;
    private final int key;
    private final String id,quality;
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private Future<?> resolution;
    private VideoTracks tracks;
    private List<VideoTracks.Track> options;
    private ExoPlayer player;
    private Player.Listener events;
    private DefaultMediaSourceFactory sources;
    private boolean stopped,paused,hd,ended,rendered,resolving,visible=true,audioStarted,triedAudio;
    private final VideoHealth health=new VideoHealth();
    private final Set<VideoTracks.Track> used=new HashSet<>();
    private VideoTracks.Track currentTrack;
    private int retries;
    private long lastGood;
    private int goodFrames,goodAudio;
    void visible(boolean show){if(visible!=show){visible=show;health.reset();}}
    private long position,duration,started,bufferStart;
    private int serial,vw,vh;
    private final Runnable pulse=this::tick,timeout=()->failed(VideoHealth.Failure.STALLED);
    private final View.OnLayoutChangeListener resize=(v,l,t,r,b,ol,ot,or,ob)->fit();
    VideoEngine(BrowserActivity host,FrameLayout frame,JSONObject request,Listener l){
        this.host=host;this.frame=frame;listener=l;
        key=request.optInt("key");id=request.optString("id");quality=request.optString("quality","best");
        duration=request.optLong("duration");position=request.optLong("ms");paused=request.optBoolean("paused");
        hd=host.getSharedPreferences("tone",0).getBoolean("hd",true);
        screen=new SurfaceView(host);
        frame.addView(screen,0,new FrameLayout.LayoutParams(-1,-1,Gravity.CENTER));
        frame.addOnLayoutChangeListener(resize);
    }
    void start(){
        if(stopped||resolving||tracks!=null)return;
        listener.label(hd?"HD":"SD");
        if(!host.network.route()){host.notice("Đang chờ kết nối mạng…");return;}
        resolving=true;started=SystemClock.elapsedRealtime();
        main.postDelayed(timeout,11000);
        resolution=worker.submit(()->{
            try{
                VideoTracks found=VideoTracks.resolve(id,quality);
                main.post(()->{
                    if(stopped)return;
                    resolving=false;tracks=found;
                    Diagnostics.event(host,"video_resolve_ms_"+(SystemClock.elapsedRealtime()-started));
                    select();
                });
            }catch(Exception|LinkageError error){main.post(()->failed(VideoHealth.Failure.ERROR));}
        });
    }
    boolean paused(){return paused;}
    long position(){return player==null||ended?position:Math.max(0,player.getCurrentPosition());}
    void toggle(){
        if(stopped)return;
        if(tracks!=null&&tracks.candidates(!hd).isEmpty()){
            host.notice("Video này không có mức chất lượng phù hợp.");return;
        }
        position=position();hd=!hd;started=SystemClock.elapsedRealtime();
        host.getSharedPreferences("tone",0).edit().putBoolean("hd",hd).apply();
        listener.label(hd?"HD":"SD");
        if(tracks!=null){
            List<VideoTracks.Track> next=tracks.candidates(hd);
            if(options!=null&&!next.isEmpty()&&currentTrack==next.get(0)){
                listener.label(hd&&next.get(0).lines<720?next.get(0).lines+"p":(hd?"HD":"SD"));
                publish();return;
            }
            select();
        }
    }
    private void select(){
        options=tracks.candidates(hd);used.clear();retries=0;triedAudio=false;
        if(options.isEmpty()){fallback();return;}
        currentTrack=options.get(0);prepare();
    }
    private void fit(){
        if(stopped||vw<=0||vh<=0||frame.getWidth()<2||frame.getHeight()<2)return;
        double scale=Math.min(frame.getWidth()/(double)vw,frame.getHeight()/(double)vh);
        int w=(int)Math.round(vw*scale),h=(int)Math.round(vh*scale);
        if(screen.getLayoutParams().width!=w||screen.getLayoutParams().height!=h)
            screen.setLayoutParams(new FrameLayout.LayoutParams(w,h,Gravity.CENTER));
    }
    private void create(){
        DefaultHttpDataSource.Factory http=new DefaultHttpDataSource.Factory()
            .setConnectTimeoutMs(4500).setReadTimeoutMs(6000).setUserAgent("LingTube/0.9.5");
        sources=new DefaultMediaSourceFactory(http);
        DefaultLoadControl buffers=new DefaultLoadControl.Builder()
            .setBufferDurationsMsForStreaming(7000,17000,950,2000)
            .setTargetBufferBytes(10*1024*1024).setBackBuffer(0,false).build();
        player=new ExoPlayer.Builder(host,new EqRenderer(host)).setLoadControl(buffers)
            .setMediaSourceFactory(sources).build();
        player.setAudioAttributes(new AudioAttributes.Builder().setUsage(C.USAGE_MEDIA)
            .setContentType(C.AUDIO_CONTENT_TYPE_MUSIC).build(),true);
        player.setHandleAudioBecomingNoisy(true);
        player.setVideoSurfaceView(screen);
        player.addAnalyticsListener(new AnalyticsListener(){
            @Override public void onAudioPositionAdvancing(EventTime time,long start){
                if(!stopped)audioStarted=true;
            }
            @Override public void onDroppedVideoFrames(EventTime time,int count,long elapsed){
                if(!stopped)Diagnostics.event(host,"video_drops_"+count+"_ms_"+elapsed);
            }
        });
    }
    private void prepare(){
        main.removeCallbacks(timeout);main.removeCallbacks(pulse);
        final int current=++serial;
        rendered=false;ended=false;bufferStart=SystemClock.elapsedRealtime();
        VideoTracks.Track track=currentTrack;used.add(track);
        health.reset();audioStarted=false;lastGood=position;goodFrames=goodAudio=0;
        try{
            if(player==null)create();
            if(events!=null)player.removeListener(events);
            events=new Player.Listener(){
                @Override public void onPlayerError(PlaybackException error){
                    VideoHealth.Failure cause=VideoHealth.Failure.ERROR;
                    if(error instanceof ExoPlaybackException ex&&ex.rendererFormat!=null){
                        String mime=ex.rendererFormat.sampleMimeType;
                        if(mime!=null&&mime.startsWith("video/"))cause=VideoHealth.Failure.PICTURE;
                        if(mime!=null&&mime.startsWith("audio/"))cause=VideoHealth.Failure.AUDIO;
                    }
                    Diagnostics.event(host,"video_error_"+error.errorCode);
                    VideoHealth.Failure reason=cause;
                    main.post(()->{if(current==serial&&!stopped)failed(reason);});
                }
                @Override public void onVideoSizeChanged(VideoSize size){
                    if(current!=serial||stopped||size.width<=0||size.height<=0)return;
                    vw=size.width;vh=size.height;fit();
                    listener.label(hd&&Math.min(vw,vh)<720?Math.min(vw,vh)+"p":(hd?"HD":"SD"));
                }
                @Override public void onRenderedFirstFrame(){
                    if(stopped||current!=serial)return;
                    rendered=true;
                    Diagnostics.event(host,"video_first_ms_"+(SystemClock.elapsedRealtime()-started));
                    publish();
                }
                @Override public void onPlayWhenReadyChanged(boolean play,int reason){
                    if(current!=serial||stopped||player.getPlayerError()!=null)return;
                    paused=!play;publish();
                }
                @Override public void onPlaybackStateChanged(int state){
                    if(current!=serial||stopped||player.getPlayerError()!=null)return;
                    if(state==Player.STATE_READY){
                        main.removeCallbacks(timeout);
                        if(bufferStart!=0)Diagnostics.event(host,"video_buffer_ms_"+(SystemClock.elapsedRealtime()-bufferStart));
                        bufferStart=0;
                        if(player.getDuration()>0)duration=player.getDuration();
                        publish();
                    }else if(state==Player.STATE_BUFFERING){
                        health.reset();bufferStart=SystemClock.elapsedRealtime();main.removeCallbacks(timeout);main.postDelayed(timeout,12000);
                        publish();
                    }else if(state==Player.STATE_ENDED){
                        main.removeCallbacks(timeout);position=0;ended=true;paused=true;publish();
                    }
                }
            };
            player.addListener(events);
            MediaSource source=sources.createMediaSource(MediaItem.fromUri(track.url));
            if(track.audio!=null){
                MediaSource sound=sources.createMediaSource(MediaItem.fromUri(track.audio));
                source=new MergingMediaSource(true,true,source,sound);
            }
            player.setVolume(1f);
            player.setMediaSource(source,position);
            player.setPlayWhenReady(!paused);player.prepare();
            listener.label(hd&&track.lines<720?track.lines+"p":(hd?"HD":"SD"));
            main.removeCallbacks(timeout);
            if(player.getPlaybackState()!=Player.STATE_READY)main.postDelayed(timeout,12000);
            tick();
        }catch(RuntimeException|LinkageError bad){main.post(()->{if(current==serial&&!stopped)failed(VideoHealth.Failure.ERROR);});}
    }
    private void failed(VideoHealth.Failure why){
        if(stopped)return;
        main.removeCallbacks(timeout);
        if(player!=null&&rendered&&!ended)position=why==VideoHealth.Failure.AUDIO||why==VideoHealth.Failure.PICTURE
            ?lastGood:Math.max(lastGood,position());
        Diagnostics.event(host,"video_recover_"+why.name().toLowerCase(Locale.ROOT));
        if(tracks!=null&&currentTrack!=null&&retries<2){
            VideoTracks.Track next=tracks.retry(currentTrack,options,why,used,triedAudio);
            if(next!=null){
                retries++;
                if(next.url.equals(currentTrack.url))triedAudio=true;
                if(next.url.equals(currentTrack.url))Diagnostics.event(host,"video_try_audio");
                else if(next.lines<currentTrack.lines)Diagnostics.event(host,"video_lower_quality");
                currentTrack=next;
                Diagnostics.event(host,"video_retry_"+retries+"_"+next.lines);
                prepare();return;
            }
        }
        fallback();
    }
    private void fallback(){
        if(stopped)return;
        long at=position;boolean pause=paused;
        close();listener.fallback(at,pause);
    }
    void control(String action,double sec){
        if(stopped)return;
        health.reset();
        switch(action){
            case "pause":paused=true;if(player!=null)player.pause();break;
            case "play":paused=false;if(player!=null){
                if(ended){lastGood=position=0;player.seekTo(0);}
                ended=false;player.play();
            }break;
            case "seek":position=lastGood=Math.max(0,Math.round(sec*1000));ended=false;if(player!=null)player.seekTo(position);break;
        }
        publish();
    }
    private static int count(DecoderCounters c){
        if(c==null)return -1;
        c.ensureUpdated();return c.renderedOutputBufferCount;
    }
    private void tick(){
        if(stopped)return;
        if(!paused&&!ended&&player!=null){
            long ms=position();
            boolean active=player.getPlaybackState()==Player.STATE_READY&&player.getPlayWhenReady()
                &&player.getPlaybackSuppressionReason()==Player.PLAYBACK_SUPPRESSION_REASON_NONE
                &&player.getPlayerError()==null&&(duration<=0||ms<duration-500);
            boolean hasAudio=active&&player.getCurrentTracks().isTypeSelected(C.TRACK_TYPE_AUDIO)
                &&player.getAudioFormat()!=null;
            int audio=count(player.getAudioDecoderCounters()),frames=count(player.getVideoDecoderCounters());
            VideoHealth.Failure problem=health.sample(SystemClock.elapsedRealtime(),ms,active,hasAudio,
                audioStarted,audio,frames,rendered,visible);
            if(problem!=VideoHealth.Failure.NONE){failed(problem);return;}
            if(active&&rendered&&hasAudio&&(audio!=goodAudio||audio<0&&audioStarted)&&(frames!=goodFrames||frames<0)){
                goodFrames=frames;goodAudio=audio;lastGood=ms;
            }
            publish();
        }
        main.postDelayed(pulse,paused?1200:650);
    }
    private void publish(){
        if(stopped)return;
        try{
            int ready=rendered&&player!=null&&player.getPlaybackState()==Player.STATE_READY?4:0;
            JSONObject data=new JSONObject().put("key",key).put("nativeVideo",true)
                .put("paused",paused).put("ended",ended).put("at",position()/1000d)
                .put("duration",duration/1000d).put("readyState",ready)
                .put("buffered",player==null?0:player.getBufferedPercentage()).put("videoWidth",vw).put("videoHeight",vh).put("hd",hd);
            if(tracks!=null&&tracks.title!=null&&!tracks.title.isEmpty())data.put("title",tracks.title);
            listener.snapshot(data);
        }catch(JSONException ignored){}
    }
    void close(){
        if(stopped)return;
        stopped=true;serial++;
        if(resolution!=null)resolution.cancel(true);
        worker.shutdownNow();main.removeCallbacksAndMessages(null);
        frame.removeOnLayoutChangeListener(resize);
        if(player!=null){player.clearVideoSurfaceView(screen);player.release();player=null;}
        frame.removeView(screen);
    }
}
