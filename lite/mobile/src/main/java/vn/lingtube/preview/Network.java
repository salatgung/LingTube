package vn.lingtube.preview;
import android.content.Context;
import android.net.*;
import android.os.*;
/** One callback for each active owner, with all transitions serialized on main. */
final class Network extends ConnectivityManager.NetworkCallback {
    final ConnectivityManager cm;
    final Handler main=new Handler(Looper.getMainLooper());
    final Runnable changed;
    boolean open,online,probing;
    private android.net.Network verified;
    private long validTo;
    private static final java.util.concurrent.ExecutorService checkPool=java.util.concurrent.Executors.newSingleThreadExecutor();
    Network(Context c,Runnable cb){
        changed=cb;cm=c.getSystemService(ConnectivityManager.class);
        open=true;online=available();
        try{cm.registerDefaultNetworkCallback(this,main);}catch(RuntimeException ignored){}
    }
    boolean route(){
        try{
            NetworkCapabilities c=cm.getNetworkCapabilities(cm.getActiveNetwork());
            return c!=null&&c.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
        }catch(RuntimeException e){return online;}
    }
    boolean available(){
        try{
            android.net.Network n=cm.getActiveNetwork();
            NetworkCapabilities caps=cm.getNetworkCapabilities(n);
            if(n==null||caps==null||!caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)){
                verified=null;return false;
            }
            if(caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED))return true;
            // Some vehicle ROMs cannot reach the system validation server.
            if(n.equals(verified)&&SystemClock.elapsedRealtime()<validTo)return true;
            if(!probing&&open)probe(n);
            return false;
        }catch(RuntimeException ignored){return true;}
    }
    private void probe(android.net.Network n){
        probing=true;
        checkPool.execute(()->{
            boolean ok=false;
            try{
                java.net.HttpURLConnection c=(java.net.HttpURLConnection)n.openConnection(new java.net.URL("https://i.ytimg.com/"));
                c.setInstanceFollowRedirects(false);c.setRequestMethod("HEAD");
                c.setConnectTimeout(3500);c.setReadTimeout(3500);
                try{int status=c.getResponseCode();ok=status>=200&&status<500;}finally{c.disconnect();}
            }catch(Exception ignored){}
            boolean success=ok;
            main.post(()->{
                probing=false;if(!open)return;
                if(success){verified=n;validTo=SystemClock.elapsedRealtime()+120000;check();}
                else main.postDelayed(inspect,15000);
            });
        });
    }
    void check(){
        if(!open)return;
        boolean now=available();if(online!=now){online=now;changed.run();}
    }
    private final Runnable inspect=this::check;
    void signal(){if(open){main.removeCallbacks(inspect);main.postDelayed(inspect,150);}}
    public void onLost(android.net.Network unused){signal();}
    public void onCapabilitiesChanged(android.net.Network unused,NetworkCapabilities caps){signal();}
    void close(){open=false;main.removeCallbacks(inspect);try{cm.unregisterNetworkCallback(this);}catch(RuntimeException ignored){}}
}
