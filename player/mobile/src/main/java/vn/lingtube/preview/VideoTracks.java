package vn.lingtube.preview;

import java.util.*;
import java.net.URL;
import org.schabi.newpipe.extractor.stream.*;

/** Short edge defines quality in landscape and portrait. Never retain signed URLs on disk. */
final class VideoTracks {
    static final class Track {
        final String url,audio;
        final int lines,fps;
        final boolean avc;
        Track(String url,String audio,int lines,int fps,boolean avc){
            this.url=url;this.audio=audio;this.lines=lines;this.fps=fps;this.avc=avc;
        }
    }
    final List<Track> tracks=new ArrayList<>();
    String title="";
    private List<AudioChoice> sounds=Collections.emptyList();
    void sounds(List<AudioChoice> list){sounds=list;}
    String alternate(String current){
        if(current==null||sounds.isEmpty())return null;
        int rank=sounds.get(0).trackRank;
        String other=null;
        for(AudioChoice a:sounds){
            if(a.trackRank!=rank||current.equals(a.url))continue;
            if("AAC".equals(a.codec))return a.url;
            if(other==null)other=a.url;
        }
        return other;
    }
    // Prefer a different audio stream for a silent picture, a smaller decode for a frozen one.
    Track retry(Track active,List<Track> choices,VideoHealth.Failure why,Set<Track> used,boolean triedAudio){
        if(!triedAudio&&(why==VideoHealth.Failure.AUDIO||why==VideoHealth.Failure.ERROR)){
            String sound=alternate(active.audio);
            if(sound!=null)return new Track(active.url,sound,active.lines,active.fps,active.avc);
        }
        if(why==VideoHealth.Failure.AUDIO){
            for(Track t:choices)if(!used.contains(t)&&t.audio==null&&!t.url.equals(active.url))return t;
        }
        int limit=active.lines>720?720:active.lines>480?480:active.lines;
        for(Track t:choices)if(!used.contains(t)&&!active.url.equals(t.url)&&t.lines<=limit&&t.fps<=30)return t;
        for(Track t:choices)if(!used.contains(t)&&!active.url.equals(t.url)&&t.lines<=active.lines)return t;
        return null;
    }
    List<Track> candidates(boolean hd){
        ArrayList<Track> options=new ArrayList<>();
        for(Track t:tracks)if(t.lines>0&&t.lines<=(hd?1080:480))options.add(t);
        options.sort(Comparator.<Track>comparingInt(t->hd&&t.lines>=720?(t.fps>30?1:0):2)
            .thenComparingInt(t->hd?-t.lines:Math.abs(t.lines-360))
            .thenComparingInt(t->t.fps>30?1:0)
            .thenComparingInt(t->t.avc?0:1)
            .thenComparingInt(t->t.audio==null?0:1));
        return options;
    }
    static VideoTracks resolve(String id,String quality)throws Exception{
        StreamExtractor e=AudioSource.forVideo(id);
        VideoTracks out=new VideoTracks();
        try{out.title=e.getName();}catch(Exception ignored){}
        try{out.collect(e.getVideoStreams(),null);}catch(Exception ignored){}
        try{
            List<AudioChoice> audio=AudioSource.choose(e.getAudioStreams(),quality);
            out.sounds(audio);
            if(!audio.isEmpty())out.collect(e.getVideoOnlyStreams(),audio.get(0).url);
        }catch(Exception ignored){}
        return out;
    }
    private void collect(List<VideoStream> streams,String audio){
        for(VideoStream s:streams){
            if(!s.isUrl()||s.getDeliveryMethod()!=DeliveryMethod.PROGRESSIVE_HTTP||s.isVideoOnly()!=(audio!=null))continue;
            try{
                URL u=new URL(s.getContent());
                if(!"https".equals(u.getProtocol())||!u.getHost().endsWith(".googlevideo.com")||u.getUserInfo()!=null)continue;
                int lines=Math.min(s.getWidth(),s.getHeight());
                if(lines<=0)lines=Integer.parseInt(s.getResolution().split("p")[0]);
                String codec=String.valueOf(s.getCodec()).toLowerCase(Locale.ROOT);
                if(lines>1080||s.getWidth()>1920||s.getHeight()>1920||codec.contains("av01")||codec.contains("vp9.2"))continue;
                tracks.add(new Track(u.toString(),audio,lines,s.getFps(),codec.contains("avc")||codec.contains("h264")));
            }catch(Exception ignored){}
        }
    }
}
