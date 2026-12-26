# Dynamic JS evaluation in NewPipeExtractor and generated protobuf messages.
-keep class org.mozilla.javascript.** { *; }
-keep class org.mozilla.classfile.** { *; }
-dontwarn org.mozilla.javascript.tools.**
# Rhino desktop JSR-223 adapter and JVM optimizer. Android uses the interpreter.
-dontwarn java.beans.BeanDescriptor
-dontwarn javax.script.**
-dontwarn jdk.dynalink.**
-keepclassmembers class * extends com.google.protobuf.GeneratedMessageLite { <fields>; }
-keep class org.schabi.newpipe.extractor.services.youtube.** { *; }
-keepattributes Signature,InnerClasses,EnclosingMethod,*Annotation*
-keep class vn.lingtube.preview.** { *; }

-keep class com.orbit.browser.adblock.** { *; }
