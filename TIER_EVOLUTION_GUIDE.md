# AssetGame123 — Cẩm Nang Thiết Kế & Animation Hệ Nâng Cấp 3 Tier (`32x32` Classic Core)

Tài liệu đúc kết toàn bộ kinh nghiệm thực chiến từ 4 chuỗi tiến hóa 3 bậc đã hoàn thiện (`AzureSamurai`, `AegisValkyrie`, `AnubisGuard`, `AzureDragoon`), áp dụng bắt buộc khi thiết kế **Tier 2** và **Tier 3** cho các nhân vật tiếp theo trong dự án `AssetGame123`.

---

## 1. Chuẩn Khung Lưới, Tỷ Lệ & Mật Độ Theo Tier

Giữ thống nhất tuyệt đối cùng một ô lưới **`32x32 px`**, **`Ground Y = 29`**, **`FootW = 4`** (`2 px` khe giữa hai chân) cho cả 3 bậc — **tuyệt đối không phình canvas lên `40x40` hay `48x48`**.

| Bậc (Tier) | Vai trò thị giác | Chiều cao (`Idle_01`) | Mật độ pixel thân | Đặc trưng nâng cấp |
| --- | --- | --- | --- | --- |
| **Tier 1 (Gốc)** | Tân binh / Chiến binh cơ bản | `17–20 px` (`y=10..29`) | `110–146 px` | Giữ nguyên bản gốc, giáp gọn, vũ khí cơ bản (cán gỗ/thép mộc). |
| **Tier 2 (Captain)** | Đội trưởng / Trung cấp | `19–21 px` (`y=9..29`) | `152–184 px` | Cầu nối trực tiếp từ T1 lên T3: nâng cấp mũ/sừng/vương miện, thêm giáp vai–ngực rõ nét, áo choàng hoặc cánh nhỏ, vũ khí mạ vàng/thép sắc. |
| **Tier 3 (Mythic)** | Đế vương / Thần thoại | `22–23 px` (`y=7..29`) | `225–255 px` | Mốc silhouette tối thượng đọc rõ ngay ở `1x` (cánh lớn, hào quang, đuôi, giáp hoàng gia nhiều tầng, vũ khí đại bản). **Cấm nhồi vượt `~260 px`** gây rối cục. |

---

## 2. Khóa Trục Cột Sống & Chống Lệch Đầu (`Plumb Spine Lock`)

Đây là lỗi dễ gặp nhất khi nâng cấp giáp (đã từng xảy ra ở nháp đầu `AzureSamurai T2/T3` và `AnubisGuard T3`):

1. **Khóa cứng tọa độ ngang `eyes_x` và `feet_x` đồng nhất cả 3 Tier:**
   - Ví dụ `AzureSamurai`: `eyes=[12, 15]`, `feet=[10, 13]`.
   - Ví dụ `AegisValkyrie` / `AzureDragoon`: `eyes=[12, 15]`, `feet=[11, 14]`.
   - Ví dụ `AnubisGuard`: `eyes=[11, 14]`, `feet=[11, 14]`.
   - Luôn viết `assert` tự động trong `audit_frame` kiểm tra `eyes_x` và `feet_x` khớp tuyệt đối.
2. **Cấm đẩy thân/ngực/khố lệch sang phải trong khi đầu giữ nguyên:**
   - Khi mở rộng giáp ngực hoặc khố cho Tier 3, phải mở cân đối quanh tâm trục (`x=8..15`), tuyệt đối không kéo ngực/khố nhô ra `x=16+` khiến đầu trông như bị ngả/lệch về phía sau.
3. **Cấm làm vòm mũ phình lệch không đều & tách thoáng vương miện/hào quang:**
   - Mũ/giáp đầu phải ngồi thẳng cân trên hộp sọ (`x=8..15`), tránh nhồi nhiều lớp viền/bờm không đối xứng làm đầu bị méo (bài học từ nháp đầu `AzureDragoon T3`).
   - Khi có hào quang hoặc vương miện cao ở Tier 3, bắt buộc chừa khe nền trống giữa đỉnh mũ và vòng hào quang (chỉ nối liên thông bằng 1 chóp/tia mảnh `1 px`), tránh gộp dính thành khối đầu hình trứng (`AegisValkyrie T3`).

---

## 3. Bản Sắc Class / Loài & Chống "Đồng Phục Áo Choàng Đỏ"

**Sai lầm lớn nhất khi làm nhiều Tier 3 liên tiếp:** Lặp lại cùng 1 công thức *áo choàng đỏ + giáp vàng-đỏ* cho mọi nhân vật, làm mất bản sắc riêng (bài học từ nháp đầu `AzureDragoon`).

