package vn.lingtube.preview;

import java.nio.ByteBuffer;

/** Fixed 9-band voicing, with independent filter histories per channel. */
final class BassTreble {
    static final int[] HZ={60,120,250,500,1000,2000,4000,8000,12000};
    static final double[] DB={4,3,-1,-1,0,1,1.5,3,2};
    private static final float PRE=(float)Math.pow(10,-4.5/20);
    private final int channels;
    private final float[] coeff=new float[5*HZ.length];
    private final float[] state;
    private final float step;
    private float wet;
    private int bands;
    BassTreble(int sampleRate,int channels,boolean active){
        this.channels=channels;
        wet=active?1:0;
        step=1f/(sampleRate*.025f);
        for(int i=0;i<HZ.length;i++){
            if(DB[i]==0||HZ[i]>=sampleRate*.47)continue;
            double a=Math.pow(10,DB[i]/40),w=2*Math.PI*HZ[i]/sampleRate;
            double alpha=Math.sin(w)/(2*1.40),d=1+alpha/a;
            int k=bands++*5;
            coeff[k]=(float)((1+alpha*a)/d);
            coeff[k+1]=(float)(-2*Math.cos(w)/d);
            coeff[k+2]=(float)((1-alpha*a)/d);
            coeff[k+3]=coeff[k+1];
            coeff[k+4]=(float)((1-alpha/a)/d);
        }
        state=new float[channels*bands*2];
    }
    void process(ByteBuffer input,ByteBuffer output,boolean on){
        if(!on&&wet==0){output.put(input);return;}
        while(input.remaining()>=channels*2){
            wet=on?Math.min(1f,wet+step):Math.max(0f,wet-step);
            int s=0;
            for(int ch=0;ch<channels;ch++){
                short raw=input.getShort();
                float x=raw*PRE;
                for(int k=0;k<bands*5;k+=5){
                    float y=coeff[k]*x+state[s];
                    state[s]=coeff[k+1]*x-coeff[k+3]*y+state[s+1];
                    state[s+1]=coeff[k+2]*x-coeff[k+4]*y;
                    s+=2;x=y;
                }
                // Soft knee above -1 dBFS. Leave quiet content linear.
                float excess=Math.abs(x)-29200;
                if(excess>0)x=Math.copySign(29200+excess/(1+excess/3560f),x);
                output.putShort((short)Math.round(raw+wet*(x-raw)));
            }
            if(wet==0&&!on){
                java.util.Arrays.fill(state,0);output.put(input);return;
            }
        }
    }
}
