# BangBang Classic Multiplayer — Hướng Dẫn Chơi Cùng Bạn Bè (LAN / Radmin VPN / ZeroTier / Tailscale)

Máy chủ **BangBang Multiplayer** hỗ trợ chơi nhiều người thật cùng lúc (1–10 người + AI Bot thông minh), lưu tiến độ vĩnh viễn (`server/data/accounts.json`), đầy đủ 96 Tank cổ điển, 132 bản đồ, Phụ Bản PVE, Bí Cảnh Vũ Trụ, Boss Thế Giới, Boss Quân Đoàn, Sư Đồ, Viễn Chinh, Ghép Nhanh / Xếp Hạng / Giải Đấu, Phòng Trà, Kết Đôi & Diễn Đàn.

---

## 1. Yêu cầu hệ thống
- **Chủ phòng (Host)**:
  - **Node.js 18+** (khuyến nghị Node.js 20/24 LTS, không cần `npm install` — 0 dependency ngoài).
  - **Godot 4.7.2** (hoặc bản client Godot đi kèm dự án).
- **Bạn bè tham gia (Client)**:
  - Chỉ cần bản client Godot (`client_godot/`) và file `join_friend.bat`.

---

## 2. Cách chạy nhanh trên 1 máy (Test Local)
Chạy trực tiếp:
```bat
start_local_test.bat
```
Script sẽ tự khởi động server tại `http://127.0.0.1:8081`, cấu hình `client_godot/override.cfg` và mở Godot Client.

---

## 3. Cách mở Server cho bạn bè chơi cùng (Host)
1. Chạy file:
   ```bat
   start_server.bat
   ```
2. Server tự động lắng nghe trên `0.0.0.0:8081` (tránh xung đột cổng `8080` của Steam) và in ra toàn bộ địa chỉ **IPv4 LAN / VPN** của máy bạn (ví dụ `192.168.1.50:8081` hoặc `26.x.x.x:8081`).
3. Mở trình duyệt vào `http://127.0.0.1:8081/` để xem **Web Dashboard** trực tiếp (IP mạng, người chơi online, phòng chờ, trận đấu, BXH, Quân Đoàn).
4. **Mở tường lửa Windows (nếu bạn bè không kết nối được)**:
   Chạy PowerShell (Run as Administrator):
   ```powershell
   New-NetFirewallRule -DisplayName "BangBang Server 8081" -Direction Inbound -Protocol TCP -LocalPort 8081 -Action Allow
   ```

### Kết nối qua Internet (Chơi từ xa với bạn bè)
Chọn 1 trong các cách miễn phí sau (không cần mở port router):
- **Radmin VPN**: Tạo mạng chung → gửi IP `26.x.x.x:8081` của Host cho bạn bè.
- **ZeroTier / Tailscale**: Tham gia cùng mạng ảo → gửi IP ZeroTier (`10.x.x.x:8081`) hoặc Tailscale (`100.x.x.x:8081`).
- **Port Forward Router**: Forward TCP port `8081` về IP LAN của máy Host và gửi `<Public-IP>:8081`.

---

## 4. Cách bạn bè tham gia Server (Join)
1. Trên máy bạn bè, chạy:
   ```bat
   join_friend.bat
   ```
2. Nhập địa chỉ máy chủ mà chủ phòng cung cấp:
   - LAN / VPN: `192.168.1.50:8081` hoặc `26.12.34.56:8081` (nếu bỏ qua cổng với HTTP sẽ mặc định `:8081`).
   - Reverse proxy / HTTPS: `https://play.yourdomain.com` (giữ nguyên `https://` và cổng chuẩn `443`, hỗ trợ cả IPv6 như `http://[::1]:8081`).
3. Script tự cập nhật `client_godot/override.cfg` và mở game.
   - **Đổi nhanh máy chủ ngay trong game**: Ngay tại màn hình đăng nhập, bấm **Đổi** bên cạnh dòng `Máy chủ:` để nhập IP/URL mới mà không cần thoát game hay sửa file cấu hình (lưu tại `user://server.cfg`).
   - **Ghi đè qua dòng lệnh / biến môi trường**: Có thể truyền `--server=http://192.168.1.50:8081` khi chạy Godot hoặc đặt biến môi trường `BB_SERVER_ORIGIN=http://192.168.1.50:8081`.
