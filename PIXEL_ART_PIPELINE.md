# Quy Trình Tạo Sprite & Animation Pixel Art (Chuẩn Outlineless 32x32)

Tài liệu này đúc kết toàn bộ tiêu chuẩn kỹ thuật, thẩm mỹ, cấu trúc tệp và quy trình phối hợp giữa **script sinh ảnh (Python)** và **trình chỉnh sửa/kiểm định (`sprite-studio`)** đang áp dụng cho bộ asset trong dự án `d:\AssetGame123`.

---

## 1. Tiêu chuẩn kỹ thuật & Phong cách cốt lõi

| Thông số | Quy chuẩn bắt buộc | Ghi chú áp dụng |
| :--- | :--- | :--- |
| Kích thước ô lưới (`cell_size_px`) | `32x32` px (cỡ tiêu chuẩn), `48x48` px (cỡ nặng) | `sprite-studio` nhận diện tự động qua `getGridSpec` trong [pixelAudit.js](file:///d:/AssetGame123/sprite-studio/src/utils/pixelAudit.js) |
| Mốc mặt đất (`ground_y`) | `y = 29` (cho ô `32x32`), `y = 44` (cho ô `48x48`) | Đế giày/bàn chân chạm đúng dòng `29` trong `Idle`, `Walk`, `Attack` |
| Biên an toàn (`clip`) | `clip = 0` | Giữ toàn bộ pixel trong `1 <= x, y < cellSize - 1` (tránh cắt nét hoặc lem frame bên cạnh trong Unity) |
| Liên thông khối (`comps`, `stray`) | `comps = 1`, `stray = 0` | Mọi bộ phận (đầu, thân, tay, vũ khí đang cầm) phải nối liền theo liên thông 8 hướng; không có cụm `<= 2px` tách rời |
| Tỉ lệ hiển thị | `recommended_scale = 6` (`1x` trên canvas 180p → `6x` ở 1080p) | Chiều cao nhân vật `Idle`: bản gọn `11–15 px` hoặc chuẩn **Hero-Scale `17–20 px`** (`y = 10..29` đến `13..29`) |
| Phong cách nét & màu | Outlineless, hue-shifted | Không dùng viền đen cứng `#000000` và không dùng trắng thuần `#FFFFFF`; bóng tối lệch sắc độ (xám tím/nâu/lục đậm), khoảng `7–19` màu/nhân vật |
| Hướng mặc định | Quay phải (`Right-facing`), góc nhìn `3/4` | Thấy đủ 2 mắt `1x2` đặt lệch về phía phải để tạo chiều sâu khối |

### Bảng màu chuẩn tham chiếu (Hue-Shifted Tokens)
- **Da người & mắt:** `SKIN_HUMAN = (224, 162, 150)`, `SKIN_HUMAN_SH = (180, 125, 123)`, `EYES = (36, 38, 66)` hoặc `(42, 38, 66)`.
- **Kim loại thép & vàng:** `STEEL_BRIGHT = (212, 220, 242)`, `STEEL_MID = (132, 142, 174)`, `STEEL_DARK = (62, 68, 96)`, `GOLD = (242, 206, 92)`, `GOLD_SH = (176, 130, 48)`.
- **Gỗ, da thuộc & giày:** `WOOD = (152, 106, 68)`, `WOOD_SH = (98, 66, 42)`, `LEATHER = (122, 82, 54)`, `LEATHER_SH = (76, 48, 34)`, `BOOT_DARK = (46, 38, 44)`.

---

## 2. Nguyên tắc thiết kế Silhouette & Vũ khí

1. **Tách rõ khối 1x và Grayscale:** Tránh nhồi chi tiết thừa (ví dụ thân trượng/cán gỗ để trơn không vẽ sọc rằn ngang; loại bỏ pixel trang trí gây bệt khối ở tỉ lệ `1x`).
2. **Đúng công năng vật lý của vũ khí:**
   - **Cung (Bow):** Khi nhân vật quay phải, cánh cung gỗ uốn cong `)` hướng về phía trước bên phải cùng tay cầm; dây cung thẳng `|` nằm bên trái sát ngực/tay cầm. Khi kéo căng (`Full Draw`), dây gập góc `<` lùi về phía má; khi thả (`Release`), dây bật thẳng trở lại.
   - **Vũ khí cận chiến (Kiếm, Đại kiếm, Kiếm liễu, Chĩa):** Tay cầm phải bám sát chuôi/cán để giữ `comps = 1`. Không vung đao/kiếm quá cao che mất vùng đầu nếu dáng đánh thường không yêu cầu; giữ mũi vũ khí trong giới hạn `x <= 30`.
3. **Đội mũ / Tóc / Phụ kiện đặc trưng chủng loài:** Mũ bảo hộ ưu tiên dáng mở `3/4` để giữ rõ khuôn mặt và cặp mắt `1x2`; các chủng loài khác (Elf tai nhọn + băng đô, Catfolk tai mèo + đuôi sọc, Dragonborn mõm sừng...) cần đọc ra ngay từ silhouette không cần đọc chữ.

---

## 3. Quy chuẩn 4 dải Animation (17 Frame / Nhân vật)

| Hành động | Row | Số frame | FPS | Loop | Nhịp chuyển động tiêu chuẩn |
| :--- | :---: | :---: | :---: | :---: | :--- |
| `idle` | `0` | `4` | `5` | `true` | `F1`: dáng gốc chuẩn → `F2`: thở hạ thân trên `upper_dy=1` (chân vẫn dính `Ground Y=29`) → `F3`: trở về `0` kèm lóe sáng vũ khí / rung nhẹ đuôi hoặc tóc → `F4`: hạ `upper_dy=1` lặp mượt |
| `walk` | `1` | `4` | `6` | `true` | `F1`: sải bước A (`whole_dy=0`) → `F2`: bước lướt nâng hông `whole_dy=-1` (nối pixel eo-chân tránh khe rỗng 1px, 1 chân trụ ở `y=29`) → `F3`: sải bước B (`whole_dy=0`) → `F4`: bước lướt đối xứng (`whole_dy=-1`) |
| `attack` | `2` | `5` | `10` | `false` | `F1`: thu thế / lắp đạn (`windup`/`coil`/`nock`) → `F2`: lấy đà / kéo căng cực đại → `F3`: tung đòn đỉnh (`thrust`/`slash`/`release` + bước chùng `lunge`) → `F4`: hậu lực / hồi thế → `F5`: quay về `Idle_01` |
| `die` | `3` | `4` | `10` | `false` | `F1`: choáng giật lùi → `F2`: nghiêng đổ `~38deg` (`NEAREST` + vũ khí rơi chạm mép thân) → `F3`: ngã ngang `90deg` tại `Ground Y - 1` kèm bụi đất → `F4`: nằm yên hoàn chỉnh tại `Ground Y=29` |

---

## 4. Cấu trúc Thư mục & Định dạng Xuất Asset

Mỗi nhân vật hoàn chỉnh lưu thành 1 gói riêng (ví dụ `warrior/`, `peasant/`, `high_elf_archer/`, `catfolk_duelist/`, `frost_mage/`):

- **4 dải strip rời (nguồn chuẩn chỉnh sửa trong Sprite Studio):**
  - `<Prefix>_idle_strip.png` (`128x32`)
  - `<Prefix>_walk_strip.png` (`128x32`)
  - `<Prefix>_attack_strip.png` (`160x32`)
  - `<Prefix>_die_strip.png` (`128x32`)
- **2 bản tổng hợp dùng trực tiếp trong game engine:**
  - `<Prefix>_full_strip.png` (`544x32` — `17` frame nối ngang liên tiếp)
  - `<Prefix>_spritesheet.png` (`160x128` — `4` hàng x `5` cột)
- **Tài nguyên tách rời (`32x32`):**
  - `<Prefix>_<weapon>.png` (vũ khí đặt `Ground Y=29`)
  - `<Prefix>_<projectile>.png` (đạn/mũi tên nếu là nhân vật tầm xa)
- **Metadata & Preview QA:**
  - `<slug>_metadata.json`: lưu thông số `cell_size_px`, `ground_y`, `recommended_scale`, `animations`, `separate_parts`
  - `preview_<slug>_4x.png`: **duy nhất 1 ảnh PNG tổng hợp** (đội hình `6x` trên tile đất tham chiếu + 4 hàng animation `4x` + ô vũ khí tách rời). Không xuất `.gif` hay nhiều ảnh preview lẻ để giảm chi phí token khi kiểm tra.

---

## 5. Quy trình Thực thi 5 Bước (End-to-End Pipeline)

### Bước 1: Cổng Duyệt `Idle_01` Trước Khi Làm Animation (`Idle-First Gate`)
- **Áp dụng cho cả tạo lẻ 1 nhân vật lẫn dựng Roster mới:** Khi tạo mới hoặc thiết kế lại tạo hình (mặt, loài, góc `3/4`, trang phục, vũ khí, tỷ lệ thân), **tuyệt đối không sinh ngay 17 frame**. Chỉ dựng `Idle_01` (+ vũ khí tĩnh) ở `32x32`, ghép vào **1 ảnh preview gọn** (`BEFORE vs AFTER` ở `1x` + `4x/6x` hoặc bảng [preview_fantasy_roster_20.png](file:///d:/AssetGame123/fantasy_roster_20/preview_fantasy_roster_20.png)).
- Tự kiểm tra bằng mắt đủ 4 tiêu chí (góc `3/4` cân đối, mặt/loài rõ không bị áo khăn che, tay cầm vũ khí tự nhiên, tách khối rõ ở `1x`), sửa hết lỗi ngay trong lượt rồi trình người dùng chốt.
- Chỉ những mẫu `Idle_01` đã được người dùng duyệt mới bước sang giai đoạn dựng đầy đủ 17 frame animation (`Idle`, `Walk`, `Attack`, `Die`).

### Bước 2: Sinh Asset bằng Script Lưới ASCII (Python + Pillow + NumPy)
- Định nghĩa nhân vật dưới dạng lưới ASCII phân lớp (chân → thân/áo → đầu/tóc → tay + vũ khí) để dễ dịch chuyển `ox`, `upper_dy`, `whole_dy` giữa các frame mà không sai màu hoặc lệch pixel nền.
- Dùng phép xoay `Image.Resampling.NEAREST` cho chuỗi `Die`; gom các hàm xuất strip, dựng sheet, dựng ảnh preview và audit vào helper dùng chung.

### Bước 3: Kiểm tra Tự động (Pixel Audit Script) & Duyệt Thị giác Gọn Token
- Bắt buộc chạy script kiểm định trên **tất cả 17 frame** sau mỗi lần sửa:
  - `clip == 0`
  - `stray == 0`
  - `comps == 1`
  - `y_max == 29` đối với `Idle` / `Walk` / `Attack` / `Die_04`
- Đọc duy nhất file `preview_<slug>_4x.png` để kiểm tra tỉ lệ khi đứng cạnh đội hình chuẩn (`Warrior`, `Peasant`, `High Elf Archer`, `Catfolk Duelist`), tránh đọc lặp nhiều ảnh đơn lẻ.

### Bước 4: Tinh chỉnh Pixel Thủ công trên `Sprite Studio`
- Khởi chạy `sprite-studio` tại `d:\AssetGame123\sprite-studio` (`npm run dev`).
- Mở tab **Kiểm tra QA** để kiểm tra độ tương phản Grayscale và điểm rác/cảnh báo; chuyển sang tab **Animation** (5/6/8/10/12 FPS + bật **Onion**) để phát hiện giật chân hoặc đứt nhịp chiêu thức.
- Dùng trực tiếp các công cụ **Brush (`B`)**, **Eraser (`E`)**, **Eyedropper (`I` / chuột phải)**, **Pixel Select (`P`)** chỉnh pixel ngay trên các dải `*_idle_strip.png`, `*_walk_strip.png`, `*_attack_strip.png`, `*_die_strip.png` rồi nhấn **Lưu PNG (`Ctrl+S`)**.
- Quy tắc nội bộ trong `sprite-studio`: luôn đọc raw RGBA qua `/api/raw-png` hoặc cache `imageData` (tránh lặp `getImageData` trên Canvas2D) và chặn vẽ khi chỉ di chuột (`(e.buttons & 1) === 0`).

### Bước 5: Đồng bộ Ngược (Reverse Sync Sau Chỉnh Tay)
- Sau khi hoàn tất chỉnh tay trên 4 file strip (`idle`, `walk`, `attack`, `die`), coi **4 file strip trên đĩa là nguồn chuẩn duy nhất (Single Source of Truth)** — tuyệt đối không chạy đè generator cũ làm mất nét vừa sửa.
- Chạy script đồng bộ ngược từ 4 file strip trên đĩa (theo mẫu `sync_high_elf_from_strips.py`):
  1. Tái tạo `<Prefix>_full_strip.png` (`17` frame) và `<Prefix>_spritesheet.png` (`4x5`).
  2. Cập nhật tài nguyên tách rời (`<Prefix>_<weapon>.png`) và ảnh mẫu gốc tương ứng trong `fantasy_roster_20/` (xác minh `diff_px == 0` giữa bản roster và `Idle_01`).
  3. Cập nhật lại `preview_<slug>_4x.png` (và ô đối chiếu tỉ lệ trên các preview liên quan) rồi chạy audit lần cuối xác nhận `ALL_OK = True`.

---

## 6. Kinh nghiệm thực chiến & Bẫy thẩm mỹ cần tránh

### 6.1. Dựng Dáng Thẳng, Khóa Trục & Mũ Trùm Tối
1. **Khóa trục cột sống (`Center Spine Axis`) trước khi vẽ tà áo hay vũ khí:** Đầu, cổ, thân và tâm gấu áo phải nằm thẳng hàng trên cùng một trục dọc (ví dụ `x = 14..15`, khớp tâm bóng đổ sân khấu `cx=90` khi phóng `6x`). Đặt đầu/mũ trùm lệch phải `2–3 px` so với gấu áo đáy sẽ làm toàn thân trông như đang khom hoặc nghiêng chéo.
2. **Sạch khối thay cho nhiễu hạt (`Dirty Dithering`):** Trên áo choàng tối màu ở độ phân giải `32x32`, tuyệt đối tránh chấm lốm đốm đen-xám dày đặc vì ở tỉ lệ `1x` sẽ bị bệt giống đống than/đá. Chia vải bằng **2–3 mảng màu phẳng theo nếp gấp dọc** cho độ sắc nét cao hơn hẳn.
3. **Bí quyết mũ trùm u ám (`Hooded Wraith`) không bị "ngây thơ":** Phơi nguyên mặt sáng kèm mắt tròn `2x2` trong mũ trùm khiến nhân vật giống cú mèo/người ngoài hành tinh. Hãy kéo chóp mũ nhọn rủ về phía sau (`2–3 px` tách khoảng không với vũ khí sau lưng), phủ bóng tối sâu dưới mái mũ gờ trước và chỉ để lộ **2 đốm mắt `1x1` phát sáng** từ hốc tối.

### 6.2. Thiết kế Nhân vật Bay Lơ lửng Không Chân (`Floating / Legless Silhouette`)
- **Tránh tạo "chân giả" ở đáy áo:** Chia đáy áo choàng thành 2 vạt chéo rẽ đôi hoặc đặt 3 khối đen thẳng hàng tại `y = 29` khiến mắt người xem tự động nhận diện là 2–3 cái chân đứng.
- **Kỹ thuật tạo cảm giác đang bay:** Nâng phần gấu áo rách lên cao khoảng `y = 25..26` (`3–4 px` cách mặt đất) để lộ rõ khoảng không bên dưới ngực/eo, sau đó chỉ kéo **1 chóp đuôi tà áo hoặc luồng linh khí mảnh (`1–2 px`) lệch nhẹ về phía sau chạm `Ground Y = 29`** ngay phía trên bóng đổ. Cách này vừa đạt `y_max == 29` và `comps == 1`, vừa tạo trọng tâm lơ lửng rõ rệt ở cả `1x` lẫn `5x`.

### 6.3. Tách Tương Phản Vũ Khí Bắt Chéo Qua Áo Tối
- Nếu đổi cán vũ khí sang chất liệu kim loại sẫm/thép tối (`STEEL_DARK`) để đồng bộ tông lạnh và vác chéo qua áo choàng đen/tím than, cán rất dễ bị nuốt chửng ở `1x`.
- **Giải pháp tách nền theo ngữ cảnh:** Giữ tông thép tối ở các đoạn nhô ra nền đất sáng (sau gáy và dưới hông), còn đoạn băng chéo trước ngực áo tối dùng **tông thép bắt sáng (`128, 142, 178`)** trên đường chéo `45deg` liên tục (`dx = +1, dy = +1`) để giữ trọn một đường thẳng sắc lẹm trên cả hai vùng sáng–tối.

### 6.4. Mượt Hóa Chuyển Động Thứ Cấp & Kể Chuyện Trong Animation
- **Áo choàng / khăn quàng phải chuyển động lệch pha (`Out-of-Phase Wave`):** Trong `Idle` và `Walk`, khi thân nhấc lên `-1 px`, chóp tà áo hoặc khăn phải kéo dãn hoặc lượn ngược nhẹ ở nhịp tiếp theo; tránh dịch nguyên khối cùng `dy` gây cảm giác cứng như gỗ.
- **Nhịp nhấp nhô `Idle` hình sin cho nhân vật bay:** Dùng biên độ `0 -> -1 -> 0 -> +1 px` kèm ánh thép lướt dọc lưỡi vũ khí và co giãn đuôi tà áo chạm `y = 29`, tạo nhịp thở lơ lửng tự nhiên hơn chu kỳ 2 bước `0 -> -1`.
- **Tận dụng khoảng không phía trên (`y = 2..9`) khi ra đòn:** Đừng giữ vũ khí dính cứng một góc trong `Attack`; đưa `Atk_01..02` vung cao quá đầu (`y >= 2`), bung dải vệt chém sáng (`8-connected`) chạm tới `x <= 29` ở `Atk_03` rồi thu thấp ở `Atk_04`, vừa tạo lực chém mạnh vừa giữ chặt `clip = 0` và `comps = 1`.
- **Ưu tiên vẽ ASCII thủ công cho `Die` ở các nhân vật mảnh/nhiều chi tiết:** Phép xoay `NEAREST` có thể làm vỡ pixel `1px` của mắt, chóp mũ nhọn, đuôi tà bay hoặc tách rời vũ khí khỏi thân. Vẽ trực tiếp 4 keyframe `Die` bằng lưới ASCII vừa đảm bảo `comps = 1`, vừa kể được mạch biến chuyển rõ ràng (mắt tắt dần → ngã trượt vũ khí → chạm đất → tắt hẳn linh hồn thành mũ rỗng và thép xỉn màu).

### 6.5. Chốt Concept 1x/5x Trước & Giữ `diff_px == 0` Tuyệt Đối
- Luôn duyệt xong toàn bộ phom dáng, tỉ lệ, chiều cao và thế cầm vũ khí ở **1x + 5x** trên bảng concept ([preview_fantasy_roster_20.png](file:///d:/AssetGame123/fantasy_roster_20/preview_fantasy_roster_20.png)) rồi mới viết script sinh 17 frame animation, tránh phải sửa đi sửa lại hàng loạt frame trung gian.
- Mọi script sinh bộ animation đều nên chèn bước kiểm định `assert diff_px == 0` so với ảnh gốc trong `fantasy_roster_20/` để đảm bảo `Idle_01` khớp 100% thiết kế đã duyệt.

---

## 7. Quy Chuẩn Chuyển Đổi & Dựng Sprite Legacy Classic Core (Xem thêm [AGENTS.md](file:///d:/AssetGame123/AGENTS.md))

Các nguyên tắc này được đúc kết thực tế từ quá trình chuyển đổi **Dragonkin Trio** và **Furry Squad** về đồng bộ với đội hình gốc (`Warrior`, `FrostMage`, `AzureSamurai`, `Peasant`):

1. **Ngưỡng tỷ lệ theo thể trạng (`Classic Core Scale Budget`):**
   - Duy trì `h = 17–18 px` (tối đa `19 px` tính cả sừng/gạc), mật độ **`115–153 px`**. Các nhân vật mảnh/pháp sư/á nhân giữ ở `120–135 px`; các tộc thú nhân vạm vỡ hoặc mặc áo choàng nhiều tầng giữ ở **`130–150 px`** (tương xứng `AzureSamurai 146 px`, `Warrior 153 px`) thay vì ép nhỏ quá mức gây mất khối loài.
2. **Khóa trục thẳng & Kỷ luật chân `FootW = 4`:**
   - Tâm đôi chân (`c = 7, 10` ↔ `x = 10, 13`, tâm `8.5`) phải là trục dọc chuẩn cho hông, thắt lưng, ngực và đầu; tránh để đầu ngả sau trong khi thân và tay cầm lệch về trước.
   - Kéo áo giáp, tassets, hakama hoặc váy xuống tới **`y = 25..26`**, chỉ để hở `3–4 hàng` ống chân/giày thẳng (`y = 26/27..29`, khoảng cách giữa hai chân `2 px` tạo `FootW = 4`), loại bỏ triệt để chân que `1 px` dài `5–6 hàng` hoặc chân cong vòng kiềng.
   - Váy ngắn phải loe chữ A dần về đáy (`6 -> 7 -> 8 px` tại `y = 24..27`), tránh phình tròn ở giữa rồi co hẹp ở gấu.
3. **Bảo toàn Silhouette Loài & Chống Ảo Giác Hình Học:**
   - Không rập khuôn mặt hộp `6–7 px` + mắt `1x2` của người lên toàn bộ thú nhân:
     - **Báo (`OnyxPanther`):** Giữ đầu tròn, mắt ngang trên **hàm bạc sáng rộng**, khăn đỏ dày, vệt bạc trước ngực và đai lưng ngọc bích.
     - **Gấu (`RunicBear`):** Đặt **tai tròn ra 2 mép ngoài**, băng đô rộng, mắt tách xa, **mũi đen rộng `2 px` trên khối hàm xám tròn** và vai lông rộng.
     - **Lửng (`BadgerRogue`):** Dùng phân tầng ngang (**chỏm trắng dẹt → mặt nạ mắt tối → viền má trắng → áo giáp da nâu đúng gốc**), tránh mặt trắng kéo dài gây ảo giác đầu lâu và tránh tự thêm khăn cổ sai màu gốc.
     - **Hươu (`StagPriest`):** Giữ **mõm trắng góc `3/4` nhô phải kèm chóp mũi đen**, gạc vươn nhánh rõ, cầu vai vàng và áo choàng mở vạt.
4. **Khóa chuyển động & Xác minh A/B trước khi xuất:**
   - Khi tạo nhịp thở `Idle_02/04`, giữ cố định trục tọa độ ngang của thắt lưng/hông; nối liền mối đuôi và tay cầm vũ khí.
   - Luôn backup full strip gốc trước khi ghi đè, xuất bảng so sánh `BEFORE` vs `AFTER` cùng đội hình chuẩn ở `1x` và `4x/6x` để rà soát cảm quan trước khi chuyển tiếp cụm tiếp theo.
