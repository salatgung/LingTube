# LingTube

Listen to YouTube music in the background or switch to video without losing your place. LingTube runs on Android 8.0 and later, with a Vietnamese interface designed for phones and split-screen head units.

**[Download LingTube 0.9.5](https://github.com/salatgung/LingTube/releases/tag/v0.9.5)** · [Donate via PayPal](https://paypal.me/LinhNguyen889557)

## Install

Choose one APK for the Android architecture supported by your device.

| Android architecture | Download |
| --- | --- |
| 32-bit ARM (`armeabi-v7a`) | [ARM32 · 8.74 MiB](https://github.com/salatgung/LingTube/releases/download/v0.9.5/LingTube-0.9.5-ARM32.apk) |
| 64-bit ARM (`arm64-v8a`) | [ARM64 · 8.90 MiB](https://github.com/salatgung/LingTube/releases/download/v0.9.5/LingTube-0.9.5-ARM64.apk) |

**Updating from 0.9.4?** Install the APK for the same architecture over your existing app to keep your data. The app now appears as **LingTube** and keeps the same Android package and signing key.

**Coming from [0.8.1](https://github.com/salatgung/LingTube/releases/tag/v0.8.1)?** The two versions install separately. Playlists, settings and sign-in state do not transfer automatically.

## What’s new in 0.9.5

- Tap the video to expand it. Tap again to show or hide the controls. Use the top-left button or Android Back to return to the small player.
- Skip tracks, jump 10 seconds either way, pause, scrub or change quality in fullscreen. During playback, controls fade after three seconds. The shrink button stays visible.
- HD is the default unless you previously selected SD. HD prefers up to 1080p at 30 fps when available. SD saves data at up to 480p.
- When audio decoding stalls or the picture freezes, LingTube can retry with another audio stream or lower resolution near the current position. After up to two attempts it can switch to the embedded web player with automatic quality. Recovery depends on the available streams and device decoder.

## Features

- Use the bass and treble EQ, optional track transitions, or supported steering-wheel buttons.
- Resume music after a brief camera interruption on supported head units. A manual pause cancels recovery. Tap the version line in **Cài đặt** (Settings) to review recent playback events.
- Search for songs, pin playlists, save favorites, and shuffle your queue.
- Control playback from the lock screen, notifications, or supported headsets.
- Switch between video and audio, resume playback from your last position, and reconnect automatically after brief network interruptions.
- Use light or dark mode in portrait, landscape, or split screen. The app interface is in Vietnamese.

LingTube requires an internet connection. Background playback uses Media3 ExoPlayer and Android MediaSession. Some videos that require sign-in or only play in a browser may not support background audio.

## Support LingTube

If you enjoy LingTube, you can [donate via PayPal](https://paypal.me/LinhNguyen889557) to help me maintain the app and test future updates. Thank you for supporting the project!

## Build LingTube from source

Open [player](player) in Android Studio. Use Android SDK 37.2, Gradle 9.4.1 and JDK 25 to run Gradle. The project targets Java 17. The compiled web assets are included. After editing the web sources, run `node web/build.cjs` from `player` with TypeScript 5.8.3 available.

```sh
cd player
gradle :mobile:assembleDebug
```

Gradle writes both APKs to `player/mobile/build/outputs/apk/debug/`. Local builds use a local signing key. Android requires matching signatures for in-place updates.

- [Usage, tests and limitations in Vietnamese](player/README.md)
- [Player source](player/mobile/src/main) · [Web interface](player/web) · [Java tests](player/tests) · [Interface tests](player/web/test.cjs)
- [Original 0.8.1 project](android) · [Original tests](tests)

## Acknowledgments

LingTube uses [AndroidX Media3](https://github.com/androidx/media), [NewPipeExtractor](https://github.com/TeamNewPipe/NewPipeExtractor/tree/v0.27.2), [Orbit’s native filtering library](https://github.com/egeeuzun/orbit/tree/v3/rust/adblock-jni), filter lists and Roboto. See the [bundled notices and license references](player/mobile/src/main/assets/lingtube/NOTICE.txt).

LingTube is an independent project and is not affiliated with YouTube, Google, or Team NewPipe.
