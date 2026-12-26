# LingTube Lite

Listen to YouTube music in the background or switch to video without losing your place. LingTube Lite runs on Android 8.0 and later, with a Vietnamese interface designed for phones and split-screen head units.

**[Download LingTube 0.9.4 Lite](https://github.com/salatgung/LingTube/releases/tag/v0.9.4)** · [Donate via PayPal](https://paypal.me/LinhNguyen889557)

## Install

Choose one APK for the Android architecture supported by your device.

| Android architecture | Download |
| --- | --- |
| 32-bit ARM (`armeabi-v7a`) | [ARM32 · 8.73 MiB](https://github.com/salatgung/LingTube/releases/download/v0.9.4/LingTube-0.9.4-Lite-ARM32.apk) |
| 64-bit ARM (`arm64-v8a`) | [ARM64 · 8.89 MiB](https://github.com/salatgung/LingTube/releases/download/v0.9.4/LingTube-0.9.4-Lite-ARM64.apk) |

**Already using Lite?** Choose the same architecture and install the update over your existing Lite build. Keep the app installed to retain its data.

**Coming from [0.8.1](https://github.com/salatgung/LingTube/releases/tag/v0.8.1)?** Lite uses a separate Android package (`vn.lingtube.lite`). Both apps can stay installed. Playlists, settings and sign-in state from the original app do not automatically transfer to Lite.

## What’s new in 0.9.4 Lite

- After a short interruption such as a front-camera overlay, the music player can try to resume once when LingTube returns. A manual pause cancels recovery. Results depend on how the head unit reports the interruption.
- Tap the version line in **Cài đặt** (Settings) to review recent audio events on the device.
- Compared with 0.8.1, Lite uses Android System WebView instead of bundling GeckoView. It adds a bass and treble EQ, optional track transitions, fixed light and dark controls, and an SD/HD switch above the video.
- Supported steering-wheel media buttons share one Android media session across music and video. Hardware mappings vary by head unit.

## Features

- Search for songs, pin playlists, save favorites, and shuffle your queue.
- Control playback from the lock screen, notifications, or supported headsets.
- Switch between video and audio, resume playback from your last position, and reconnect automatically after brief network interruptions.
- Use light or dark mode in portrait, landscape, or split screen. The app interface is in Vietnamese.

LingTube requires an internet connection. Background playback uses Media3 ExoPlayer and Android MediaSession. Some videos that require sign-in or only play in a browser may not support background audio.

## Support LingTube

If you enjoy LingTube, you can [donate via PayPal](https://paypal.me/LinhNguyen889557) to help me maintain the app and test future updates. Thank you for supporting the project!

## Build Lite from source

Open [lite](lite) in Android Studio. Use Android SDK 37.2, Gradle 9.4.1 and JDK 25 to run Gradle. The project targets Java 17. The compiled web assets are included. After editing the web sources, run `node web/build.cjs` from `lite` with TypeScript 5.8.3 available.

```sh
cd lite
gradle :mobile:assembleDebug
```

Gradle writes both APKs to `lite/mobile/build/outputs/apk/debug/`. Local builds use a local signing key. Android requires matching signatures for in-place updates.

- [Usage, tests and limitations in Vietnamese](lite/README.md)
- [Lite source](lite/mobile/src/main) · [Web interface](lite/web) · [Java tests](lite/tests) · [Interface tests](lite/web/test.cjs)
- [Original 0.8.1 project](android) · [Original tests](tests)

## Acknowledgments

LingTube Lite uses [AndroidX Media3](https://github.com/androidx/media), [NewPipeExtractor](https://github.com/TeamNewPipe/NewPipeExtractor/tree/v0.27.2), [Orbit’s native filtering library](https://github.com/egeeuzun/orbit/tree/v3/rust/adblock-jni), filter lists and Roboto. See the [bundled notices and license references](lite/mobile/src/main/assets/lingtube/NOTICE.txt). The notice header in build 17 still says 0.9.3. The Android package version is 0.9.4.

LingTube is an independent project and is not affiliated with YouTube, Google, or Team NewPipe.
