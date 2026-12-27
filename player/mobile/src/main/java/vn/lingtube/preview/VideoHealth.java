package vn.lingtube.preview;

/** Poll already available decoder counters. No frame copies, timers or second player. */
final class VideoHealth {
    enum Failure {NONE,AUDIO,PICTURE,STALLED,ERROR}
    private long lastMotion=-1,lastSound,lastFrame,lastTime;
    private int audioCount,videoCount;
    void reset(){lastMotion=-1;}
    Failure sample(long now,long ms,boolean active,boolean audioSelected,boolean audioStarted,
                   int audio,int frames,boolean firstFrame,boolean visible){
        if(!active){reset();return Failure.NONE;}
        if(lastMotion<0||ms<lastTime||now-lastTimeSample>2600){
            lastMotion=lastSound=lastFrame=now;
        }
        lastTimeSample=now;
        if(ms!=lastTime)lastMotion=now;
        if(audioSelected&&((audio>0&&audio!=audioCount)||(audio<0&&audioStarted)))lastSound=now;
        if(!visible||firstFrame&&(frames<0||frames!=videoCount))lastFrame=now;
        audioCount=audio;videoCount=frames;lastTime=ms;
        if(now-lastMotion>=5200)return Failure.STALLED;
        if(now-lastSound>=3900&&now-lastMotion<2000)return Failure.AUDIO;
        if(now-lastFrame>=6500)return Failure.PICTURE;
        return Failure.NONE;
    }
    private long lastTimeSample;
}
