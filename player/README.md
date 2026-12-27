# LingTube 0.9.5 · Build 18

Bản thử nghiệm cho Android 8 trở lên dùng gói `vn.lingtube.lite`. Cài đè các bản từ 0.9 đến 0.9.4 cùng chữ ký và giữ 0.8.1 riêng. Khi nâng từ 0.9, ứng dụng đọc dữ liệu từ nhóm tùy chọn `library` của 0.9 và tạo bản sao ở `ui091`. Danh sách cũ chỉ có tên và các bài được giữ dưới dạng bản lưu cục bộ.

## Khi camera tạm che cửa sổ

Trình phát nhạc Android theo dõi gián đoạn âm thanh và trạng thái cửa sổ. Nếu bài đang phát bị mất quyền âm thanh hoặc bị bộ điều khiển có tên gói camera yêu cầu tạm dừng, ứng dụng chờ cửa sổ trở lại tối đa 45 giây. Sau 750 ms, ứng dụng thử tiếp tục đúng một lần nếu trình phát vẫn sẵn sàng, thiết bị mở khóa, chế độ âm thanh bình thường và hệ thống không báo nhạc khác đang phát. Media3 vẫn xử lý gián đoạn tạm thời theo quyền phát mà hệ thống trả lại.

Đây là suy đoán dựa trên sự kiện Android. Ứng dụng không truy cập hình ảnh camera. Nếu đầu xe gửi phím tạm dừng thông thường, LingTube tôn trọng lệnh này. Khi xe đã đỗ, chạm dòng phiên bản trong Cài đặt để xem các sự kiện âm thanh gần nhất lưu trên máy.

## Phát nhạc và video

Chạm EQ bên trái tên bài để bật hoặc tắt Bass & Treble+. Trạng thái ban đầu là bật. Bộ xử lý dùng PCM 16 bit theo từng kênh, giảm đầu vào 4,5 dB, giới hạn mềm và chuyển mức trong 25 ms. Hệ thống loa ngoài vẫn có thể có EQ riêng. Khi chuyển sang WebView, nút EQ bị mờ. Trong Cài đặt có thể tắt Hiệu ứng chuyển bài. Trên cửa sổ nhỏ, hiệu ứng mờ dần kéo dài 200 ms nếu hệ thống cho phép chuyển động.

Chạm vào hình nhỏ để xem toàn màn hình. Chạm lại để bật hoặc ẩn thanh điều khiển. Bạn có thể chuyển bài, tua 10 giây theo hai hướng, phát, tạm dừng, kéo thanh thời gian và chọn HD/SD. Khi đang phát, các nút tự ẩn sau 3 giây. Nút thu nhỏ ở góc trên trái vẫn hiện mờ. Chạm nút này hoặc dùng phím Quay lại để về màn hình nhỏ.

Trình phát theo dõi cả hình và tiếng. Khi phát hiện lỗi giải mã hoặc luồng bị đứng, ứng dụng có thể thử luồng tiếng khác hoặc mức hình nhẹ hơn tại vị trí đang xem, tối đa hai lần trước khi chuyển sang WebView. Khi xe đã đỗ, chạm vào phiên bản trong Cài đặt để xem nhật ký.

Mặc định là HD nếu chưa chọn chất lượng. Ứng dụng ghi nhớ khi bạn chọn SD. Nút chất lượng ẩn ở chế độ chỉ nghe. SD ưu tiên 360p, tối đa 480p. HD ưu tiên 1080p 30 fps hoặc mức khả dụng thấp hơn. Đổi chất lượng có thể cần nạp lại bộ đệm tại vị trí đang xem. Phóng to, thu nhỏ và thay đổi kích thước chỉ chỉnh khung hiển thị. Video trực tiếp chạy trên SurfaceView với ExoPlayer. Khi không lấy được luồng phù hợp, ứng dụng mở WebView trong khung và hiển thị Auto. Chất lượng thực tế của hình đang phát được ghi trong phần thông tin luồng khi có dữ liệu.

Màu điều khiển theo giao diện sáng hoặc tối. Chỉ nền mờ thay đổi theo ảnh bìa. Trái tim đỏ thể hiện bài đã thích.

