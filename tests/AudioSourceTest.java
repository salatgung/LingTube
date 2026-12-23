package vn.lingtube.preview;

import java.util.List;
import org.schabi.newpipe.extractor.*;
import org.schabi.newpipe.extractor.services.youtube.ItagItem;
import org.schabi.newpipe.extractor.stream.*;

public class AudioSourceTest {
    static AudioStream sample(int id,int bps,String codec,MediaFormat format,String host)throws Exception{
        ItagItem tag=ItagItem.getItag(id);
        tag.setBitrate(bps);tag.setCodec(codec);
        return new AudioStream.Builder().setId(""+id).setMediaFormat(format)
          .setContent("https://"+host+"/sample",true).setItagItem(tag)
          .setAverageBitrate(tag.getAverageBitrate()).setAudioTrackType(AudioTrackType.ORIGINAL).build();
    }
    public static void main(String[] args)throws Exception{
        NewPipe.init(new AudioSource());
        StreamExtractor e=ServiceList.YouTube.getStreamExtractor("https://www.youtube.com/watch?v=C2-5JlnpOMA");
        if(!e.getId().equals("C2-5JlnpOMA"))throw new AssertionError();
        List<AudioStream> candidates=List.of(
            sample(251,154621,"opus",MediaFormat.WEBMA,"demo.googlevideo.com"),
            sample(140,128123,"mp4a.40.2",MediaFormat.M4A,"demo.googlevideo.com"),
            sample(249,50000,"opus",MediaFormat.WEBMA,"demo.googlevideo.com"),
            sample(251,312000,"opus",MediaFormat.WEBMA,"demo.googlevideo.com.example.org"));
        String[] modes={"best","aac","opus","low"};
        int[] expected={155,128,155,50};
        for(int i=0;i<modes.length;i++){
            List<AudioChoice> checked=AudioSource.choose(candidates,modes[i]);
            if(checked.size()!=3||checked.get(0).kbps!=expected[i])throw new AssertionError(modes[i]+" "+checked.size());
            System.out.println("PASS "+modes[i]+" "+checked.get(0).codec+" "+checked.get(0).kbps);
        }
    }
}
