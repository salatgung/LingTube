package vn.lingtube.preview;
import android.view.KeyEvent;

/** Coalesce an OEM sending both a hardware key and a media controller callback. */
final class MediaKeys {
    private String previous="",route="";
    private long acceptedAt,previousDown=-1;
    static String map(int code){
        switch(code){
            case KeyEvent.KEYCODE_MEDIA_NEXT:
            case KeyEvent.KEYCODE_MEDIA_SKIP_FORWARD:return "next";
            case KeyEvent.KEYCODE_MEDIA_PREVIOUS:
            case KeyEvent.KEYCODE_MEDIA_SKIP_BACKWARD:return "prev";
            case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE:
            case KeyEvent.KEYCODE_HEADSETHOOK:return "toggle";
            case KeyEvent.KEYCODE_MEDIA_PLAY:return "play";
            case KeyEvent.KEYCODE_MEDIA_PAUSE:return "pause";
            case KeyEvent.KEYCODE_MEDIA_STOP:return "stop";
            default:return "";
        }
    }
    boolean accept(String op,String source,long down,long now){
        boolean transport=op.equals("toggle")||op.equals("play")||op.equals("pause");
        boolean same=op.equals(previous)||transport&&(op.equals("toggle")||previous.equals("toggle"))
            &&(previous.equals("toggle")||previous.equals("play")||previous.equals("pause"));
        if(same&&((down>0&&down==previousDown)||(now-acceptedAt<(route.equals(source)?65:180))))return false;
        previous=op;route=source;acceptedAt=now;previousDown=down;
        return true;
    }
}