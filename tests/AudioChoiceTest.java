package vn.lingtube.preview;
import java.util.List;
public class AudioChoiceTest {
    public static void main(String[] args){
        List<AudioChoice> list=List.of(new AudioChoice("low","Opus",50,0),new AudioChoice("other","Opus",256,2),
            new AudioChoice("unknown","Opus",0,0),new AudioChoice("mid","AAC",128,0),new AudioChoice("top","Opus",160,0));
        String[] preferences={"best","opus","aac","low"}, expected={"top","top","mid","low"};
        for(int i=0;i<4;i++){
            AudioChoice picked=list.stream().min(AudioChoice.order(preferences[i])).orElseThrow();
            if(!picked.url.equals(expected[i]))throw new AssertionError(picked.url);
        }
        System.out.println("PASS four quality settings, original track and missing bitrate");
    }
}