4. Tại màn hình đăng nhập:
   - Nếu chưa có tài khoản, bấm **Đăng Ký Ngay** để tạo tài khoản mới qua `/api/register` (tên tài khoản `4–20` ký tự `a-z`, `0-9`, `_`; mật khẩu tối thiểu `6` ký tự), sau đó đăng nhập vào game.
   - Tài khoản mới được tặng sẵn **12 Tank cổ điển**, **Trợ Thủ**, **999.999 Xu / Bạc / Xu Khóa**, **Chìa Khóa Bí Cảnh Vũ Trụ** và vật phẩm nâng cấp.

> **Mẹo đổi cổng / địa chỉ server**: Đặt biến môi trường `set PORT=8085` trước khi chạy `start_server.bat`, hoặc chạy trực tiếp với cờ CLI:
> ```bat
> node server/mock_server.js --port 8085 --host 0.0.0.0
> ```

---

## 5. Các chế độ chơi & Tính năng đã hoạt động
- **Đấu Trường PVP & Phòng Tự Tạo**: 1v1 đến 5v5, đổi phe, đặt mật khẩu, mời bạn bè, thêm/bớt AI Bot, Quan Sát (Spectator), Giải Đấu (`Mode 20`), Phòng Quân Đoàn (`type=5`), Phòng Giải Đấu (`type=6`), **Chiến Tranh Lãnh Thổ 15 Thành (`type=12`, `/territory/map.txt`)** và Phòng Sự Kiện (`11 / 13 / 100`).
- **Chiến Tranh Lãnh Thổ, Giải Đấu & Điểm Uy Tín**:
  - **Chiến Tranh Lãnh Thổ (`/territory/map.txt`)**: 15 thành trì có chủ thành lưu vĩnh viễn theo Quân Đoàn; công chiếm thành công chuyển quyền sở hữu + thông báo toàn server + mở khóa nhiệm vụ Lãnh Thổ (`1200`).
  - **Giải Đấu BangBang (`/cLeague*.php`)**: Đăng ký đội, vòng đấu, bảng xếp hạng đội và nhận thưởng Giải Đấu lưu vĩnh viễn.
  - **Điểm Uy Tín (`/reputation.xml`)**: Mặc định `100/100` (`+2` khi hoàn thành trận, `-5` khi thoát sớm), nhận gói thưởng tuần miễn phí khi đạt từ `90` điểm trở lên.
  - **Quà Tân Thủ 10 Mốc (`1800–1809`), Quà Trở Lại (`800`), Giao Diện Sảnh Động (`/hall-theme.xml`) & Biểu Cảm Chat (`/chat-emotes.xml`)**.
- **Ghép Nhanh / Đấu Xếp Hạng Ban-Pick Theo Lượt / Giải Trí (Happy FFA Map 80 & 81)**:
  - **Đấu Xếp Hạng (`type=9`)**: Đầy đủ quy trình **Draft Ban/Pick theo lượt (`1722`)** chuẩn BangBang cổ điển — người chơi chọn & khóa Tank theo lượt, AI Bot tự chọn và khóa các Tank không trùng lặp (`1727/1728`) rồi vào trận với hệ thống **thăng hạng ELO 18 bậc, cấp Quân Hàm và cấp nhân vật (Lv.1–40)** chuẩn xác.
  - **Lịch Sử Trận Đấu (`/api/match-history`)**: Lưu đầy đủ xếp hạng `1..N` cho Happy FFA, đánh giá `S/A/B/C/D` cho PVE, sát thương gây ra / chống chịu / hồi máu / MVP từng người chơi.
