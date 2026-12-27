package vn.lingtube.preview;
import java.nio.*;
import java.util.*;

public class PlaybackTest {
    static void check(boolean ok,String error){if(!ok)throw new AssertionError(error);}
    static ByteBuffer buf(int n){return ByteBuffer.allocate(n).order(ByteOrder.nativeOrder());}
    static double gain(int hz,int rate,int volume){
        BassTreble eq=new BassTreble(rate,2,true);
        ByteBuffer in=buf(rate*4),out=buf(rate*4);
        for(int i=0;i<rate;i++)in.putShort((short)Math.round(Math.sin(i*2*Math.PI*hz/rate)*volume)).putShort((short)0);
        in.flip();eq.process(in,out,true);out.flip();in.rewind();
        double e=0,y=0;int max=0;
        for(int i=0;i<rate;i++){
            int orig=in.getShort(),sample=out.getShort();in.getShort();
            check(out.getShort()==0,"channel leak");
            max=Math.max(max,Math.abs(sample));
            if(i>rate/2){e+=orig*(double)orig;y+=sample*(double)sample;}
        }
        check(max<=32760&&max>0,"limiter");
        return 10*Math.log10(y/e);
    }
    static void audio(){
        for(int rate:new int[]{44100,48000}){
            double[] levels=new double[9];
            for(int i=0;i<9;i++)levels[i]=gain(BassTreble.HZ[i],rate,4096);
            System.out.printf(Locale.ROOT,"EQ %d dB relative to 1k",rate);
            for(double level:levels)System.out.printf(Locale.ROOT," %.2f",level-levels[4]);
            System.out.println();
            check(levels[0]-levels[4]>3.5&&levels[7]-levels[4]>2.5,"EQ response");
            gain(60,rate,32767);gain(8000,rate,32767);
            BassTreble eq=new BassTreble(rate,2,true);
            ByteBuffer a=buf(16000),b=buf(16000);
            new Random(25).nextBytes(a.array());
            eq.process(a,b,false);
            check(Arrays.equals(a.array(),6000,16000,b.array(),6000,16000),"fade to bypass");
            a.rewind();b.clear();eq.process(a,b,false);
            check(Arrays.equals(a.array(),b.array()),"transparent bypass");
        }
    }
    static VideoTracks.Track tr(int n,int fps,boolean avc){return new VideoTracks.Track("track",null,n,fps,avc);}
    static void video(){
        VideoTracks v=new VideoTracks();
        check(v.candidates(false).isEmpty(),"empty");
        v.tracks.addAll(Arrays.asList(tr(2160,30,true),tr(720,30,true),tr(1080,60,true),tr(1080,30,false),tr(1080,30,true)));
        check(v.candidates(false).isEmpty(),"no forced HD when SD missing");
        var top=v.candidates(true).get(0);
        check(top.lines==1080&&top.fps==30&&top.avc,"1080p30 AVC");
        v.tracks.removeIf(t->t.lines>720);
        v.tracks.add(tr(480,30,true));
        check(v.candidates(true).get(0).lines==720&&v.candidates(false).get(0).lines==480,"720/480");
        v.tracks.add(tr(360,30,true));
        check(v.candidates(false).get(0).lines==360,"360");
        System.out.println("PASS SD/HD limits, fallback tiers, stereo separation, limiter, switch off and PCM bypass");
    }
    public static void main(String[] args){audio();video();}
}
