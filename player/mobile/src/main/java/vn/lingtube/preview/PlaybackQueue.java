package vn.lingtube.preview;

import java.util.ArrayList;
import java.util.List;

/** Keeps media buttons and automatic advances independent of the web view. */
final class PlaybackQueue {
    final List<String> ids = new ArrayList<>(), history = new ArrayList<>(), forward = new ArrayList<>();
    boolean shuffled;
    boolean hasNext(String id) {return ids.size()>1 && ids.contains(id);}
    String peekNext(String id) {
        int at=ids.indexOf(id);
        if(at<0||ids.size()<2)return null;
        if(shuffled)for(int i=forward.size()-1;i>=0;i--){
            String candidate=forward.get(i);
            if(!candidate.equals(id)&&ids.contains(candidate))return candidate;
        }
        return ids.get((at+1)%ids.size());
    }
    String step(String id, int delta) {
        int at=ids.indexOf(id);
        if(at<0 || ids.size()<2)return null;
        List<String> trail=delta<0?history:forward;
        String next=null;
        while(shuffled && !trail.isEmpty()){
            String candidate=trail.remove(trail.size()-1);
            if(!candidate.equals(id)&&ids.contains(candidate)){next=candidate;break;}
        }
        List<String> undo=delta<0?forward:history;
        undo.add(id);
        if(undo.size()>300)undo.remove(0);
        return next==null?ids.get((at+delta+ids.size())%ids.size()):next;
    }
}
