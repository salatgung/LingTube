package com.orbit.browser.adblock;
// JNI ABI of Orbit v3. See assets/lingtube/NOTICE.txt for source and license.
public final class NativeAdblock {
    static {System.loadLibrary("adblock_jni");}
    public static native long nativeNewFromFiles(String[] paths,String extra,boolean optimize);
    public static native long nativeFromCacheFile(String path,boolean verify);
    public static native boolean nativeSerializeToFile(long handle,String path);
    public static native void nativeFree(long handle);
    public static native int nativeMatch(long handle,String url,String origin,String type,String method);
    public static native String[] nativeCosmetic(long handle,String url);
}
