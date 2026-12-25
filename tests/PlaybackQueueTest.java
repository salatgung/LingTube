package vn.lingtube.preview;
import java.util.List;
public final class PlaybackQueueTest {
    private static void check(boolean b){if(!b)throw new AssertionError();}
    public static void main(String[] args){
        PlaybackQueue q=new PlaybackQueue();
        check(q.step("a",1)==null);
        q.ids.add("a");check(!q.hasNext("a")&&q.peekNext("a")==null);
        q.ids.addAll(List.of("b","c"));
        check(q.hasNext("c")&&!q.hasNext("x"));
        check("a".equals(q.peekNext("c"))&&q.history.isEmpty());
        check("a".equals(q.step("c",1)));
        check("c".equals(q.step("a",-1)));
        q.shuffled=true;q.history.clear();q.forward.clear();
        q.history.addAll(List.of("b","removed","a"));
        check("b".equals(q.step("a",-1)));
        q.forward.add("removed");
        check("a".equals(q.peekNext("b"))&&q.forward.size()==2);
        check("a".equals(q.step("b",1)));
        check("b".equals(q.step("a",1)));
        String id="b";
        for(int i=0;i<900;i++)id=q.step(id,1);
        check("b".equals(id)&&q.history.size()==300);
        System.out.println("PASS queue wrap, one track, shuffle history, forward, deleted entries and cap");
    }
}
