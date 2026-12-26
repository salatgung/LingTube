package vn.lingtube.preview;

import android.net.Uri;
import android.webkit.*;
import android.content.*;
import androidx.webkit.WebViewAssetLoader;
import org.json.*;
import java.io.*;
import java.util.*;
import java.net.HttpURLConnection;
import java.net.URL;

/** The only message channel in the app belongs to the bundled UI. */
final class LocalUi extends WebView {
    static final String ORIGIN="https://appassets.androidplatform.net", START=ORIGIN+"/assets/lingtube/index.html";
    private final BrowserActivity host;
    private final SharedPreferences state;
    private WebMessagePort channel;
    private final File images;
    private boolean closed;
    LocalUi(BrowserActivity a){
        super(a);host=a;
        images=new File(a.getCacheDir(),"covers");images.mkdirs();
        state=a.getSharedPreferences("ui091",0);
        WebViewAssetLoader assets=new WebViewAssetLoader.Builder().addPathHandler("/assets/",new WebViewAssetLoader.AssetsPathHandler(a)).build();
        getSettings().setJavaScriptEnabled(true);
        getSettings().setAllowFileAccess(false);getSettings().setAllowContentAccess(false);
        setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return true;}
            @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){
                Uri u=r.getUrl();
                if(u.toString().startsWith(ORIGIN+"/assets/lingtube/")){
                    WebResourceResponse res=assets.shouldInterceptRequest(u);
                    if(res!=null)return res;
                }
                if(u.toString().matches("https://i\\.ytimg\\.com/vi/[\\w-]{11}/\\w{1,30}\\.jpg"))return cover(u);
                return deny();
            }
            @Override public void onPageFinished(WebView v,String url){
                if(closed||channel!=null||!START.equals(url)||!START.equals(v.getUrl()))return;
                WebMessagePort[] pair=createWebMessageChannel();
                channel=pair[0];
                channel.setWebMessageCallback(new WebMessagePort.WebMessageCallback(){
                    @Override public void onMessage(WebMessagePort p,WebMessage m){
                        if(p!=channel||closed)return;
                        try{
                            JSONObject q=new JSONObject(m.getData());
                            host.command(q.optInt("id"),q.getString("op"),q.getJSONObject("body"));
                        }catch(Exception e){android.util.Log.w("LingTube","UI command",e);}
                    }
                });
                postWebMessage(new WebMessage("lt-init",new WebMessagePort[]{pair[1]}),Uri.parse(ORIGIN));
            }
            @Override public boolean onRenderProcessGone(WebView v,RenderProcessGoneDetail d){
                if(!closed)host.recover();return true;
            }
        });
    }
    static WebResourceResponse deny(){return new WebResourceResponse("text/plain","UTF-8",403,"Denied",Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));}
    private WebResourceResponse cover(Uri u){
        File file=new File(images,u.getPathSegments().get(1)+"_"+u.getLastPathSegment());
        try{
            if(!file.isFile()){
                HttpURLConnection c=(HttpURLConnection)new URL(u.toString()).openConnection();
                c.setConnectTimeout(3600);c.setReadTimeout(4500);c.setInstanceFollowRedirects(false);
                File tmp=File.createTempFile("img",".part",images);
                try{
                    if(c.getResponseCode()!=200||!String.valueOf(c.getContentType()).startsWith("image/"))return deny();
                    try(InputStream in=c.getInputStream();OutputStream out=new FileOutputStream(tmp)){
                        byte[] b=new byte[8192];int total=0,n;
                        while((n=in.read(b))!=-1){if((total+=n)>1250000)return deny();out.write(b,0,n);}
                    }
                    if(!tmp.renameTo(file)&&!file.isFile())return deny();
                }finally{tmp.delete();c.disconnect();}
                trim();
            }
            file.setLastModified(System.currentTimeMillis());
            return new WebResourceResponse("image/jpeg",null,200,"OK",Collections.singletonMap("Access-Control-Allow-Origin",ORIGIN),new FileInputStream(file));
        }catch(Exception ignored){return deny();}
    }
    private synchronized void trim(){
        File[] all=images.listFiles((dir,name)->name.endsWith(".jpg"));if(all==null)return;
        Arrays.sort(all,Comparator.comparingLong(File::lastModified).reversed());
        long bytes=0;
        for(File f:all)if((bytes+=f.length())>12*1024*1024)f.delete();
    }
    void post(int id,String event,Object data){
        if(channel==null||closed)return;
        try{channel.postMessage(new WebMessage(new JSONObject().put("id",id).put("event",event).put("value",data==null?JSONObject.NULL:data).toString()));}
        catch(JSONException|IllegalStateException ignored){}
    }
    void reply(int id,Object value){if(id>0)post(id,null,value);}
    void event(String name,Object value){post(0,name,value);}
    void save(JSONObject patch)throws JSONException{
        SharedPreferences.Editor e=state.edit();
        for(Iterator<String> it=patch.keys();it.hasNext();){
            String k=it.next();e.putString(k,new JSONArray().put(patch.get(k)).toString());
        }
        e.apply();
    }
    static String clock(long seconds){return String.format(Locale.ROOT,"%d:%02d",seconds/60,seconds%60);}
    static JSONArray rows(List<Library.Song> list)throws JSONException{
        JSONArray result=new JSONArray();
        for(Library.Song s:list)result.put(s.json().put("duration",s.duration>0?clock(s.duration/1000):""));
        return result;
    }
    private static String time(int minutes){return String.format(Locale.ROOT,"%02d:%02d",minutes/60,minutes%60);}
    JSONObject restore()throws JSONException{
        if(!state.contains("migrated")){
            Library old=new Library(host);
            SharedPreferences p=old.prefs;
            JSONObject pins=new JSONObject(),fav=new JSONObject();
            for(String title:old.pins.keySet()){
                String id="local_"+pins.length();
                pins.put(id,new JSONObject().put("id",id).put("title",title).put("local",true).put("rows",rows(old.pins.get(title))));
            }
            for(Library.Song s:old.fav)fav.put(s.id,s.json());
            JSONObject theme=new JSONObject().put("dark",p.getBoolean("dark",false)).put("auto",p.getBoolean("auto",false))
                .put("dusk",time(p.getInt("dusk",1020))).put("dawn",time(p.getInt("dawn",360)));
            JSONObject data=new JSONObject().put("queue",rows(old.queue)).put("pins",pins).put("fav",fav).put("theme",theme)
                .put("engine",p.getString("mode","auto")).put("quality",p.getString("quality","best")).put("migrated",true);
            if(p.getBoolean("shuffle",false)){
                ArrayList<Library.Song> prior=new ArrayList<>();
                Library.fill(prior,new JSONArray(p.getString("original","[]")));
                if(!prior.isEmpty())data.put("original",rows(prior)).put("shuffle",true);
            }
            save(data);
        }
        JSONObject result=new JSONObject();
        for(Map.Entry<String,?> e:state.getAll().entrySet()){
            try{result.put(e.getKey(),new JSONArray(String.valueOf(e.getValue())).get(0));}catch(JSONException ignored){}
        }
        return result.put("online",host.network.route());
    }
    void dispose(){
        closed=true;
        if(channel!=null){try{channel.close();}catch(RuntimeException ignored){}channel=null;}
        destroy();
    }
}
