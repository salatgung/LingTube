package vn.lingtube.preview;

/** Main-thread, ephemeral. A focus loss alone or bringing the app forward alone
 * cannot start playback. Windows in a split screen can return without key focus. */
final class InterruptionGate {
    static final int WINDOW=1, ACTIVITY=2, HIDDEN=4;
    static final long SETTLE_MS=750, MAX_MS=45000;
    private long away=-1, loss=-1, back=-1;
    private int covers;

    void clear(){away=loss=back=-1;covers=0;}
    private void expire(long now){
        if((away>=0&&now-away>MAX_MS)||(loss>=0&&now-loss>MAX_MS)
            ||(loss>=0&&away<0&&now-loss>2200))clear();
    }
    void leave(int type,long now,boolean listening){
        expire(now);
        if(!listening&&loss<0)return;
        if(away<0)away=now;
        covers|=type;
        back=-1;
    }
    void interrupt(long now){
        expire(now);
        if(loss<0)loss=now;
    }
    boolean returned(int type,long now){
        expire(now);
        if((covers&type)==0)return false;
        covers&=~type;
        // In multi-window, VietMap can own the focus after LingTube is visible again.
        if(type==ACTIVITY) covers&=~WINDOW;
        if(covers!=0)return false;
        if(loss<0){clear();return false;}
        back=now;
        return true;
    }
    boolean take(long now){
        expire(now);
        if(back<0||now-back<SETTLE_MS||now-back>3000||covers!=0)return false;
        clear();
        return true;
    }
    static boolean cameraController(String name){
        if(name==null)return false;
        String pkg=name.toLowerCase(java.util.Locale.ROOT);
        return pkg.contains("camera")||pkg.contains("panoram")||pkg.endsWith(".avm")
            ||pkg.endsWith(".frontview")||pkg.endsWith(".backcar")||pkg.endsWith(".car360");
    }
}