- **Mỗi nhân vật phải có mốc silhouette độc bản ở Tier 3** phân biệt được ngay ở `1x`:
  - **Samurai (`AzureSamurai`):** Mũ Kabuto sừng vàng chữ V + bờm trắng dài + Odachi cong băng lam.
  - **Valkyrie (`AegisValkyrie`):** Vòng hào quang vàng tách thoáng + cánh thiên thần lông trắng xếp lớp + Đại Kích mặt trời khoét rỗng lưỡi trăng khuyết.
  - **Thần Chó Rừng (`AnubisGuard`):** Đôi tai chó rừng cao tách khe thoáng + khăn sọc Nemes xanh lam–vàng + giáp Pharaoh Lapis–vàng + Quyền trượng sừng mặt trời.
  - **Kỵ Sĩ Rồng (`AzureDragoon`):** Bỏ áo choàng đỏ, thay bằng **mũ rồng sừng vuốt ngược + cánh rồng kiểu cánh dơi khoét vòm nhọn + đuôi rồng cong chữ S + Đại Thương Hàm Rồng**.
- **Bảo toàn nhận diện loài & tránh chi tiết rác:**
  - Không nhét khối/đĩa chật vào khe giữa hai tai (làm mất phom tai chó rừng Anubis thành khối vuông).
  - Không tự ý gắn các chấm/cụm ngọc rời lên trán hay vai nếu không ăn nhập thiết kế gốc; chỉ dùng điểm nhấn gắn chặt vào kết cấu bộ giáp.
- **Đồng bộ mạch tiến hóa T2 ↔ T3:** Khi chỉnh ngôn ngữ thiết kế của Tier 3 (bỏ ngọc, đổi hệ giáp, đổi kiểu cánh/áo choàng), bắt buộc rà soát và đồng bộ lại Tier 2 để bậc `T1 -> T2 -> T3` liền lạc.

---

## 4. Kỷ Luật Tách Nét Giáp, Áo Choàng, Cánh & Vũ Khí (`Anti-Mush`)

### 4.1. Chống bầy nhầy màu trên bộ giáp (`Anti-Mush`)
- Trong diện tích thân chỉ rộng `6–8 px`, **tuyệt đối không xếp nhiều màu sáng nhạt sát nhau** mà thiếu ranh giới tối.
- Luôn dùng màu rãnh tối sâu (chàm đậm, đen obsidian, đỏ rượu, đồng tối) để tách rõ 5 tầng:
  1. Đường cổ phân tách cằm với áo giáp.
  2. Cầu vai vát nổi 2 bên.
  3. Giáp ngực kèm **1 điểm nhấn trung tâm tương phản cao** (huy hiệu Ankh, lõi rồng có viền tối, giáp ngực chữ V).
  4. Đai lưng rõ nét cắt ngang eo.
  5. Giáp hông tách 2 bên khố/tà trước + giáp gối/ống chân.

### 4.2. Áo choàng (`Cape / Mantle`)
- **Bo tròn mềm đỉnh vai:** Phần đầu áo choàng (`y=20..21`) phải thu gọn lượn mềm ngay dưới cầu vai, **cấm để góc vuông 90°** như viên gạch chữ nhật.
- **Ôm sát thân, không khe hở:** Cấm để khoảng trống dọc `1 px` tách rời áo choàng khỏi eo/hông; độ rũ buông tự nhiên theo trọng lực và xòe nhẹ ở gấu viền vàng.

### 4.3. Đôi cánh (`Angel Wings / Dragon Wings`)
- **Đặt đúng khớp bả vai/lưng (`y=18..21`):** Không gắn cánh cao lên đầu/gáy làm rối phom mũ; giữ khoảng không sạch quanh đầu và phía trên đuôi (nếu có).
- **Gốc cánh dính chắc `2–3 px` vào thân:** Tuyệt đối không nối cánh vào vai bằng 1 pixel mảnh rời rạc.
- **Phân biệt rõ cấu trúc cánh theo loài:**
  - *Cánh thiên thần (`Valkyrie`):* Vòm lông trắng mềm, xếp lớp lông bậc thang dịu.
  - *Cánh rồng (`Dragoon`):* Khung xương cánh trên vươn nhọn có vuốt bạc + **mép dưới khoét vòm lõm nhọn kiểu cánh dơi** (tuyệt đối không vẽ viền tối khép kín thành hình chiếc khiên/giọt nước).

