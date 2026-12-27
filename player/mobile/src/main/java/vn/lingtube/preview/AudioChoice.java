package vn.lingtube.preview;

import java.util.Comparator;

final class AudioChoice {
    final String url,codec;
    final int kbps,trackRank;
    AudioChoice(String url,String codec,int kbps,int trackRank){
        this.url=url;this.codec=codec;this.kbps=kbps;this.trackRank=trackRank;
    }
    static Comparator<AudioChoice> order(String preference){
        boolean low="low".equals(preference);
        return Comparator.<AudioChoice>comparingInt(a->a.trackRank)
            .thenComparingInt(a->a.codec.equalsIgnoreCase(preference)?0:1)
            .thenComparingInt(a->a.kbps<=0?Integer.MAX_VALUE:low?a.kbps:-a.kbps)
            .thenComparingInt(a->a.codec.equals("Opus")?0:1);
    }
}
