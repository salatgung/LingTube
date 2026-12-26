package vn.lingtube.preview;

import java.util.Arrays;
public class MediaKeysTest {
    static void check(boolean ok){if(!ok)throw new AssertionError();}
    public static void main(String[] args){
        int[] codes={87,88,85,79,126,127,86,24,25,21,22,272,273};
        String[] actions={"next","prev","toggle","toggle","play","pause","stop","","","","","next","prev"};
        for(int n=0;n<codes.length;n++)check(MediaKeys.map(codes[n]).equals(actions[n]));
        MediaKeys gate=new MediaKeys();
        check(gate.accept("next","activity",100,100));
        check(!gate.accept("next","session",100,110));
        check(!gate.accept("next","controller",0,180));
        check(gate.accept("next","activity",316,316));
        check(gate.accept("prev","activity",325,325));
        check(gate.accept("toggle","session",430,430));
        check(!gate.accept("pause","controller",0,471));
        check(gate.accept("pause","controller",0,800));
        check(gate.accept("play","controller",0,810));
        PlaybackQueue q=new PlaybackQueue();
        q.ids.addAll(Arrays.asList("A","B","C"));
        check(q.step("C",1).equals("A"));
        check(q.step("A",-1).equals("C"));
        q.shuffled=true;
        q.history.add("B");
        check(q.step("A",-1).equals("B"));
        check(q.step("B",1).equals("A"));
        System.out.println("PASS media key mappings, duplicate suppression, volume/D-pad passthrough, queue wrap and shuffle");
    }
}
