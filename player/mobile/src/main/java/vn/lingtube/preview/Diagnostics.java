package vn.lingtube.preview;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.Log;

/** Local ring of lifecycle event codes. No track names, addresses or accounts. */
final class Diagnostics {
    // Only approved sound and window events, newest first. No identifiers.
    static synchronized String audioHistory(Context context){
        SharedPreferences log=context.getSharedPreferences("diagnostics",Context.MODE_PRIVATE);
        int next=log.getInt("next",0),count=0;
        StringBuilder text=new StringBuilder();
        java.text.SimpleDateFormat clock=new java.text.SimpleDateFormat("HH:mm:ss",java.util.Locale.ROOT);
        for(int n=1;n<=32&&count<12;n++){
            String entry=log.getString("event_"+((next+32-n)%32),"");
            int space=entry.indexOf(' ');
            if(space<1)continue;
            String code=entry.substring(space+1),label;
            switch(code){
                case "video_recover_audio":label="Video thiếu luồng tiếng";break;
                case "video_recover_picture":label="Hình video bị đứng";break;
                case "video_recover_stalled":label="Video bị gián đoạn";break;
                case "video_recover_error":label="Lỗi phát video";break;
                case "video_try_audio":label="Đổi nguồn âm thanh";break;
                case "video_lower_quality":label="Giảm độ phân giải";break;
                case "video_web_fallback":label="Chuyển sang WebView";break;
                case "web_retry_at_position":label="Nạp lại video tại vị trí cũ";break;
                case "audio_interrupted_focus":label="Mất quyền phát âm thanh";break;
                case "audio_interrupted_camera":label="Camera yêu cầu tạm dừng";break;
                case "audio_return_blocked":label="Chưa đủ điều kiện phát lại";break;
                case "audio_return_once":label="Đã yêu cầu phát tiếp";break;
                case "audio_playing":label="Đang phát nhạc";break;
                case "audio_route":label="Ngắt đầu ra âm thanh";break;
                case "audio_screen_off":label="Màn hình tắt";break;
                case "audio_ui_pause":label="Tạm dừng trên màn hình";break;
                case "audio_away":label="Cửa sổ bị che";break;
                case "audio_back":label="Cửa sổ hiện lại";break;
                case "audio_suppressed":label="Tạm nhường âm thanh";break;
                case "media_session_pause":case "media_activity_pause":label="Phím tạm dừng";break;
                case "media_controller_pause":label="Bộ điều khiển yêu cầu dừng";break;
                case "media_session_toggle":case "media_activity_toggle":label="Phím phát / dừng";break;
                default:continue;
            }
            try{
                if(count>0)text.append('\n');
                text.append(clock.format(new java.util.Date(Long.parseLong(entry.substring(0,space))))).append("  ").append(label);
                count++;
            }catch(NumberFormatException ignored){}
        }
        return count==0?"Chưa có sự kiện phát nhạc.":text.toString();
    }
    static synchronized void event(Context context,String code){
        SharedPreferences log=context.getSharedPreferences("diagnostics",Context.MODE_PRIVATE);
        int slot=log.getInt("next",0);
        log.edit().putString("event_"+slot,System.currentTimeMillis()+" "+code)
            .putInt("next",(slot+1)%32).apply();
        Log.i("LingTube",code);
    }
}
