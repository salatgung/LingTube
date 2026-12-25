# LingTube 0.8.1

## Nghe nền

Dịch vụ phát nhạc dùng Media3 ExoPlayer và MediaSession của Android. Tính năng mặc định bật. Nền sáng và tối được tăng nhẹ độ che phủ để dễ đọc chữ.

- Thử bấm Home, mở VietMap, khóa màn hình và vuốt LingTube khỏi danh sách gần đây khi đang nghe. Đợi qua một lần chuyển bài, thử cả chế độ trộn. Chạm thông báo để mở lại và kiểm tra vị trí. Buộc dừng ứng dụng sẽ dừng nhạc.
- Kiểm tra phát, tạm dừng, lùi, tiến, tua và dừng trên thông báo, màn hình khóa hoặc thiết bị Bluetooth. Các nút hiển thị tùy thiết bị. Thử ngắt tai nghe, nhận cuộc gọi và nghe hướng dẫn đường. Phản ứng với âm thanh khác tùy tín hiệu tập trung âm thanh do Android giao cho ứng dụng.
- Rời ứng dụng khi đang xem video sẽ thử chuyển sang luồng âm thanh ở cùng vị trí. Khi quay lại, bấm Video nếu muốn xem tiếp. Những bài chỉ phát được trong phiên web có thể không nghe nền được.
- Thử ngắt mạng ngắn rồi kết nối lại. Trình phát thử tải lại tối đa ba lần khi gặp lỗi mạng. Khi phiên kết thúc, ứng dụng lưu bài và vị trí để người dùng chủ động phát tiếp.
- Chạy thêm `node tests/background07.cjs` để mô phỏng kết nối lại giao diện và chuyển video sang nhạc. Dùng Java 17 biên dịch PlaybackQueue.java và tests/PlaybackQueueTest.java cùng nhau rồi chạy vn.lingtube.preview.PlaybackQueueTest.

## Ảnh bìa

Ứng dụng chọn kích thước ảnh bìa theo chiều rộng hiển thị và mật độ điểm ảnh. Khi mạng chậm, ảnh cũ vẫn hiện trong lúc chờ giải mã ảnh mới. Nếu không tải được ảnh, ứng dụng dùng nền dự phòng. Ảnh trong danh sách có chiều rộng 320 hoặc 480 px.

## Cài đặt và nâng cấp

Chọn một APK cho mỗi máy. Dùng LingTube-0.8.1-ARM64.apk nếu Android hỗ trợ arm64-v8a. Dùng LingTube-0.8.1-ARM32.apk với Android chỉ hỗ trợ armeabi-v7a. Bản 0.8.1 dùng cùng tên gói và khóa ký với 0.8. Cuối trang Cài đặt hiển thị phiên bản, kiến trúc đang chạy và số bản dựng. Cài cập nhật trực tiếp để giữ dữ liệu đã lưu. Không cần gỡ bản cũ.

## Hiệu ứng và bố cục

Khi chia màn hình, ứng dụng bỏ hoạt ảnh chuyển bài, chọn ảnh bìa tối đa ở mức sddefault (640 px) và hiển thị ảnh cùng nền đã xử lý trong một khung hình. Ở chế độ toàn màn hình, hiệu ứng hai mảng màu kéo dài 300 ms với cửa sổ rộng từ 760 px. Cửa sổ hẹp hơn dùng chuyển mờ trong 180 ms. Khi thiết bị yêu cầu giảm chuyển động, ảnh đổi ngay. Mỗi lần đổi ảnh, ứng dụng tạo hai lớp nền 320 × 180 và 160 × 90. Độ mờ tăng dần từ dòng cuối của tên bài xuống các nút điều khiển.

Trong cửa sổ rộng, danh sách chờ nằm bên phải. Với danh sách dài, ứng dụng chỉ dựng các hàng gần vùng nhìn thấy. Trong cửa sổ hẹp, chạm dòng Tiếp theo để phát bài kế.

Font Roboto đi kèm hỗ trợ tiếng Việt. Xem [giấy phép SIL OFL 1.1](mobile/src/main/assets/lingtube/Roboto-OFL.txt). Chạy `node tests/headunit081.cjs` để kiểm tra phông chữ, bố cục, trạng thái mất luồng và thông tin phiên bản với trình phát mô phỏng.

## Hiệu năng và khôi phục

