-keepclassmembers class com.mira.chernobyl.MainActivity$AndroidBridge {
    @android.webkit.JavascriptInterface <methods>;
}
-keep class com.mira.chernobyl.MainActivity$AndroidBridge { *; }
-keep class com.mira.chernobyl.MainActivity { *; }
-keepattributes *Annotation*
-keepattributes JavascriptInterface
-dontwarn android.webkit.**
