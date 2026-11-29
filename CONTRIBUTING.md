# 🤝 Hướng dẫn Cài đặt & Đóng góp (CONTRIBUTING)

Cảm ơn bạn đã quan tâm và đóng góp cho **EcoSort by Bao** (`AI_Garbage_Classification_Application`)! 🌿♻️

Tài liệu này hướng dẫn cách thiết lập môi trường phát triển cục bộ (local), cấu trúc mã nguồn và quy trình gửi đóng góp (Pull Request).

---

## 🛠️ Yêu cầu hệ thống

- **Flutter SDK**: `v3.x.x` (khuyến nghị kênh `stable`, khớp `3.41.x`)
- **Java JDK**: `17` hoặc `21` *(Gradle 8.13 chưa hỗ trợ Java 25)*
- **Android Studio** / Android SDK (`compileSdk 36`, `buildTools 35.0.0`)
- **Supabase**: Tài khoản Supabase đã migrate các bảng cần thiết (và bật Google Provider nếu test đăng nhập Google)
- **Gemini API Key**: Đã kích hoạt trên Google AI Studio

---

## 🏗️ Cài đặt & Chạy dự án

### 1. Clone dự án & cài dependencies

```bash
# 1. Clone dự án
git clone https://github.com/gbao86/AI_Garbage_Classification_Application.git
cd AI_Garbage_Classification_Application

# 2. Cài Flutter dependencies
flutter pub get
```

### 2. Cấu hình biến môi trường (`.env`)

```bash
# 3. Tạo file .env từ mẫu
cp .env.example .env
```

Mở `.env` và điền đầy đủ các khóa:
- `GEMINI_API_KEY`: API Key của Google Gemini
- `SUPABASE_URL`: URL dự án Supabase
- `SUPABASE_PUBLISHABLE_KEY`: Publishable key / anon key của Supabase
- `GOOGLE_WEB_CLIENT_ID`: OAuth 2.0 **Web Client ID** (`*.apps.googleusercontent.com`)
- `STADIA_MAPS_API_KEY`: *(Tùy chọn)* API Key cho bản đồ Stadia Maps

### 3. Sinh file biến môi trường (`env.g.dart`)

```bash
# 4. Chạy build_runner để tạo lib/utils/env.g.dart
dart run build_runner build --delete-conflicting-outputs
```

### 4. Chạy ứng dụng

```bash
# 5. Chạy trên thiết bị / máy ảo đang kết nối
flutter run
```

> **Lưu ý về Google Sign-In trên Android:**
> - Khi chạy **debug** trên máy cá nhân, bạn cần đăng ký **SHA-1** của `~/.android/debug.keystore` vào **Google Cloud Console → Credentials → OAuth 2.0 Client IDs (Android)** với package name `com.example.phan_loai_rac_qua_hinh_anh`.
> - Khi build **release**, cần có `android/key.properties` và file keystore release (xem cấu hình trong `android/app/build.gradle.kts`). Không bao giờ commit `.env`, `key.properties` hay `*.jks` lên Git.

---

## 📁 Cấu trúc thư mục

```text
phan_loai_rac_qua_hinh_anh/
├── lib/
│   ├── features/     # Game Quiz, Badges, Outbox
│   ├── models/       # Data models (TrashResult, GeminiResponse, UserModel)
│   ├── screens/      # Home, Scanning, Map, Result, Auth, History, About
│   ├── services/     # AI Gemini, TFLite, ML Kit Segmentation, Auth/Supabase
│   ├── theme/        # Dark/Light Mode config
│   ├── utils/        # Envied config, Constants, Image helpers
│   └── widgets/      # AuthGate, Camera, ResultCard components
├── android/          # Cấu hình Gradle, AndroidManifest, Release signing
├── ios/              # Cấu hình Xcode, Podfile
├── web_admin/        # EcoSort Web Admin Portal (Vite + Tailwind + Supabase JS)
├── supabase/         # Migrations, RPC functions
└── assets/models/    # model_unquant.tflite & labels.txt
```

---

## 🚀 Quy trình gửi Pull Request

1. **Fork** repository về tài khoản GitHub của bạn.
2. Tạo nhánh mới từ `main`:
   ```bash
   git checkout -b feat/ten-tinh-nang
   # hoặc
   git checkout -b fix/ten-loi
   ```
3. Viết code rõ ràng, chạy kiểm tra trước khi commit:
   ```bash
   flutter analyze
   flutter test
   ```
4. Commit theo chuẩn **Conventional Commits** (`feat:`, `fix:`, `docs:`, `refactor:`, `chore:`, `ci:`):
   ```bash
   git commit -m "feat: mô tả ngắn gọn thay đổi"
   ```
5. Push nhánh lên fork và mở **Pull Request** vào nhánh `main`, mô tả rõ:
   - Vấn đề / tính năng giải quyết
   - Cách kiểm thử (kèm ảnh chụp màn hình nếu có thay đổi UI)

---

## 🐛 Báo lỗi & Đề xuất tính năng

Nếu phát hiện lỗi hoặc có ý tưởng cải tiến, hãy mở một [GitHub Issue](https://github.com/gbao86/AI_Garbage_Classification_Application/issues) kèm thông tin thiết bị, phiên bản app và các bước tái hiện lỗi.
