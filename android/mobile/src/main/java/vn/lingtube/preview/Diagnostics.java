package vn.lingtube.preview;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.Log;

/** Local ring of lifecycle event codes. No track names, addresses or accounts. */
final class Diagnostics {
    static synchronized void event(Context context,String code){
        SharedPreferences log=context.getSharedPreferences("diagnostics",Context.MODE_PRIVATE);
        int slot=log.getInt("next",0);
        log.edit().putString("event_"+slot,System.currentTimeMillis()+" "+code)
            .putInt("next",(slot+1)%32).apply();
        Log.i("LingTube",code);
    }
}
