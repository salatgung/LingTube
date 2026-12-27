package vn.lingtube.preview;

import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.os.Handler;
import android.os.Looper;
import android.text.TextUtils;
import android.view.*;
import android.widget.*;
import java.util.Locale;
import org.json.JSONObject;

/** Native controls stay above both the SurfaceView and the isolated web player. */
final class VideoOverlay extends FrameLayout {
    interface Commands {void run(String op,long value);}
    private final Commands commands;
    private final Handler main=new Handler(Looper.getMainLooper());
    private final Runnable hide=()->reveal(false);
    private final float density;
    private final FrameLayout layer;
    private final Key exit,play;
    private final Key[] keys=new Key[5];
    private final TextView title,position,duration,quality;
    private final SeekBar seek;
    private boolean full,shown,paused,dragging,closed;
    private long length,at;
    private int laidWidth,laidHeight;
    private static Typeface font;
    private int dp(float x){return Math.round(density*x);}
    private int size(float x,int low,int high){return Math.min(dp(high),Math.max(dp(low),Math.round(x)));}
    private TextView text(String value){
        TextView t=new TextView(getContext());
        t.setTextColor(Color.WHITE);t.setSingleLine(true);t.setText(value);
        t.setTypeface(font);t.setGravity(Gravity.CENTER);t.setIncludeFontPadding(false);
        t.setShadowLayer(dp(3),0,dp(1),0x99000000);layer.addView(t);return t;
    }
    VideoOverlay(Context context,JSONObject request,Commands commands){
        super(context);this.commands=commands;density=getResources().getDisplayMetrics().density;
        if(font==null)try{font=Typeface.create(Typeface.createFromAsset(context.getAssets(),"lingtube/Roboto.ttf"),Typeface.BOLD);}
        catch(RuntimeException badFont){font=Typeface.DEFAULT_BOLD;}
        paused=request.optBoolean("paused");length=request.optLong("duration");at=request.optLong("ms");
        setContentDescription("Phóng to video");
        layer=new FrameLayout(context);addView(layer,new LayoutParams(-1,-1));layer.setVisibility(GONE);
        exit=new Key("exit","Thu nhỏ video");addView(exit);exit.setVisibility(GONE);
        title=text(request.optString("title"));title.setEllipsize(TextUtils.TruncateAt.END);title.setGravity(Gravity.START|Gravity.CENTER_VERTICAL);
        quality=text("HD");quality.setOnClickListener(v->action("quality"));
        position=text("");duration=text("");
        String[] ops={"prev","rewind","toggle","forward","next"};
        String[] names={"Bài trước","Lùi 10 giây","Tạm dừng","Tiến 10 giây","Bài tiếp theo"};
        for(int i=0;i<5;i++){keys[i]=new Key(ops[i],names[i]);layer.addView(keys[i]);}
        play=keys[2];play.setContentDescription(paused?"Phát":"Tạm dừng");
        seek=new SeekBar(context);seek.setMax(10000);seek.setContentDescription("Tua video");
        seek.setProgressTintList(ColorStateList.valueOf(Color.WHITE));
        seek.setThumbTintList(ColorStateList.valueOf(Color.WHITE));
        seek.setProgressBackgroundTintList(ColorStateList.valueOf(0x52ffffff));
        seek.setSecondaryProgressTintList(ColorStateList.valueOf(0x88ffffff));
        layer.addView(seek);
        seek.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener(){
            public void onStartTrackingTouch(SeekBar b){dragging=true;main.removeCallbacks(hide);}
            public void onProgressChanged(SeekBar b,int p,boolean user){
                if(user&&length>0){at=length*p/10000;position.setText(clock(at));if(!dragging)jump(at);}
            }
            public void onStopTrackingTouch(SeekBar b){dragging=false;if(length>0)jump(at);reveal(true);}
        });
        setOnClickListener(v->{if(full)reveal(!shown);else commands.run("expand",0);});
    }
    private static String clock(long ms){
        long seconds=Math.max(0,ms/1000);return String.format(Locale.ROOT,"%d:%02d",seconds/60,seconds%60);
    }
    private void refresh(){
        if(!full||!shown||dragging)return;
        position.setText(clock(at));duration.setText(length>0?clock(length):"--:--");
        seek.setEnabled(length>0);seek.setProgress(length>0?(int)Math.min(10000,10000d*at/length):0);
    }
    private void jump(long ms){
        at=Math.max(0,length>0?Math.min(ms,length):ms);
        commands.run("seek",at);refresh();
    }
    private void action(String op){
        if(closed||!full)return;
        if(op.equals("exit")){commands.run("exit",0);return;}
        reveal(true);
        if(op.equals("rewind"))jump(at-10000);
        else if(op.equals("forward"))jump(at+10000);
        else commands.run(op,0);
    }
    void label(String name){
        quality.setText(name);quality.setEnabled(!name.equals("Auto"));
        quality.setContentDescription("Chất lượng video "+name);quality.setAlpha(quality.isEnabled()?1f:.72f);
    }
    void update(JSONObject data){
        if(closed)return;
        if(!dragging&&data.has("at"))at=Math.max(0,Math.round(1000*data.optDouble("at",0)));
        if(data.optDouble("duration",0)>0)length=Math.round(1000*data.optDouble("duration"));
        if(data.has("buffered"))seek.setSecondaryProgress(data.optInt("buffered")*100);
        if(!data.optString("title").isEmpty()&&!data.optString("title").contentEquals(title.getText()))title.setText(data.optString("title"));
        boolean stopped=data.optBoolean("paused",paused)||data.optBoolean("ended");
        if(paused!=stopped){
            paused=stopped;play.invalidate();play.setContentDescription(paused?"Phát":"Tạm dừng");
            if(full)reveal(true);
        }
        refresh();
    }
    void expanded(boolean value){
        if(full==value)return;
        full=value;dragging=false;main.removeCallbacks(hide);
        setContentDescription(full?"Hiện hoặc ẩn điều khiển":"Phóng to video");
        exit.setVisibility(full?VISIBLE:GONE);
        if(full){requestLayout();reveal(true);}
        else{shown=false;layer.animate().cancel();layer.setVisibility(GONE);exit.animate().cancel();}
    }
    private void reveal(boolean value){
        main.removeCallbacks(hide);
        if(!full||closed)return;
        shown=value;
        layer.animate().cancel();exit.animate().cancel();
        exit.animate().alpha(value?1f:.45f).setDuration(value?140:350).start();
        if(value){layer.setVisibility(VISIBLE);refresh();}
        layer.animate().alpha(value?1:0).setDuration(210).withEndAction(()->{
            if(!shown)layer.setVisibility(INVISIBLE);
        }).start();
        if(value&&!paused&&!dragging)main.postDelayed(hide,3000);
    }
    @Override public boolean dispatchTouchEvent(MotionEvent e){
        int a=e.getActionMasked();
        if(a==MotionEvent.ACTION_DOWN)main.removeCallbacks(hide);
        boolean handled=super.dispatchTouchEvent(e);
        if(a==MotionEvent.ACTION_UP||a==MotionEvent.ACTION_CANCEL){
            main.removeCallbacks(hide);
            if(full&&shown&&!paused&&!dragging)main.postDelayed(hide,3000);
        }
        return handled;
    }
    void close(){closed=true;main.removeCallbacksAndMessages(null);layer.animate().cancel();exit.animate().cancel();}
    private void put(View v,int x,int y,int w,int h){
        LayoutParams p=new LayoutParams(Math.max(1,w),Math.max(1,h),Gravity.LEFT|Gravity.TOP);
        p.leftMargin=x;p.topMargin=y;v.setLayoutParams(p);
    }
    @Override protected void onMeasure(int widthSpec,int heightSpec){
        int w=MeasureSpec.getSize(widthSpec),h=MeasureSpec.getSize(heightSpec);
        if(w>2&&h>2&&(laidWidth!=w||laidHeight!=h)){
            laidWidth=w;laidHeight=h;arrange(w,h);
        }
        super.onMeasure(widthSpec,heightSpec);
    }
    private void arrange(int w,int h){
        int d=Math.min(w,h),edge=size(w*.03f,12,60),pad=h<dp(330)?dp(3):size(d*.032f,12,36);
        int corner=size(d*.0865f,48,82),qWidth=Math.max(dp(60),corner+dp(10));
        put(exit,edge,pad,corner,corner);put(quality,w-edge-qWidth,pad,qWidth,corner);
        put(title,2*edge+corner,pad,w-4*edge-corner-qWidth,corner);
        title.setTextSize(0,size(d*.0355f,17,42));quality.setTextSize(0,size(d*.028f,14,35));
        GradientDrawable badge=new GradientDrawable();badge.setCornerRadius(dp(9));badge.setColor(0x7906080b);
        badge.setStroke(Math.max(1,dp(1.7f)),Color.WHITE);
        int inset=Math.max(0,(corner-size(.059f*d,31,70))/2);
        quality.setBackground(new android.graphics.drawable.InsetDrawable(badge,0,inset,0,inset));
        int key=Math.min(size(.102f*d,48,115),w/5);
        int big=Math.min(size(.142f*d,h<dp(330)?56:64,150),w-4*key);
        int gap=Math.max(0,Math.min((w-4*key-big-dp(16))/4,(int)(d*.0545f)));
        int row=Math.min(corner,h/4),bottom=h-pad-row;
        boolean tall=w*10<=h*11;
        int center=Math.round(tall?Math.min(h*.80f,h*.59f+w*.28125f):(h<dp(330)?.5f:.55f)*h);
        center=Math.max(pad+corner+big/2,Math.min(bottom-big/2,center));
        int x=(w-4*(key+gap)-big)/2;
        for(int i=0;i<5;i++){int n=i==2?big:key;put(keys[i],x,center-n/2,n,n);x+=n+gap;}
        int fontSize=size(.0295f*d,13,32),stamp=(int)(fontSize*3.45f);
        for(TextView t:new TextView[]{position,duration})t.setTextSize(0,fontSize);
        put(position,edge,bottom,stamp,row);put(duration,w-edge-stamp,bottom,stamp,row);
        put(seek,edge+stamp,bottom,w-2*(edge+stamp),row);
        layer.setBackground(new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,
            new int[]{0xb0030406,0x29030406,0x30030406,0x45030406,0xc4030406}));
    }
    private final class Key extends View{
        final String op;final Paint pen=new Paint(Paint.ANTI_ALIAS_FLAG);final Path path=new Path();
        Key(String name,String label){super(VideoOverlay.this.getContext());op=name;
            setContentDescription(label);setFocusable(true);setOnClickListener(v->action(op));}
        @Override public CharSequence getAccessibilityClassName(){return Button.class.getName();}
        @Override protected void onDraw(Canvas c){
            float s=Math.min(getWidth(),getHeight())/100f;
            c.save();c.translate(getWidth()/2f,getHeight()/2f);c.scale(s,s);
            boolean center=op.equals("toggle"),shrink=op.equals("exit");
            pen.setStyle(Paint.Style.FILL);pen.setColor(center?Color.WHITE:shrink?0xb006080b:0x88080a0e);
            c.drawCircle(0,0,49,pen);pen.setStrokeWidth(1.4f);pen.setStyle(Paint.Style.STROKE);
            pen.setColor(isFocused()||isPressed()?Color.WHITE:0x40ffffff);c.drawCircle(0,0,49,pen);
            pen.setColor(center?0xff101114:Color.WHITE);pen.setStyle(Paint.Style.FILL);
            if(shrink){
                pen.setStrokeCap(Paint.Cap.ROUND);pen.setStrokeWidth(4.5f);
                for(int i=0;i<4;i++){c.drawLine(-21,-7,-7,-7,pen);c.drawLine(-7,-7,-7,-21,pen);c.rotate(90);}
            }else if(center&&!paused){
                c.drawRect(-13,-16,-4,16,pen);c.drawRect(4,-16,13,16,pen);
            }else if(op.equals("forward")||op.equals("rewind")){
                c.save();if(op.equals("forward"))c.scale(-1,1);
                pen.setStyle(Paint.Style.STROKE);pen.setStrokeWidth(4);pen.setStrokeCap(Paint.Cap.ROUND);
                c.drawArc(-23,-21,23,25,-90,302,false,pen);
                pen.setStyle(Paint.Style.FILL);path.reset();path.moveTo(-9,-21);path.lineTo(3,-30);path.lineTo(3,-12);path.close();c.drawPath(path,pen);c.restore();
                pen.setTextAlign(Paint.Align.CENTER);pen.setTextSize(22);pen.setTypeface(font);c.drawText("10",0,10,pen);
            }else{
                if(op.equals("prev"))c.scale(-1,1);
                if(!center)c.drawRect(13,-17,18,17,pen);
                path.reset();path.moveTo(center?-10:-17,-17);path.lineTo(center?16:9,0);path.lineTo(center?-10:-17,17);path.close();c.drawPath(path,pen);
            }
            c.restore();
        }
    }
}