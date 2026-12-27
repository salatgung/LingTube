package vn.lingtube.preview;
import android.content.Context;
import android.webkit.WebResourceRequest;
import android.util.Log;
import java.io.*;
import java.net.*;
import java.util.*;
import java.util.concurrent.*;
import com.orbit.browser.adblock.NativeAdblock;

/** Only constructed when the user opens a web page. No third-party JS injection. */
final class Filters {
    static final ExecutorService worker=Executors.newSingleThreadExecutor();
    static final String[] lists={"filters","privacy","quick-fixes","easylist"};
    private long handle;
    private boolean closed;
    private final File dir;
    private final Context app;
    private File file(String key){return new File(dir,key+".txt");}
    Filters(Context c){app=c.getApplicationContext();dir=new File(app.getFilesDir(),"rules-09");dir.mkdirs();}
    private static void copy(InputStream input,File dst)throws IOException{
        File tmp=new File(dst+".part");
        try(InputStream in=input;FileOutputStream out=new FileOutputStream(tmp)){
            byte[] block=new byte[16384];int size=0,n;
            while((n=in.read(block))!=-1){
                if((size+=n)>6000000)throw new IOException("list too large");
                out.write(block,0,n);
            }
            if(size<2000)throw new IOException("short list");
        }
        try(BufferedReader b=new BufferedReader(new FileReader(tmp))){
            String first=b.readLine();
            if(first==null||!(first.startsWith("!")||first.startsWith("[Adblock")))throw new IOException("invalid list");
        }
        if(!tmp.renameTo(dst))throw new IOException("cannot store list");
    }
    synchronized void close(){
        closed=true;if(handle!=0){NativeAdblock.nativeFree(handle);handle=0;}
    }
    synchronized boolean ready(){return handle!=0;}
    private static boolean selfTest(long h){
        return h!=0&&(NativeAdblock.nativeMatch(h,"https://ads.lingtube.invalid/p","https://m.youtube.com/","image","GET")&1)==1
            &&(NativeAdblock.nativeMatch(h,"https://www.youtube.com/","https://m.youtube.com/","document","GET")&1)==0;
    }
    void start(Runnable done){
        worker.execute(()->{
            long h=0;
            try{
                String[] paths=new String[lists.length];long modified=0;
                for(int i=0;i<lists.length;i++){
                    String key=lists[i];File f=file(key);
                    if(!f.exists())copy(app.getAssets().open("lingtube/"+key+".txt"),f);
                    modified=Math.max(modified,f.lastModified());paths[i]=f.getPath();
                }
                File cache=new File(dir,"orbit-v3.bin");
                if(cache.exists()&&cache.lastModified()>modified)h=NativeAdblock.nativeFromCacheFile(cache.getPath(),true);
                if(!selfTest(h)){
                    if(h!=0)NativeAdblock.nativeFree(h);
                    h=0;h=NativeAdblock.nativeNewFromFiles(paths,"||ads.lingtube.invalid^",true);
                    if(!selfTest(h))throw new IOException("filter self-test");
                    File next=new File(dir,"next.bin");
                    if(NativeAdblock.nativeSerializeToFile(h,next.getPath()))next.renameTo(cache);
                }
                synchronized(this){if(!closed){handle=h;h=0;}}
            }catch(Exception|LinkageError e){Log.w("LingTube","Filter initialization failed",e);}
            finally{if(h!=0)NativeAdblock.nativeFree(h);done.run();}
            update();
        });
    }
    private void update(){
        for(String k:lists){
            synchronized(this){if(closed)return;}
            File f=file(k);
            if(System.currentTimeMillis()-f.lastModified()<(k.equals("quick-fixes")?8:120)*3600000L)continue;
            try{
                String path=k.equals("easylist")?"uAssetsCDN/main/thirdparties/easylist.txt":"uAssets/master/filters/"+k+".txt";
                HttpURLConnection c=(HttpURLConnection)new URL("https://raw.githubusercontent.com/uBlockOrigin/"+path).openConnection();
                c.setInstanceFollowRedirects(false);c.setConnectTimeout(5000);c.setReadTimeout(7000);
                try{if(c.getResponseCode()==200)copy(c.getInputStream(),f);}finally{c.disconnect();}
            }catch(IOException ignored){}
        }
    }
    synchronized boolean block(WebResourceRequest req,String origin){
        if(req.isForMainFrame()||handle==0||origin==null)return false;
        String url=req.getUrl().toString();
        if(!url.startsWith("https://"))return false;
        String mime=String.valueOf(req.getRequestHeaders().get("Accept"));
        String path=String.valueOf(req.getUrl().getPath());
        String type=mime.startsWith("image/")?"image":mime.startsWith("text/css")?"stylesheet":
            path.endsWith(".js")?"script":mime.startsWith("text/html")?"subdocument":
            path.contains("videoplayback")?"media":"xmlhttprequest";
        int flags=NativeAdblock.nativeMatch(handle,url,origin,type,req.getMethod());
        return (flags&1)!=0&&((flags&2)==0||(flags&4)!=0);
    }
    synchronized String css(String url){
        if(handle==0)return "";
        String[] rules=NativeAdblock.nativeCosmetic(handle,url);
        return rules!=null&&rules.length>0&&rules[0]!=null?rules[0]:"";
    }
}