### 4.4. Vũ khí (`Weapon Readability`)
- **Đúng chủng loại từ Tier 1:** Cấm tự ý thêm vũ khí thứ 2 (bài học cũ: không cầm 2 kiếm ở `AzureSamurai T2`).
- **Tỷ lệ đặc trưng & độ thẳng trục vũ khí:**
  - Cán vũ khí thẳng (`90°` hoặc chéo `45°`) phải giữ thẳng hàng tuyệt đối không gãy khúc, không để chấm pixel rơi rớt (`stray == 0`).
  - *Kích / Rìu cán dài (`Halberd`):* Mũi giáo nhọn cao + lưỡi rìu trăng khuyết **có khoét rỗng phía trong** (không vẽ đặc thành cục đuốc/chùy).
  - *Thương (`Lance`):* Phải lộ cán dài thẳng `45°` + chắn cánh/hàm vuông góc + mũi thương vót nhọn dần (không vẽ dày đều cả thân lưỡi như đại kiếm).

---

## 5. Kỷ Luật Animation Thực Tế Cho 3 Tier

### 5.1. `IDLE` (`4f @ 5fps`, loop)
- Dùng nhịp thở đầm **`0 -> +1 -> +1 -> 0`** (`F1: 0, F2: +1, F3: +1, F4: 0`), tránh nhịp nhún gắt `0/+1/0/+1`.
- **Khóa cứng tọa độ ngang (`0 px` trượt ngang):** Mắt, thân giáp, tay cầm, chân và cán vũ khí cắm đất tuyệt đối không dịch trái/phải qua 4 frame (tránh lỗi giật ngang thân/chuôi kiếm ở bản cũ `AzureSamurai T3`).
- **Hiệu ứng ánh sáng trong biên lưỡi:** Vệt sáng (`glint`) chạy dọc lưỡi kiếm/kích/thương phải nằm gọn bên trong độ dày sẵn có của lưỡi, không làm phình lưỡi khi phát sáng.
- **Bắt buộc `diff_px == 0` cho `Idle_01`** so với ảnh gốc đã chốt ở Pha 1.
- **Khóa thẳng hàng 2 pixel mắt dọc trên mọi frame động (`Walk`, `Attack`, `Die`):** Hai hàng mắt (`1x2 px`) phải luôn nằm cùng cột `x`, tuyệt đối không lệch nhau `1 px` giữa hàng trên và hàng dưới gây lỗi mặt lác/nhòe.
- **Đồng bộ kiểm tra chéo với Tier 1 (`Cross-Tier Parity`):** Nếu khi dựng Tier 2/3 phát hiện Tier 1 gốc đang có động tác chưa khớp vũ khí (`Attack`) hoặc `Die` lật ngửa thiếu tự nhiên, cần rà soát và cập nhật đồng bộ cả 3 Tier (luôn backup trước khi ghi đè) để trải nghiệm nâng cấp liền mạch trong game.

### 5.2. `ATTACK` (`5f @ 10fps`) — Phải Đúng Công Năng Vũ Khí
| Loại vũ khí | Động tác `Attack` chuẩn | Diễn biến 5 frame |
| --- | --- | --- |
| **Kiếm / Odachi** | Chém vòng cung (`Slash`) | Thu tay → vung cao → chém vòng cung năng lượng → theo đà → thu thế |
| **Kích / Búa cán dài** | **Bổ từ trên xuống (`Overhead Cleave`)** | Nhấc bổng kích (`F1`) → giơ cao quá đầu (`F2`) → bổ vòng cung xuống `y=29` (`F3`) → dư chấn cắm mũi sát đất (`F4`) → dựng lại (`F5`) |
| **Thương dài** | Đâm xuyên (`Pierce Thrust`) | Hạ ngang hông → thu đà tụ năng lượng → lao tới đâm sóng xuyên → thu lực → dựng lại |
| **Quyền trượng phép** | Tụ cầu & bắn chùm (`Soul Beam`) | Nhấc trượng → nâng cao bùng cầu sáng → chĩa ngang bắn chùm tia → dư tia → dựng lại |

