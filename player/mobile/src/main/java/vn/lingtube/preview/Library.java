package vn.lingtube.preview;
import android.content.*;
import java.util.*;
import java.util.regex.*;
import java.io.*;
import org.json.*;
import org.schabi.newpipe.extractor.*;
import org.schabi.newpipe.extractor.stream.StreamInfoItem;
import org.schabi.newpipe.extractor.playlist.*;

final class Library {
    final SharedPreferences prefs;
    final ArrayList<Song> queue=new ArrayList<>(),fav=new ArrayList<>();
    final LinkedHashMap<String,ArrayList<Song>> pins=new LinkedHashMap<>();
    static final Pattern VIDEO=Pattern.compile("(?:youtu\\.be/|youtube\\.com/(?:shorts/|live/|embed/|watch\\?[^\\s]*?v=))([\\w-]{11})(?![\\w-])");
    static final Pattern LIST=Pattern.compile("(?:[?&]list=|^)((?:PL|RD|FL|UU|OLAK5uy_)[\\w-]{6,110}|WL|LL)(?![\\w-])");
    static String match(Pattern p,String query){Matcher m=p.matcher(query);return m.find()?m.group(1):"";}
    static String norm(String s,int max){
        String v=java.text.Normalizer.normalize(s==null?"":s,java.text.Normalizer.Form.NFC).trim();
        return v.substring(0,Math.min(max,v.length()));
    }
    static final class Song {
        final String id,title,author; final long duration;
        Song(String key,String name,String by,long length){
            id=key;title=norm(name,300);author=norm(by,150);duration=Math.max(0,length);
        }
        Song(JSONObject j){this(j.optString("id"),j.optString("title"),j.optString("author"),j.optLong("duration"));}
        public String toString(){return title+(author.isEmpty()?"":"\n"+author);}
        @Override public boolean equals(Object o){return o instanceof Song s&&id.equals(s.id);}
        @Override public int hashCode(){return id.hashCode();}
        JSONObject json(){
            try{return new JSONObject().put("id",id).put("title",title).put("author",author).put("duration",duration);}
            catch(JSONException e){throw new IllegalArgumentException(e);}
        }
    }
    Library(Context ctx){
        prefs=ctx.getSharedPreferences("library",0);
        try{
            fill(queue,new JSONArray(prefs.getString("queue","[]")));
            fill(fav,new JSONArray(prefs.getString("fav","[]")));
            JSONObject saved=new JSONObject(prefs.getString("pins","{}"));
            for(Iterator<String> it=saved.keys();it.hasNext();){
                String key=it.next();ArrayList<Song> songs=new ArrayList<>();fill(songs,saved.getJSONArray(key));pins.put(key,songs);
            }
        }catch(JSONException ignored){}
    }
    static void fill(List<Song> target,JSONArray rows){
        HashSet<String> seen=new HashSet<>();
        for(int i=0;i<rows.length()&&target.size()<5000;i++){
            JSONObject j=rows.optJSONObject(i);if(j==null)continue;
            Song song=new Song(j);
            if(AudioEngine.validId(song.id)&&seen.add(song.id))target.add(song);
        }
    }
    static JSONArray pack(List<Song> items){
        JSONArray arr=new JSONArray();for(Song song:items)arr.put(song.json());return arr;
    }
    void save(){
        JSONObject saved=new JSONObject();
        try{for(String key:pins.keySet())saved.put(key,pack(pins.get(key)));}catch(JSONException ignored){}
        prefs.edit().putString("queue",pack(queue).toString()).putString("fav",pack(fav).toString()).putString("pins",saved.toString()).apply();
    }
    static class Results {
        final List<Song> tracks=new ArrayList<>();
        final List<String> ids=new ArrayList<>(),names=new ArrayList<>();
        String title;
        boolean partial;
    }
    static Results lookup(String query,String list,java.util.function.Consumer<Results> first)throws Exception{
        AudioSource.initialize();
        Results result=new Results();
        ListExtractor<?> extractor=list.isEmpty()?ServiceList.YouTube.getSearchExtractor(query):
            ServiceList.YouTube.getPlaylistExtractor("https://www.youtube.com/playlist?list="+list);
        extractor.fetchPage();
        result.title=list.isEmpty()?query:extractor.getName();
        ListExtractor.InfoItemsPage<?> page=extractor.getInitialPage();
        Set<String> seen=new HashSet<>();
        for(int n=0;n<10;n++){
            for(Object obj:page.getItems()){
                if(obj instanceof StreamInfoItem stream){
                    String id=match(VIDEO,stream.getUrl());
                    if(!id.isEmpty()&&seen.add(id))result.tracks.add(new Song(id,stream.getName(),stream.getUploaderName(),stream.getDuration()*1000));
                }else if(obj instanceof PlaylistInfoItem item){
                    String id=match(LIST,item.getUrl());
                    if(!id.isEmpty()&&seen.add(id)){result.ids.add(id);result.names.add(item.getName());}
                }
            }
            if(list.isEmpty()||!page.hasNextPage())break;
            if(n==0)first.accept(result);
            if(Thread.currentThread().isInterrupted()||n==9){result.partial=true;break;}
            try{page=extractor.getPage(page.getNextPage());}catch(Exception e){result.partial=true;break;}
        }
        return result;
    }
}
