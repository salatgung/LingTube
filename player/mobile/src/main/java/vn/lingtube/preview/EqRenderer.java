package vn.lingtube.preview;

import android.content.Context;
import androidx.media3.common.C;
import androidx.media3.common.audio.*;
import androidx.media3.exoplayer.DefaultRenderersFactory;
import androidx.media3.exoplayer.audio.*;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;

/** Shared preference, independent audio pipelines. No system-wide effects. */
final class EqRenderer extends DefaultRenderersFactory {
    private static volatile boolean enabled=true;
    static boolean read(Context c){return c.getSharedPreferences("tone",0).getBoolean("enabled",true);}
    static void set(Context c,boolean on){
        enabled=on;
        c.getSharedPreferences("tone",0).edit().putBoolean("enabled",on).apply();
    }
    EqRenderer(Context c){super(c);enabled=read(c);setEnableDecoderFallback(true);}
    @Override protected AudioSink buildAudioSink(Context context,boolean useFloat,boolean speed){
        return new DefaultAudioSink.Builder(context)
            .setAudioProcessors(new AudioProcessor[]{new Pcm()}).build();
    }
    private static final class Pcm extends BaseAudioProcessor {
        private BassTreble tone;
        @Override protected AudioFormat onConfigure(AudioFormat f){
            return f.encoding==C.ENCODING_PCM_16BIT&&f.channelCount>0&&f.channelCount<=8?f:AudioFormat.NOT_SET;
        }
        @Override public void queueInput(ByteBuffer in){
            int count=in.remaining();
            if(count==0)return;
            if(tone==null)tone=new BassTreble(inputAudioFormat.sampleRate,inputAudioFormat.channelCount,enabled);
            ByteBuffer out=replaceOutputBuffer(count).order(ByteOrder.nativeOrder());
            tone.process(in.order(ByteOrder.nativeOrder()),out,enabled);out.flip();
        }
        @Override protected void onFlush(AudioProcessor.StreamMetadata m){tone=null;}
        @Override protected void onReset(){tone=null;}
    }
}
