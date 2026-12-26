package vn.lingtube.preview;

import android.app.PendingIntent;
import android.content.*;
import android.media.MediaDescription;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.*;
import android.view.KeyEvent;
import java.util.*;
import org.json.*;

/** All calls on main. The current owner can change without replacing the Android session. */
final class MediaControls extends MediaSession.Callback {
    interface Owner { void transport(String op,long value); }
    static final String STOP="vn.lingtube.preview.STOP";
    private static MediaControls current;
    private final MediaKeys gate=new MediaKeys();
    private final Handler handler=new Handler(Looper.getMainLooper());
    private final Context app;
    final MediaSession session;
    private Owner owner;
    private List<String> ids=Collections.emptyList();
    private JSONArray titles;
    private int first=-1,last=-1,nowAt=-1;
    private String info="";
    private int lastVideoState=-1;
    private long lastClock,lastPosition;
    private final Runnable release=this::releaseIfIdle;
    private String queued="";
    private final Runnable cancelQueued=()->queued="";

    private MediaControls(Context c){
        app=c.getApplicationContext();
        session=new MediaSession(app,"LingTube");
        session.setFlags(MediaSession.FLAG_HANDLES_MEDIA_BUTTONS|MediaSession.FLAG_HANDLES_TRANSPORT_CONTROLS);
        session.setCallback(this,handler);
        session.setSessionActivity(PendingIntent.getActivity(app,0,new Intent(app,BrowserActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP|Intent.FLAG_ACTIVITY_CLEAR_TOP),PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE));
        session.setQueueTitle("LingTube Lite");
    }
    static MediaControls claim(Context c,Owner next){
        if(current==null)current=new MediaControls(c);
        MediaControls control=current;
        control.handler.removeCallbacks(control.release);
        control.owner=next;control.info="";control.lastVideoState=-1;
        if(!control.session.isActive())control.session.setActive(true);
        if(!control.queued.isEmpty()){
            String action=control.queued;
            control.queued="";
            control.handler.post(()->{if(control.owner==next)next.transport(action,0);});
        }
        return control;
    }
    void detach(Owner old){
        if(owner!=old)return;
        owner=null;
        // The watch command / service launch follows asynchronously on the same looper.
        handler.postDelayed(release,1000);
    }
    private void releaseIfIdle(){
        if(owner!=null||current!=this)return;
        handler.removeCallbacksAndMessages(null);
        session.setActive(false);session.release();current=null;
    }
    private boolean send(String op,String source,long down){
        if(!gate.accept(op,source,down,SystemClock.uptimeMillis())){
            Diagnostics.event(app,"media_duplicate_"+source+"_"+op);return true;
        }
        Diagnostics.event(app,"media_"+source+"_"+op);
        if(owner!=null)owner.transport(op,0);
        else{
            queued=op;handler.removeCallbacks(cancelQueued);handler.postDelayed(cancelQueued,800);
        }
        return true;
    }
    private boolean cameraPause(){
        if(Build.VERSION.SDK_INT<28||!(owner instanceof PlaybackService))return false;
        try{
            return InterruptionGate.cameraController(session.getCurrentControllerInfo().getPackageName());
        }catch(RuntimeException unavailable){return false;}
    }
    private boolean key(KeyEvent e,String source){
        if(e==null)return false;
        String op=MediaKeys.map(e.getKeyCode());
        if(op.isEmpty())return false;
        if(e.getAction()!=KeyEvent.ACTION_DOWN||e.getRepeatCount()!=0||e.isCanceled())return true;
        if(op.equals("pause")&&source.equals("session")&&e.getDeviceId()<0&&cameraPause())op="cameraPause";
        return send(op,source,e.getDownTime());
    }
    static boolean foreground(KeyEvent e){return current!=null&&current.key(e,"activity");}
    @Override public boolean onMediaButtonEvent(Intent intent){
        KeyEvent event=intent.getParcelableExtra(Intent.EXTRA_KEY_EVENT);
        if(key(event,"session"))return true;
        if(event!=null&&event.getAction()==KeyEvent.ACTION_DOWN)
            Diagnostics.event(app,"media_unmapped_"+event.getKeyCode());
        return super.onMediaButtonEvent(intent);
    }
    @Override public void onPlay(){send("play","controller",0);}
    @Override public void onPause(){send(cameraPause()?"cameraPause":"pause","controller",0);}
    @Override public void onStop(){send("stop","controller",0);}
    @Override public void onSkipToPrevious(){send("prev","controller",0);}
    @Override public void onSkipToNext(){send("next","controller",0);}
    @Override public void onCustomAction(String name,Bundle extras){if(STOP.equals(name))onStop();}
    @Override public void onSeekTo(long ms){if(owner!=null)owner.transport("seek",Math.max(0,ms));}
    @Override public void onSkipToQueueItem(long row){
        if(owner!=null&&row>=first&&row<last&&row>=0)owner.transport("item",row);
    }
    // A bounded window avoids the Binder transaction limit for very large playlists.
    String title(String id){
        int at=ids.indexOf(id);
        return at>=0&&titles!=null?titles.optString(at):"";
    }
    void queue(List<String> tracks,JSONArray labels){
        ids=new ArrayList<>(tracks);titles=labels;first=last=-1;nowAt=-1;
    }
    private void updateWindow(String id){
        nowAt=ids.indexOf(id);
        int from=Math.max(0,Math.min(nowAt-20,ids.size()-41)),until=Math.min(from+41,ids.size());
        if(first==from&&last==until)return;
        first=from;last=until;
        ArrayList<MediaSession.QueueItem> rows=new ArrayList<>();
        for(int n=from;n<until;n++){
            String name=titles==null?"":titles.optString(n);
            if(name.isEmpty())name="Bài "+(n+1);
            rows.add(new MediaSession.QueueItem(new MediaDescription.Builder()
                .setMediaId(ids.get(n)).setTitle(name).build(),n));
        }
        session.setQueue(rows);
    }
    void state(Owner source,String id,int status,long ms,boolean playing){
        if(owner!=source)return;
        if(nowAt<0||nowAt>=ids.size()||!id.equals(ids.get(nowAt)))updateWindow(id);
        long actions=PlaybackState.ACTION_PLAY|PlaybackState.ACTION_PAUSE|PlaybackState.ACTION_PLAY_PAUSE|
            PlaybackState.ACTION_STOP|PlaybackState.ACTION_SEEK_TO|PlaybackState.ACTION_SKIP_TO_PREVIOUS;
        if(ids.size()>1&&nowAt>=0)actions|=PlaybackState.ACTION_SKIP_TO_NEXT|PlaybackState.ACTION_SKIP_TO_QUEUE_ITEM;
        session.setPlaybackState(new PlaybackState.Builder().setActions(actions)
            .setActiveQueueItemId(nowAt).addCustomAction(STOP,"Dừng",android.R.drawable.ic_menu_close_clear_cancel)
            .setState(status,Math.max(ms,0),playing?1f:0f).build());
    }
    void video(Owner source,JSONObject data,boolean changedQueue){
        if(owner!=source)return;
        JSONArray tracks=data.optJSONArray("ids");
        if(changedQueue&&tracks!=null){
            ArrayList<String> list=new ArrayList<>();
            for(int i=0;i<tracks.length()&&i<5000;i++)list.add(tracks.optString(i));
            queue(list,data.optJSONArray("names"));
        }
        String id=data.optString("id"),title=data.optString("title","LingTube"),artist=data.optString("author");
        long duration=data.optLong("duration"),pos=data.optLong("ms"),now=SystemClock.elapsedRealtime();
        String signature=id+"|"+title+"|"+artist+"|"+duration;
        boolean changed=!signature.equals(info);
        if(changed){
            info=signature;
            session.setMetadata(new MediaMetadata.Builder().putString(MediaMetadata.METADATA_KEY_MEDIA_ID,id)
                .putString(MediaMetadata.METADATA_KEY_TITLE,title).putString(MediaMetadata.METADATA_KEY_ARTIST,artist)
                .putLong(MediaMetadata.METADATA_KEY_DURATION,duration).build());
        }
        int next=data.optBoolean("paused")?PlaybackState.STATE_PAUSED:data.optBoolean("buffering")?
            PlaybackState.STATE_BUFFERING:PlaybackState.STATE_PLAYING;
        boolean playing=next==PlaybackState.STATE_PLAYING;
        long drift=Math.abs(pos-lastPosition-(playing?now-lastClock:0));
        if(changed||changedQueue||next!=lastVideoState||drift>1200||now-lastClock>=10000){
            lastClock=now;lastPosition=pos;lastVideoState=next;
            state(source,id,next,pos,playing);
        }
    }
}