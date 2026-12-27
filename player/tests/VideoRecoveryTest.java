package vn.lingtube.preview;

import java.util.*;
import static vn.lingtube.preview.VideoHealth.Failure.*;

public class VideoRecoveryTest {
    static void check(boolean ok,String name){if(!ok)throw new AssertionError(name);}
    static VideoHealth.Failure sample(boolean playing,boolean visible,boolean select,boolean audio,boolean frame,boolean clock){
        VideoHealth h=new VideoHealth();
        for(int i=0;i<25;i++){
            var state=h.sample(i*650,clock?i*650:0,playing,select,audio,audio?i*30:0,
                frame?i*20:1,true,visible);
            if(state!=NONE)return state;
        }
        return NONE;
    }
    public static void main(String[] args){
        check(sample(true,true,true,true,true,true)==NONE,"healthy");
        check(sample(true,true,false,false,true,true)==AUDIO,"picture without audio track");
        check(sample(true,true,true,false,true,true)==AUDIO,"silent decoder");
        check(sample(true,true,true,true,false,true)==PICTURE,"frozen picture");
        check(sample(true,true,true,false,false,false)==STALLED,"clock stopped");
        check(sample(true,false,true,true,false,true)==NONE,"hidden picture");
        check(sample(false,true,false,false,false,false)==NONE,"user pause, buffering or focus loss");
        VideoHealth h=new VideoHealth();
        for(int i=0;i<8;i++){
            check(h.sample(i*650,i*650,true,true,false,0,20+i,true,true)==NONE,"seek grace");
            if(i==4)h.reset();
        }
        VideoTracks v=new VideoTracks();
        var main=new VideoTracks.Track("full","opus",1080,30,true);
        var heavy=new VideoTracks.Track("heavy","opus",1080,60,false);
        var low=new VideoTracks.Track("lower","opus",720,30,true);
        var mixed=new VideoTracks.Track("mux",null,360,30,true);
        v.sounds(Arrays.asList(new AudioChoice("opus","Opus",160,0),new AudioChoice("dub","AAC",128,2),
            new AudioChoice("aac","AAC",128,0)));
        v.tracks.addAll(Arrays.asList(heavy,low,mixed));
        check(v.candidates(true).get(0)==low,"720p30 before 1080p60");
        v.tracks.add(main);
        List<VideoTracks.Track> hd=v.candidates(true);
        check(hd.get(0)==main,"1080p30");check(v.candidates(false).get(0)==mixed,"360p");
        Set<VideoTracks.Track> used=new HashSet<>();used.add(main);
        var alt=v.retry(main,hd,AUDIO,used,false);
        check(alt.url.equals("full")&&alt.audio.equals("aac"),"keep picture, AAC in same language tier");
        used.add(alt);
        check(v.retry(alt,hd,AUDIO,used,true)==mixed,"muxed backup");
        check(v.retry(main,hd,PICTURE,used,false)==low,"downshift");
        used.add(low);used.add(mixed);
        check(v.retry(low,hd,STALLED,used,true)==null,"no retry loop");
        System.out.println("PASS missing sound, clock stall, frame stall, focus, seek, same-track AAC, muxed fallback and HD downgrade");
    }
}
