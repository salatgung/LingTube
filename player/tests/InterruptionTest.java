package vn.lingtube.preview;

import static vn.lingtube.preview.InterruptionGate.*;

public class InterruptionTest {
    private static void check(boolean ok){if(!ok)throw new AssertionError();}
    public static void main(String[] args){
        InterruptionGate g=new InterruptionGate();
        // Reverse only, no interruption. A simple return must never issue Play.
        g.leave(WINDOW,100,true);
        check(!g.returned(WINDOW,5000));check(!g.take(5800));
        // Reverse followed by front camera, split restored without keyboard focus.
        g.leave(WINDOW,6000,true);g.leave(ACTIVITY,6100,true);g.leave(HIDDEN,6200,true);
        g.interrupt(15000);
        check(!g.returned(HIDDEN,20000));check(g.returned(ACTIVITY,20100));
        check(!g.take(20849));check(g.take(20850));check(!g.take(20900));
        // Some systems send focus loss before hiding the activity.
        g.interrupt(22000);g.leave(ACTIVITY,22100,false);
        check(g.returned(ACTIVITY,25200));check(g.take(26100));
        // Pause while away or during the settle period.
        g.leave(WINDOW,30000,true);g.interrupt(31000);g.clear();
        check(!g.returned(WINDOW,32000));check(!g.take(33000));
        g.leave(WINDOW,34000,true);g.interrupt(34100);check(g.returned(WINDOW,35000));
        g.clear();check(!g.take(36000));
        // Foreground focus loss only, unrelated later transition.
        g.interrupt(40000);g.leave(WINDOW,43000,false);
        check(!g.returned(WINDOW,45000));check(!g.take(46000));
        g.leave(ACTIVITY,47000,true);g.interrupt(47500);
        check(!g.returned(ACTIVITY,94000));check(!g.take(95000));
        // Camera reopens before the delayed callback.
        g.leave(WINDOW,100000,true);g.interrupt(101000);
        check(g.returned(WINDOW,102000));g.leave(WINDOW,102200,false);
        check(!g.take(102900));check(g.returned(WINDOW,104000));check(g.take(104900));
        check(cameraController("com.vendor.frontcamera")&&cameraController("com.vendor.avm"));
        check(!cameraController("android")&&!cameraController("com.android.systemui"));
        System.out.println("PASS reverse only, front, multi-window, focus before cover, manual cancellation, late return, repeated cameras");
    }
}
