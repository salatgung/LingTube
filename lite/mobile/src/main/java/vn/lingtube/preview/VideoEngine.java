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
    private boolean stopped,paused,hd,ended,rendered,resolving,retried;
    private long position,duration,started,bufferStart;
    private int serial,index,vw,vh;
    private final Runnable pulse=this::tick,timeout=this::failed;
    private final View.OnLayoutChangeListener resize=(v,l,t,r,b,ol,ot,or,ob)->fit();
    VideoEngine(BrowserActivity host,FrameLayout frame,JSONObject request,Listener l){
        this.host=host;this.frame=frame;listener=l;
        key=request.optInt("key");id=request.optString("id");quality=request.optString("quality","best");
        duration=request.optLong("duration");position=request.optLong("ms");paused=request.optBoolean("paused");
        hd=host.getSharedPreferences("tone",0).getBoolean("hd",false);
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
            }catch(Exception|LinkageError error){main.post(this::failed);}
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
            if(options!=null&&!next.isEmpty()&&options.get(index)==next.get(0)){
                listener.label(hd&&next.get(0).lines<720?next.get(0).lines+"p":(hd?"HD":"SD"));
                publish();return;
            }
            select();
        }
    }
    private void select(){
        options=tracks.candidates(hd);index=0;retried=false;
        if(options.isEmpty()){fallback();return;}
        prepare();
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
            .setConnectTimeoutMs(4500).setReadTimeoutMs(6000).setUserAgent("LingTubeLite/0.9.4");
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
            @Override public void onDroppedVideoFrames(EventTime time,int count,long elapsed){
                if(!stopped)Diagnostics.event(host,"video_drops_"+count+"_ms_"+elapsed);
            }
        });
    }
    private void prepare(){
        main.removeCallbacks(timeout);main.removeCallbacks(pulse);
        final int current=++serial;
        rendered=false;ended=false;bufferStart=SystemClock.elapsedRealtime();
        VideoTracks.Track track=options.get(index);
        try{
            if(player==null)create();
            if(events!=null)player.removeListener(events);
            events=new Player.Listener(){
                @Override public void onPlayerError(PlaybackException error){
                    main.post(()->{if(current==serial&&!stopped)failed();});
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
                        bufferStart=SystemClock.elapsedRealtime();main.removeCallbacks(timeout);main.postDelayed(timeout,12000);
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
            player.setMediaSource(source,position);
            player.setPlayWhenReady(!paused);player.prepare();
            listener.label(hd&&track.lines<720?track.lines+"p":(hd?"HD":"SD"));
            main.postDelayed(timeout,12000);
            tick();
        }catch(RuntimeException|LinkageError bad){main.post(()->{if(current==serial&&!stopped)failed();});}
    }
    private void failed(){
        if(stopped)return;
        main.removeCallbacks(timeout);
        if(player!=null&&rendered)position=position();
        if(options!=null&&!retried&&options.size()>1){
            retried=true;index=1;
            // Try a smaller representation on an overloaded decoder or a slow connection.
            if(hd&&options.get(0).lines>720){
                for(int n=1;n<options.size();n++){
                    if(options.get(n).lines<=720&&options.get(n).lines>=480){index=n;break;}
                }
            }
            Diagnostics.event(host,"video_retry");prepare();
        }else fallback();
    }
    private void fallback(){
        if(stopped)return;
        long at=position;boolean pause=paused;
        close();listener.fallback(at,pause);
    }
    void control(String action,double sec){
        if(stopped)return;
        switch(action){
            case "pause":paused=true;if(player!=null)player.pause();break;
            case "play":paused=false;if(player!=null){if(ended)player.seekTo(0);player.play();}ended=false;break;
            case "seek":position=Math.max(0,Math.round(sec*1000));ended=false;if(player!=null)player.seekTo(position);break;
        }
        publish();
    }
    private void tick(){
        if(stopped)return;
        if(!paused&&!ended)publish();
        main.postDelayed(pulse,paused?1200:650);
    }
    private void publish(){
        if(stopped)return;
        try{
            int ready=rendered?4:0;
            JSONObject data=new JSONObject().put("key",key).put("nativeVideo",true)
                .put("paused",paused).put("ended",ended).put("at",position()/1000d)
                .put("duration",duration/1000d).put("readyState",ready)
                .put("videoWidth",vw).put("videoHeight",vh).put("hd",hd);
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
