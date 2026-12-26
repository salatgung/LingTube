package vn.lingtube.preview;

import org.schabi.newpipe.extractor.*;
import org.schabi.newpipe.extractor.downloader.*;
import org.schabi.newpipe.extractor.stream.*;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.zip.GZIPInputStream;

/** Anonymous extraction only. Never imports the WebView cookie store. */
final class AudioSource extends Downloader {
    private static boolean initialized;
    static synchronized void initialize(){
        if(!initialized){NewPipe.init(new AudioSource());initialized=true;}
    }
    static final class Result {
        final List<AudioChoice> choices=new ArrayList<>();
        String title="",author="";
    }
    private static final class Slot {
        final String id;
        final long created=android.os.SystemClock.elapsedRealtime();
        final java.lang.ref.WeakReference<StreamExtractor> source;
        Slot(String id,StreamExtractor e){this.id=id;source=new java.lang.ref.WeakReference<>(e);}
    }
    private static Slot last,prior;
    private static synchronized void remember(String id,StreamExtractor e){
        prior=last;last=new Slot(id,e);
    }
    static StreamExtractor forVideo(String id)throws Exception{
        initialize();
        synchronized(AudioSource.class){
            for(Slot slot:new Slot[]{last,prior}){
                if(slot==null||!slot.id.equals(id)||android.os.SystemClock.elapsedRealtime()-slot.created>240000)continue;
                StreamExtractor match=slot.source.get();
                if(match!=null){slot.source.clear();return match;}
            }
        }
        StreamExtractor e=ServiceList.YouTube.getStreamExtractor("https://www.youtube.com/watch?v="+id);
        e.fetchPage();return e;
    }
    static Result resolve(String id,String quality)throws Exception{
        initialize();
        StreamExtractor e=ServiceList.YouTube.getStreamExtractor("https://www.youtube.com/watch?v="+id);
        e.fetchPage();
        Result result=new Result();
        if(e.getStreamType()!=StreamType.VIDEO_STREAM && e.getStreamType()!=StreamType.AUDIO_STREAM)return result;
        result.choices.addAll(choose(e.getAudioStreams(),quality));
        try{result.title=e.getName();result.author=e.getUploaderName();}catch(Exception ignored){}
        remember(id,e);return result;
    }
    static List<AudioChoice> choose(List<AudioStream> streams,String quality)throws IOException{
        List<AudioChoice> choices=new ArrayList<>();
        for(AudioStream a:streams){
            if(!a.isUrl()||a.getDeliveryMethod()!=DeliveryMethod.PROGRESSIVE_HTTP)continue;
            URL u;
            try{u=new URL(a.getContent());}catch(MalformedURLException invalid){continue;}
            if(!"https".equals(u.getProtocol())||!u.getHost().endsWith(".googlevideo.com")||u.getUserInfo()!=null)continue;
            String codec=String.valueOf(a.getCodec()).toLowerCase(Locale.ROOT);
            String label;
            if(codec.contains("opus")||a.getFormat()==MediaFormat.WEBMA_OPUS||a.getFormat()==MediaFormat.OPUS)label="Opus";
            else if(codec.contains("mp4a")||a.getFormat()==MediaFormat.M4A)label="AAC";
            else if(a.getFormat()==MediaFormat.WEBMA)label="WebM";
            else continue;
            int rate=a.getBitrate()>0?Math.round(a.getBitrate()/1000f):a.getAverageBitrate();
            int track=a.getAudioTrackType()==AudioTrackType.ORIGINAL?0:a.getAudioTrackType()==null?1:2;
            choices.add(new AudioChoice(u.toString(),label,rate,track));
        }
        choices.sort(AudioChoice.order(quality));
        return choices;
    }
    @Override public Response execute(Request req)throws IOException{
        if(Thread.currentThread().isInterrupted())throw new InterruptedIOException();
        URL url=new URL(req.url());
        if(!"https".equals(url.getProtocol()))throw new IOException("HTTPS required");
        HttpURLConnection conn=(HttpURLConnection)url.openConnection();
        try{
            conn.setConnectTimeout(4500);conn.setReadTimeout(5500);conn.setUseCaches(false);
            conn.setRequestMethod(req.httpMethod());
            conn.setRequestProperty("User-Agent","Mozilla/5.0 (Android 10; Mobile; rv:142.0) Gecko/142.0 Firefox/142.0");
            for(Map.Entry<String,List<String>> h:req.headers().entrySet()){
                boolean first=true;
                for(String v:h.getValue()){
                    if(first)conn.setRequestProperty(h.getKey(),v);
                    else conn.addRequestProperty(h.getKey(),v);
                    first=false;
                }
            }
            conn.setRequestProperty("Accept-Encoding","gzip");
            byte[] body=req.dataToSend();
            if(body!=null){
                conn.setDoOutput(true);
                try(OutputStream out=conn.getOutputStream()){out.write(body);}
            }
            int code=conn.getResponseCode();
            Map<String,List<String>> headers=new TreeMap<>(String.CASE_INSENSITIVE_ORDER);
            for(Map.Entry<String,List<String>> h:conn.getHeaderFields().entrySet())
                if(h.getKey()!=null)headers.put(h.getKey(),h.getValue());
            InputStream in=code>=400?conn.getErrorStream():conn.getInputStream();
            String data="";
            if(in!=null&&!"HEAD".equals(req.httpMethod())){
                if("gzip".equalsIgnoreCase(conn.getContentEncoding()))in=new GZIPInputStream(in);
                try(InputStream input=in;ByteArrayOutputStream out=new ByteArrayOutputStream()){
                    byte[] buf=new byte[16384];int n;
                    while((n=input.read(buf))!=-1){
                        if(Thread.currentThread().isInterrupted()||out.size()+n>12*1024*1024)throw new InterruptedIOException();
                        out.write(buf,0,n);
                    }
                    data=new String(out.toByteArray(),StandardCharsets.UTF_8);
                }
            }else if(in!=null)in.close();
            return new Response(code,conn.getResponseMessage(),headers,data,conn.getURL().toString());
        }finally{conn.disconnect();}
    }
}