Ứng dụng giữ thời lượng đã biết của bài hiện tại khi kết nối lại. Nếu chưa biết thời lượng, giao diện hiện dấu gạch. Khi trình phát tự động chuyển sang GeckoView, ứng dụng tận dụng trang của cùng bài nếu có. Trong 30 giây, ứng dụng tránh tự chuyển lặp lại cho bài vừa lỗi.

Trong một phiên nghe, LingTube dùng lại ExoPlayer và có thể tra cứu trước thông tin luồng của một bài kế tiếp. Nếu Android thu hồi tiến trình hiển thị, ứng dụng thử mở lại giao diện khi cửa sổ hiện ra và kết nối với dịch vụ phát nhạc còn chạy. Sau hai lần khôi phục tự động trong một phút, chạm vào thông báo để mở lại giao diện. Nhật ký chẩn đoán trên thiết bị giữ tối đa 32 sự kiện, chỉ gồm thời điểm và mã sự kiện.

## Thử phát nhạc

1. Mở Cài đặt và chọn trình phát. Có thể chọn riêng GeckoView để đối chiếu.
2. Trong Cài đặt, chọn Tự động và Cao nhất khả dụng. Mở một bài công khai. Khi hoạt động, ExoPlayer hiện định dạng và mức kbps ước tính nếu có. Mức này lấy từ thông tin luồng. Chưa đo tốc độ dữ liệu tải trên mạng. Trình phát ưu tiên bản âm thanh gốc rồi mới xét yêu cầu chất lượng. Khi cùng bitrate thì ưu tiên Opus.
3. Chọn Ưu tiên AAC, Ưu tiên Opus hoặc Tiết kiệm dữ liệu để so sánh. Thiết lập áp dụng cho nhạc. Tua tới giữa bài, thử Video, phóng to, thu nhỏ rồi chuyển về Chỉ nghe. Khi chuyển trình phát có thể phải chờ tải dữ liệu. Xác nhận không nghe trùng tiếng và nhạc tiếp tục gần vị trí trước đó.
4. NewPipeExtractor hoạt động riêng với phiên Google trong trình duyệt. Nếu YouTube yêu cầu tài khoản, nội dung phát trực tiếp hoặc luồng âm thanh riêng không dùng được, Tự động sẽ thử GeckoView. Mạng yếu có thể làm thời gian chờ lâu hơn. Trong chế độ ExoPlayer riêng, lỗi sẽ chờ bạn bấm Phát hoặc chọn Tự động. Khi dùng GeckoView, YouTube tự điều chỉnh chất lượng và có thể vẫn tải hình.
5. Kiểm tra tiến/lùi, trộn và tắt trộn với ít nhất bốn bài. Chuyển VietMap giữa hai kích thước khi đỗ xe.

## Giao diện

Bấm Video để xem ở vị trí ảnh bìa, chạm hình để phóng to trong cửa sổ, chạm lại để thu nhỏ. Chỉ nghe chuyển về trình phát nhạc đã chọn nếu có thể. Mở trang YouTube trong Cài đặt nếu cần xác nhận tài khoản hoặc trang báo lỗi. Kiểm tra thông tin luồng tại Cài đặt. Khi bật trộn, nút có viền sáng và nền màu theo bài. Tắt để trở về thứ tự ban đầu của hàng chờ.

Bản thử Android 8 trở lên cho arm64-v8a và armeabi-v7a. Dự án Android Studio nằm trong thư mục android.

## Dựng ứng dụng

Mở thư mục android bằng Android Studio và dùng Gradle 9.4.1 cài sẵn nếu chưa có Gradle Wrapper. Chờ Gradle đồng bộ rồi dùng Build → Assemble Project. Cần Gradle 9.4.1, Android SDK 37.2 và JDK tương thích. Gradle tạo hai APK trong mobile/build/outputs/apk/debug, tên lần lượt là mobile-arm64-v8a-debug.apk và mobile-armeabi-v7a-debug.apk. APK 0.8.1 được đóng gói trực tiếp bằng Android SDK với mã ứng dụng biên dịch mới và các thư viện đã biên dịch sẵn, không thu gọn bằng R8. Cấu hình debug của Gradle đã tắt gỡ lỗi, bật R8 và thu gọn tài nguyên theo mobile/preview.pro. Máy phát triển có thể dùng khóa riêng trong .work/preview.jks và cấu hình tương ứng trong .work/signing.properties. Bản mã nguồn không chứa khóa ký. Nếu tự dựng trên máy khác, khóa debug mới sẽ không cài đè được lên APK hiện tại.