- **Phụ Bản PVE (52 Thành Phố + Quét Phụ Bản + Kỷ Lục)** & **Bí Cảnh Vũ Trụ (Tầng 1–30, Map 7001–7030)**: Dùng **Chìa Khóa Bí Cảnh** trong Túi Đồ → mở ngay phó bản Bí Cảnh và nhận Chìa Khóa tầng tiếp theo khi thắng!
- **Boss Thế Giới & Boss Quân Đoàn (3 Tầng)**: Hội trưởng/Hội phó triệu hồi Boss Guild, đồng đội cùng vào đánh chia sẻ HP realtime, hạ Boss mở tầng tiếp theo và nhận Rương Thường / Rương May Mắn.
- **Kết Nối Lại Giữa Trận (Mid-Battle Reconnect)**: Nếu rớt mạng giữa trận, chỉ cần đăng nhập lại trong vòng **90 giây** — server tự động đưa bạn trở lại đúng trận đấu đang diễn ra với đầy đủ HP, kỹ năng, hồi chiêu và tỉ số!
- **Phúc Lợi, Hội Chợ, Giftcode & Ghép Mảnh Tank**:
  - **Đổi Giftcode trong mục Phúc Lợi / Hội Chợ**: Hỗ trợ 6 mã quà tặng miễn phí (mỗi tài khoản nhận 1 lần/mã):
    - `BANGBANG2026` — 10.000 Xu, 50.000 Bạc, 2.000 Xu Khóa, 10 Cầu Thần Bí & nguyên liệu cường hóa
    - `VIPMAX` — Max VIP 12 (50.000 điểm VIP), 720h Super VIP, 50.000 Xu, 100.000 Bạc
    - `TANKALL` — Mở khóa vĩnh viễn toàn bộ **96 Tank cổ điển** + 100 Phiếu đổi Skin
    - `WELCOME` — 5.000 Xu, 30.000 Bạc, 1.500 Xu Khóa & 5 Cầu Thần Bí
    - `CRYSTAL99` — 200 Mảnh Tinh Thạch & bộ Tinh Thạch cấp cao
    - `SKINBOX` — 60 Phiếu Skin Tank & nguyên liệu Trợ Thủ
  - **Nạp Thẻ Mô Phỏng Local (Miễn Phí)**: Gói Nạp Đầu (`1400`), Tích Lũy Nạp (`1500–1507`), Quà Cấp VIP (`1600–1611`), Quỹ Trưởng Thành (`1018`), Thẻ Tháng Hoàn Trả (tính đúng theo 0h giờ VN) và Hồ Vàng (`167`).
  - **Ghép Mảnh Tank (`ItemConvertTemplate`)**: Thu thập mảnh Tank và đổi trực tiếp ra Tank vĩnh viễn kèm hiệu ứng nhận Tank mới!
- **Hệ Thống Xã Hội & Bồi Dưỡng**:
  - **Garage**: Nâng cấp, Cường hóa, Đổi Skin, Hào Quang, Kỹ Năng Chỉ Huy, Thạo Tank, Vòng Quay Miễn Phí Tuần, Cầu Lửa.
  - **Cửa Hàng & Kho Bí Ẩn**: 605 vật phẩm chuẩn, mua Tank/Skin/Đạo Cụ, mở rương quà, ghép vật phẩm.
  - **Kỹ Thuật (Talent) & Tinh Thể (Crystal)**: Lưu nhiều trang, khảm & rèn Tinh Thể.
  - **Trợ Thủ & Đấu Trường Trợ Thủ (Challenge Arena)**: Bồi dưỡng, tăng bậc, thăng cấp, khiêu chiến BXH.
  - **Quân Đoàn (Guild), Quân Đoàn Chiến & Tiểu Đội**: Tạo/xin vào/duyệt thành viên, cống hiến, nâng cấp, kỹ năng Quân Đoàn, BXH Quân Đoàn Chiến, chat Quân Đoàn.
  - **Sư Đồ (Master–Apprentice)**: Tìm sư phụ/đồ đệ, gửi/duyệt đơn, nhiệm vụ sư đồ, nhận thưởng thân mật.
  - **Viễn Chinh (Expedition)**: Cử 3 đội Tank đi Viễn Chinh, gọi về sớm hoặc nhận thưởng.
  - **Phòng Trà (Tea Room), Kết Đôi & Lễ Đường, Diễn Đàn, Bao Lì Xì, Chat Riêng, Hòm Thư & Điểm Danh**.

---

## 6. Lệnh Chat hữu ích trong Game

