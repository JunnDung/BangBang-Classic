# BangBang Classic (Godot 4.7 + Node.js Multiplayer)

Dự án mã nguồn mở tái hiện tựa game **BangBang** cổ điển trên nền tảng **Godot 4.7.2** (Client) và **Node.js 18+** (Multiplayer Server không cần cài thêm dependency ngoài), Việt hóa 100% và hỗ trợ chơi đơn cùng AI Bot lẫn chơi nhiều người qua mạng LAN / Radmin VPN / ZeroTier / Tailscale.

---

## Tính năng nổi bật

- **Đầy đủ 96 Tank cổ điển & 349 Skin**: Đầy đủ bộ kỹ năng chủ động, chiêu kích hoạt lại (recast), hiệu ứng đạn/kỹ năng riêng theo Skin và hệ thống **8 Hào Quang Tank** động.
- **175 bản đồ & đa chế độ chơi**:
  - Đấu Trường PVP (1v1 đến 5v5), Ghép Nhanh, Đấu Xếp Hạng Ban-Pick theo lượt, Giải Trí (Happy FFA Map 80 & 81), Hộ Tống, Căn Cứ, Sinh Tử, Giải Đấu & Chiến Tranh Lãnh Thổ 15 thành.
  - **Phụ Bản PVE** (52 thành phố), **Bí Cảnh Vũ Trụ** (30 tầng, Map 7001–7030), **Boss Thế Giới** & **Boss Quân Đoàn**.
- **Hệ thống bồi dưỡng & xã hội hoàn chỉnh**: Garage, Cường hóa, Kỹ Thuật (Talent), Tinh Thể (Crystal), Trợ Thủ & Đấu Trường Trợ Thủ, Cửa Hàng, Đổi Vật Phẩm / Ghép Mảnh Tank, Quân Đoàn, Sư Đồ, Viễn Chinh, Phòng Trà, Kết Đôi, Hòm Thư, Phúc Lợi & Giftcode.
- **Web Dashboard & Trang Nạp Test VIP Local**: Giám sát trận đấu trực tiếp tại `http://127.0.0.1:8081/` và test nâng cấp VIP 0 → VIP 12 realtime tại `http://127.0.0.1:8081/recharge`.
- **100% Tiếng Việt**: Toàn bộ giao diện, mô tả vật phẩm, kỹ năng, skin, hội thoại PVE đã được Việt hóa.

---

## Yêu cầu hệ thống

- **Node.js 18+** (khuyến nghị Node.js 20/24 LTS — **0 dependency ngoài**, không cần `npm install`).
- **Godot Engine 4.7.2** (bản tải trực tiếp từ [godotengine.org](https://godotengine.org/) hoặc bản **Godot Engine trên Steam**).

---

## Tải về & Chạy nhanh

### 1. Clone mã nguồn
Khuyến nghị dùng `--depth 1` để tải nhanh hơn (dự án bao gồm đầy đủ bộ asset game ~2 GB):

```bash
git clone --depth 1 https://github.com/JunnDung/BangBang-Classic.git
cd BangBang-Classic
```

### 2. Chơi ngay trên 1 máy (Server + Client)
Chạy file:

```bat
start_local_test.bat
```

Script sẽ tự động:
1. Khởi động máy chủ BangBang tại `http://127.0.0.1:8081`.
2. Tự tìm file thực thi **Godot 4.7.2** (hỗ trợ cả bản tải về trong `Download/Downloads` lẫn bản cài qua **Steam**, hoặc đặt biến môi trường `GODOT_EXE`).
3. Mở trực tiếp game Client.

### 3. Mở phòng chơi cùng bạn bè (LAN / VPN / Internet)
- **Máy chủ (Host)**: chạy `start_server.bat` và gửi địa chỉ IP:Port hiển thị trên cửa sổ server cho bạn bè.
- **Bạn bè (Client)**: chạy `join_friend.bat` và nhập địa chỉ IP:Port của chủ phòng.

Xem hướng dẫn chi tiết về LAN/VPN, danh sách **Giftcode**, **Lệnh Chat (`/unlockall`, `/rich`, `/addbot`, `/halo`, ...)** và **Bảng điều khiển Host** tại [README_MULTIPLAYER.md](README_MULTIPLAYER.md).

---

## Cấu trúc thư mục

```text
├── client_godot/          # Mã nguồn Client Godot 4.7.2 (GDScript, UI, Battle Engine, Audio, Assets)
├── server/                # Máy chủ Multiplayer Node.js (HTTP API, WebSocket, Battle/Skill/PVE/Bot AI)
│   ├── data/              # Bảng dữ liệu tĩnh (Tank, Kỹ năng, Buff, Vật phẩm, Cửa hàng, Bản đồ...)
│   ├── public/            # Bộ asset phục vụ client (Tank, Skin, Bản đồ, Hiệu ứng, Giao diện, Âm thanh)
│   └── scripts/           # Công cụ kiểm tra & xử lý asset/dữ liệu
├── start_local_test.bat   # Khởi chạy nhanh Server + Godot Client trên máy cá nhân
├── start_server.bat       # Chạy Dedicated Server cho bạn bè kết nối
├── join_friend.bat        # Kết nối Client tới máy chủ của bạn bè
└── README_MULTIPLAYER.md  # Hướng dẫn chơi Multiplayer, lệnh chat & quản trị
```

---

## Giấy phép

Mã nguồn dự án được phát hành theo giấy phép **MIT** — xem chi tiết tại [LICENSE](LICENSE).
Dự án phục vụ mục đích học tập, nghiên cứu kỹ thuật và lưu giữ trải nghiệm cộng đồng.