Phím nhạc trên vô lăng dùng chung phiên Android MediaSession cho nhạc và video. Khi cửa sổ có tiêu điểm, ứng dụng còn nhận trực tiếp phím media và loại các lệnh trùng. Các sự kiện media_activity, media_session, media_controller và media_duplicate trong nhật ký LingTube giúp phân biệt nguồn phím và lệnh lặp.

## Kiểm tra khi xe đã đỗ

1. Kiểm tra hàng chờ, danh sách ghim, yêu thích và cài đặt. Mở playlist rồi phát ngay từ trang đầu. Thử chuyển bài trong khi tải các trang còn lại.
2. Khởi động khi chưa có mạng. Chọn bài rồi hủy bằng Tạm dừng. Kết nối lại và kiểm tra bài vẫn dừng. Lặp lại với một bài khác, lần này giữ yêu cầu phát. Ảnh bìa có thể được lấy từ bộ nhớ đệm. Nhạc cần Internet.
3. Mở danh sách có ít nhất ba bài. Thử chuyển tới, lùi và tạm dừng bằng vô lăng ở chế độ nghe và video. Mỗi lần nhấn chỉ được nhảy một bài. Đặt LingTube cạnh VietMap và chạm VietMap để thử lại. Kiểm tra khoảng cách ảnh bìa, cả hai dòng tên bài, chuyển bài và nút trên vô lăng. So sánh thời gian tới khi có tiếng với 0.8.1 trên cùng mạng. Các mốc resolve_ms và playing_ms được ghi dưới thẻ LingTube.
4. Bấm Video, chạm hình để phóng to. Thử ẩn và hiện điều khiển, đợi 3 giây, tua và thu nhỏ bằng nút góc trái. Đổi HD sang SD và trở lại. Thử kéo cửa sổ 10 lần khi VietMap đang chạy. So sánh thời gian phát với đồng hồ. Kiểm tra các mốc video_first_ms, video_buffer_ms, video_drops và web_stall trong nhật ký LingTube. Chọn Chỉ nghe. Kiểm tra vị trí phát khi chuyển chế độ cả lúc đang phát lẫn đang dừng. Thử chuyển ứng dụng và trở lại.
5. Bấm Kết nối, đăng nhập nếu cần và kiểm tra playlist. Nếu Google từ chối WebView, dùng Thư viện ngoài và chia sẻ liên kết công khai hoặc không công khai mà bạn có thể truy cập sang LingTube. Phiên của trình duyệt ngoài tách biệt với ứng dụng.

## Kiến trúc và kiểm thử

Giao diện từ 0.8.1 chạy ở nguồn cục bộ WebViewAssetLoader. Chỉ trang nội bộ nhận kênh WebMessagePort. Trang video và tài khoản mở trong WebView riêng theo nhu cầu. NewPipeExtractor không nhận cookie tài khoản. Media3 quản lý âm thanh nền. Orbit v3 sử dụng Brave adblock-rust và các danh sách lọc. Đây không phải bản đầy đủ của tiện ích uBlock Origin. Xem NOTICE.txt trong tài nguyên ứng dụng.

Dùng JDK 25, Gradle 9.4.1 và SDK Android 37.2. Trong thư mục `player`, sau khi thay đổi nguồn web, chạy `node web/build.cjs` với TypeScript 5.8.3 hoặc đặt biến TS trỏ tới tệp thư viện TypeScript. Chạy `node web/test.cjs` với Playwright và Edge. Kiểm thử này mô phỏng giao tiếp Android và trang video. tests/VideoRecoveryTest.java kiểm tra phục hồi luồng hình và tiếng. tests/PlaybackTest.java kiểm tra bộ lọc âm thanh, giới hạn đỉnh, tách kênh và cách ưu tiên luồng video. tests/MediaKeysTest.java kiểm tra ánh xạ phím, lệnh trùng và thứ tự phát. Cần kiểm thử trên thiết bị thật để đánh giá âm thanh và độ mượt. Biên dịch hai kiến trúc bằng `gradle :mobile:assembleDebug`. Dùng đúng khóa thử nghiệm của 0.9 và giữ khóa ngoài mã nguồn.