## Kiểm tra khi đỗ xe

1. Mở ứng dụng có mạng, đọc yêu cầu quyền của uBlock Origin từ Mozilla Add-ons. Chọn cài hoặc bỏ qua. Có thể kiểm tra, bật, tắt hoặc cập nhật trong Cài đặt.
2. Chọn Tìm kiếm, nhập tên bài. Chọn bài và chạm Phát nếu trình duyệt yêu cầu. Nếu trang yêu cầu xác nhận, chọn Cài đặt → Mở trang YouTube để xử lý rồi nhấn Chỉ nghe. Khi GeckoView đang phát, Chỉ nghe vẫn có thể tốn dữ liệu video.
3. Mở Danh sách và nhập liên kết playlist công khai hoặc không công khai, hoặc nhập @tênkênh. Bấm Ghim danh sách. Ứng dụng tải lại mỗi lần mở playlist đã ghim. Khi danh sách thay đổi, có thể bấm Phát từ đầu để dùng thứ tự mới. Trộn bài tách hàng chờ khỏi thứ tự gốc.
4. Bấm Kết nối và đăng nhập YouTube trong GeckoView. Khi YouTube xác nhận phiên đăng nhập, chọn Đã kết nối → Đọc playlist tài khoản. Google có thể từ chối trình duyệt nhúng. Phiên đăng nhập ở ứng dụng ngoài không chuyển về LingTube.
5. Thử đổi hướng máy, mở Cài đặt và kiểm tra hai mốc sáng tối. Chuyển thủ công có hiệu lực đến lần đổi theo lịch tiếp theo.

## Chia sẻ từ YouTube

Để nhập cả danh sách, mở trang danh sách phát và chọn Chia sẻ gần tên danh sách. Liên kết cần có `list=`. Chọn LingTube trong trình đơn chia sẻ Android hoặc dán liên kết vào mục Danh sách. Với liên kết của một video riêng lẻ, chọn Phát ngay hoặc Thêm vào hàng chờ.

Để kiểm tra mục Yêu thích, đánh dấu một bài đang phát, tạm dừng rồi chọn lại bài trong Yêu thích. Kiểm tra thêm một lần sau khi đóng và mở lại ứng dụng. Thử hai nút chuyển bài khi hàng chờ chỉ còn một bài và khi có nhiều bài.

## Phạm vi

Playlist lấy từ trang web YouTube, không dùng khóa API riêng. Chỉ đọc trang kết quả đầu tiên và bỏ qua nội dung không có ID hợp lệ, bài bị giới hạn hoặc trùng ID. Ghim và yêu thích lưu tại máy. Đồng bộ một chiều, không sửa tài khoản. Khi trang thay đổi, mục Mở trên YouTube cho phép xem trang gốc. Không tải nhạc để phát ngoại tuyến.

Tại thư mục chứa android và tests, dùng Node.js với Playwright và Microsoft Edge để chạy `node tests/gecko.cjs` và `node tests/regression03.cjs`. Chạy thêm `node tests/audio05.cjs` để thử giao tiếp với trình phát mô phỏng. Dùng `node tests/ambient06.cjs` để kiểm tra nền, đổi bài liên tục, ảnh lỗi và bố cục. Dùng `node tests/performance08.cjs` để thử danh sách 100 bài, tải ảnh bìa chậm và chế độ chia màn hình. Tạo thư mục .work trước khi chạy các bài thử giao diện. Hai lớp AudioChoiceTest và AudioSourceTest có hàm main để kiểm tra thứ tự chọn luồng với Java 17, các lớp AudioChoice và AudioSource cùng thư viện NewPipeExtractor trên classpath. Kiểm thử dùng dữ liệu mẫu cục bộ. Cần kiểm tra thêm trên Android với phiên YouTube thực.

## Thư viện

- [TeamNewPipe / NewPipeExtractor v0.27.2](https://github.com/TeamNewPipe/NewPipeExtractor/tree/v0.27.2) dùng cho siêu dữ liệu âm thanh. [GPL v3](https://www.gnu.org/licenses/gpl-3.0.html) hoặc mới hơn.
- [AndroidX Media3 ExoPlayer 1.11.1](https://github.com/androidx/media) phát luồng âm thanh.
- [Mozilla GeckoView](https://mozilla.github.io/geckoview/) hiển thị trang web.
- Cài uBlock Origin riêng qua Mozilla Add-ons nếu muốn.