### Lệnh Nhanh Toàn Server (Lobby / Phòng Chờ / Trận Đấu)
| Lệnh | Tác dụng |
|---|---|
| `/help` | Hiện danh sách tất cả lệnh nhanh ngay trong game |
| `/unlockall` | Mở khóa toàn bộ **96 Tank cổ điển**, Skin phổ biến & Tinh Thể ngay lập tức (không cần đăng nhập lại) |
| `/rich` | Nhận ngay `+1.000.000` Xu / Bạc / Xu Khóa và `+100.000` Vinh Dự / Tinh Thạch |
| `/tank <tankId>` | Mở khóa & trang bị nhanh bất kỳ Tank nào (VD: `/tank 10000044` Naruto, `/tank 10000001` Iron Man) |
| `/skin <externalId>` | Đổi nhanh ngoại trang Tank hiện tại (VD: `/skin 123`) |
| `/level <1-40>` | Đặt cấp nhân vật (từ 1 đến 40) |
| `/announce <nội dung>` | Gửi thông báo chạy chữ (Banner) tới toàn bộ người chơi đang online |

### Trong Phòng Chờ (Room)
| Lệnh | Tác dụng |
|---|---|
| `/addbot [số]` | Thêm 1–8 AI Bot vào phòng |
| `/bot <số>` | Đặt chính xác số lượng AI Bot (0–9) |
| `/clearbots` | Xóa toàn bộ AI Bot khỏi phòng |
| `/map <mapId>` | Đổi nhanh bản đồ phòng (ví dụ `/map 4`, `/map 80`, `/map 201`, `/map 7001`) |

### Trong Trận Đấu (Battle)
| Lệnh | Tác dụng |
|---|---|
| `/heal` | Hồi đầy HP ngay lập tức |
| `/god` | Bật/tắt chế độ bất tử (test kỹ năng) |
| `/killbot` | Hạ nhanh toàn bộ AI Bot địch |
| `/end` | Kết thúc nhanh trận đấu & nhận thưởng |

---

## 7. Bảng Điều Khiển Chủ Phòng (Host Web Control Panel)
Mở trình duyệt **trên máy chủ phòng** tại `http://127.0.0.1:8081/` (chỉ chấp nhận thao tác quản trị từ `localhost` `127.0.0.1`/`::1`, bạn bè qua LAN/VPN chỉ xem được bảng trạng thái đọc-only):
- **Giám Sát Trận Đấu Trực Tiếp (Live Battle Monitor)**: Theo dõi realtime các trận đang diễn ra (Scene ID, Bản đồ, Chế độ, Tỉ số phe 1–2, số người chơi, thời gian trận).
- **Gửi Thông Báo Toàn Server** (`POST /api/admin/announce`): Chạy banner chữ vàng trên màn hình tất cả người chơi đang online.
- **Cấp Tiền / Mở Khóa 96 Tank** (`POST /api/admin/grant`): Chọn tên tài khoản (hoặc `*` cho tất cả) để bơm tài nguyên hoặc mở full 96 Tank ngay lập tức.
- **Bật/Tắt Chế Độ Sandbox 96 Tank** (`POST /api/admin/sandbox`): Khi BẬT, mọi bạn bè mới đăng ký tự động có sẵn toàn bộ 96 Tank để vào trận ngay.
- **Hồi Sinh Boss Thế Giới** (`POST /api/admin/world-boss/reset`): Reset máu Boss Thế Giới về 100% và bắt đầu vòng mới.
- **Dọn Phòng Kẹt (Reset Stuck Rooms)** (`POST /api/admin/reset-rooms`): Hủy hàng chờ bị treo, giải phóng phòng rỗng/kẹt chỉ bằng 1 click.
- **Tải Sao Lưu JSON** (`GET /api/admin/backup`): Tải bản sao lưu đầy đủ `accounts.json` chỉ bằng 1 click.

---

## 8. Sao lưu & Tự động khôi phục dữ liệu
Toàn bộ tài khoản, Tank, vật phẩm, Quân Đoàn, BXH, Sư Đồ và lịch sử trận đấu được lưu tự động tại:
```
server/data/accounts.json
server/data/accounts.backup.json  (bản sao lưu xoay vòng tự động)
```
Mỗi lần ghi sạch xuống đĩa, server tự động xoay vòng bản sao lưu `accounts.backup.json`. Nếu `accounts.json` bị gián đoạn khi mất điện, server tự động khôi phục từ `accounts.backup.json` khi khởi động lại.
