# LingTube

LingTube là ứng dụng nghe nhạc và xem video YouTube cho Android 8 trở lên. Giao diện tiếng Việt có hai chế độ sáng và tối, tự điều chỉnh bố cục khi dùng màn hình ngang hoặc chia đôi cửa sổ.

## Bản thử nghiệm 0.7

- Tìm bài hát, ghim danh sách phát, lưu bài yêu thích và trộn hàng chờ.
- Nghe nhạc khi chuyển ứng dụng hoặc khóa màn hình. Điều khiển bằng thông báo, màn hình khóa và nút tai nghe tùy thiết bị.
- Chuyển giữa video và chế độ chỉ nghe, ghi nhớ vị trí đang phát và thử kết nối lại khi mạng gián đoạn.

Ứng dụng cần kết nối mạng. Dịch vụ phát nền dùng Media3 ExoPlayer và MediaSession của Android. Một số nội dung cần đăng nhập hoặc chỉ phát được trong trình duyệt có thể không hỗ trợ nghe nền.

## Dựng từ mã nguồn

Mở thư mục [android](android) trong Android Studio. Dự án sử dụng Android SDK 37.2, Gradle 9.4.1 và JDK 25 cho Gradle. Mã Java được biên dịch ở mức Java 17. Khi đã đồng bộ các thư viện, chọn **Build → Assemble Project**. Nếu đã cài Gradle phù hợp, có thể chạy từ thư mục gốc bằng lệnh sau.

```sh
cd android
gradle :mobile:assembleDebug
```

Hai tệp APK cho arm64-v8a và armeabi-v7a được tạo trong `mobile/build/outputs/apk/debug/` bên trong thư mục Android. Bản tự dựng dùng khóa debug của máy và có thể không cài đè được lên bản ký bằng khóa khác.

## Tài liệu và kiểm thử

- [Hướng dẫn sử dụng, kiểm thử và giới hạn](android/README.md)
- [Mã nguồn ứng dụng](android/mobile/src/main)
- [Kiểm thử Java và giao diện](tests)

## Thành phần bên thứ ba

LingTube sử dụng [GeckoView](https://mozilla.github.io/geckoview/), [AndroidX Media3](https://github.com/androidx/media) và [NewPipeExtractor](https://github.com/TeamNewPipe/NewPipeExtractor/tree/v0.27.2). Mỗi thành phần được phân phối theo giấy phép riêng của dự án tương ứng. LingTube là dự án độc lập, không trực thuộc YouTube, Google hay Team NewPipe.
