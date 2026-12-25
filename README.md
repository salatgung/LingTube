# LingTube

LingTube lets you watch YouTube videos and listen to music on Android 8.0 or later. Switch to another app or lock your screen to keep listening, then return to the video where you left off.

**[Download the latest release](https://github.com/salatgung/LingTube/releases/latest)** · [Donate via PayPal](https://paypal.me/LinhNguyen889557)

## Getting started

Open **Assets** on the release page and download the APK that matches your Android device.

| APK | Android architecture |
| --- | --- |
| ARM64 | 64-bit ARM (`arm64-v8a`) |
| ARM32 | 32-bit ARM (`armeabi-v7a`) |

If you already use LingTube, choose the same architecture and install the update over your existing version to keep your playlists and settings.

## What’s new in 0.8.1

- LingTube now bundles Roboto so Vietnamese letters and accents display consistently across devices.
- In narrow split-screen windows, cover art has more room below the toolbar. The background behind the title and controls is easier to read.
- To reduce flicker in split screen, LingTube skips transition animations and updates the cover and background together when the new image is ready.
- During playback retries, the player keeps the last known track duration and avoids repeatedly reloading the same video.
- Settings now shows the app version, build number, and ARM architecture.

## Features

- Search for songs, pin playlists, save favorites, and shuffle your queue.
- Control playback from the lock screen, notifications, or supported headsets.
- Switch between video and audio, resume playback from your last position, and reconnect automatically after brief network interruptions.
- Use light or dark mode in portrait, landscape, or split screen. The app interface is in Vietnamese.

LingTube requires an internet connection. Background playback uses Media3 ExoPlayer and Android MediaSession. Some videos that require sign-in or only play in a browser may not support background audio.

## Support LingTube

If you enjoy LingTube, you can [donate via PayPal](https://paypal.me/LinhNguyen889557) to help me maintain the app and test future updates. Thank you for supporting the project!

## Build from source

Open the [android](android) directory in Android Studio. The project uses Android SDK 37.2, Gradle 9.4.1, and JDK 25 to run Gradle. It targets Java 17.

After Gradle syncs the dependencies, choose **Build → Assemble Project**. If you have Gradle 9.4.1 installed, you can also run these commands from the repository root.

```sh
cd android
gradle :mobile:assembleDebug
```

Gradle writes both APKs to `android/mobile/build/outputs/apk/debug/`. A local build uses your machine’s debug key by default. Android requires matching signatures to update an existing installation.

## Documentation and tests

- [User guide, testing, and known limitations (Vietnamese)](android/README.md)
- [Android source code](android/mobile/src/main)
- [Java and UI tests](tests)

## Acknowledgments

LingTube uses [GeckoView](https://mozilla.github.io/geckoview/), [AndroidX Media3](https://github.com/androidx/media), and [NewPipeExtractor](https://github.com/TeamNewPipe/NewPipeExtractor/tree/v0.27.2). The bundled Roboto font is distributed under the [SIL Open Font License 1.1](android/mobile/src/main/assets/lingtube/Roboto-OFL.txt). Each dependency is subject to its own license.

LingTube is an independent project and is not affiliated with YouTube, Google, or Team NewPipe.