### 5.3. Chuyển Động Đập Cánh Thật (`Biomechanical Hinged Wing Flap`)
- **Cấm tịnh tiến cứng cả mảng cánh lên–xuống** như miếng bìa trượt thang máy!
- **Kiến trúc chuẩn (Modular `compose(wing_layer, body_layer)`):** Tách riêng lớp cánh với **khớp bản lề vai cố định (`x=8, y=19..20`)**, xoay đổi góc trục xương cánh đủ **4 pha sinh học**:
  1. **`MID` (`—`):** Cánh dang ngang trung lập (`Idle_01`).
  2. **`DOWN` (`/`):** Trục xương cánh **gập chúi mạnh xuống dưới**, màng ép khí xuống đất (khoảng không phía trên vai trống hẳn).
  3. **`RECOVER` (`^`):** **Khuỷu cánh nhấc lên trước**, màng & chóp cánh kéo trễ gấp gọn phía sau (`follow-through`).
  4. **`UP` (`\`):** Trục xương cánh **vểnh ngược hẳn lên cao**, cánh bung rộng phía trên vai (khoảng không dưới lưng trống hẳn) trước khi vỗ xuống lại `MID`.
- Đồng bộ nhịp đập cánh cho cả `IDLE`, `WALK` và `ATTACK` (vểnh cánh cao khi tụ lực `F2` → vỗ ép mạnh xuống khi tung đòn `F3`).

### 5.4. `DIE` (`4f @ 10fps`) — Ngã Quỵ Tự Nhiên, Cấm Lật Ngửa
- Luôn ưu tiên dáng ngã tự nhiên có trọng lượng: **Choáng lùi (`F1`) → Khuỵu gối gục đầu (`F2`) → Đổ sấp/nghiêng về trước, áo choàng/cánh phủ tự nhiên (`F3`) → Nằm phẳng nhắm/tắt mắt tại `y = 29` cạnh vũ khí (`F4`)**.
- **Cấm kiểu lật ngửa đá chân lên trời** (đã sửa đồng bộ cho cả `AegisValkyrie T1` và `AnubisGuard T1`).

---

## 6. Quy Trình Thi Công & Kiểm Định Bắt Buộc

1. **Pha 1 — Cổng duyệt tĩnh `Idle_01` (`Idle-First Gate`):**
   - Chỉ dựng `Idle_01` cho Tier 2 & Tier 3 + xuất **1 ảnh so sánh duy nhất** (`6x` và `1x`) đặt cạnh Tier 1 gốc và 1–2 Tier 3 chuẩn đã hoàn thiện.
   - Tuyệt đối không sinh trước 17 frame animation khi dáng gốc chưa được chốt.
2. **Tự kiểm duyệt 4 điểm trước khi gửi (`Pre-Reply Self-Audit`):**
   - Đọc trực tiếp ảnh preview vừa xuất để soi: (1) thẳng trục cột sống & không méo đầu; (2) rõ mặt, đúng bản sắc class/loài; (3) khớp nối cánh/áo choàng/tay cầm liền mạch, giáp tách nét rõ; (4) đọc sắc ở `1x` và đạt `audit_frame` (`clip=0, comps=1, stray=0, forb=0, y_max=29`). Có lỗi phải tự sửa ngay trong lượt.
3. **Pha 2 — Đóng gói & An toàn dữ liệu:**
   - **Backup trước khi ghi đè** bất kỳ pack nào đang tồn tại.
   - Dùng **Reverse Sync** giữ nguyên các strip không sửa trực tiếp từ đĩa.
   - Với `shift_grid(dx=±1)` trên các sprite rộng chạm `x=1` hoặc `x=30` (như `AzureDragoon T3`), luôn kiểm tra `clip == 0` để tránh tràn biên `x=0` hoặc `x=31`.
   - Đủ bộ đầu ra cho mỗi Tier: `idle/walk/attack/die_strip.png`, `full_strip.png`, `spritesheet.png`, `2 separate_parts`, `<folder>_metadata.json`, `preview_<folder>_4x.png`.

---

## 7. Benchmark Tham Chiếu Đã Hoàn Thiện

| Nhân vật | Tier 1 | Tier 2 | Tier 3 | Mốc silhouette đặc trưng |
| --- | --- | --- | --- | --- |
| **Azure Samurai** | [azure_samurai](azure_samurai/preview_azure_samurai_4x.png) | [azure_samurai_t2](azure_samurai_t2/preview_azure_samurai_t2_4x.png) | [azure_samurai_t3](azure_samurai_t3/preview_azure_samurai_t3_4x.png) | Kabuto sừng vàng + bờm trắng + Odachi |
| **Aegis Valkyrie** | [aegis_valkyrie](aegis_valkyrie/preview_aegis_valkyrie_4x.png) | [aegis_valkyrie_t2](aegis_valkyrie_t2/preview_aegis_valkyrie_t2_4x.png) | [aegis_valkyrie_t3](aegis_valkyrie_t3/preview_aegis_valkyrie_t3_4x.png) | Hào quang + cánh thiên thần + Kích bổ trên xuống |
| **Anubis Guard** | [anubis_guard](anubis_guard/preview_anubis_guard_4x.png) | [anubis_guard_t2](anubis_guard_t2/preview_anubis_guard_t2_4x.png) | [anubis_guard_t3](anubis_guard_t3/preview_anubis_guard_t3_4x.png) | Tai chó rừng thoáng + Nemes + giáp Lapis-vàng + Soul Scepter |
| **Azure Dragoon** | [azure_dragoon](azure_dragoon/preview_azure_dragoon_4x.png) | [azure_dragoon_t2](azure_dragoon_t2/preview_azure_dragoon_t2_4x.png) | [azure_dragoon_t3](azure_dragoon_t3/preview_azure_dragoon_t3_4x.png) | Mũ rồng sừng ngược + cánh rồng đập bản lề vai + đuôi rồng S + Đại Thương |
