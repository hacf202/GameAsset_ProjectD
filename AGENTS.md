---
description: Quy chuẩn bắt buộc khi thiết kế, chuyển đổi và kiểm định sprite pixel art 32x32 chuẩn Legacy Classic Core trong dự án AssetGame123.
---
# AssetGame123 — Pixel Art Sprite & Classic Core Rules

Khi tạo mới, chỉnh sửa hoặc chuyển đổi sprite pixel art trong workspace này, BẮT BUỘC tuân thủ toàn bộ các quy tắc kỹ thuật và thẩm mỹ dưới đây (chi tiết bổ sung xem tại [PIXEL_ART_PIPELINE.md](PIXEL_ART_PIPELINE.md); quy chuẩn riêng cho hệ nâng cấp 3 Tier xem tại [TIER_EVOLUTION_GUIDE.md](TIER_EVOLUTION_GUIDE.md)).

## 1. Thông Số Khung Lưới & Kiểm Định Tự Động
- **Ô lưới & Mốc đất:** `32x32 px` (`cell_size_px = [32, 32]`), `Ground Y = 29` (mọi frame `Idle`, `Walk`, `Attack`, `Die_04` phải có `y_max == 29`).
- **Biên & Liên thông (`audit_frame`):** Bắt buộc `clip == 0` (`1 <= x, y <= 30`), `comps == 1` (liên thông 8 hướng), `stray == 0`.
- **Màu sắc:** Outlineless hue-shifted; **cấm dùng đen thuần `(0,0,0)` và trắng thuần `(255,255,255)`**.
- **Đủ bộ tài nguyên (khi hoàn tất Pha 2 đóng gói pack):** `4` strip (`idle` 4f @ 5fps, `walk` 4f @ 6fps, `attack` 5f @ 10fps, `die` 4f @ 10fps), `full_strip` (`544x32`), `spritesheet` (`160x128`), `separate_parts` (`32x32, groundY=29`), `<folder>_metadata.json`, và duy nhất 1 ảnh `preview_<folder>_4x.png` (không áp dụng ở Pha 1 khi đang duyệt dáng `Idle_01`).

## 2. Tỷ Lệ Chuẩn Classic Core (`Warrior / FrostMage / AzureSamurai` Scale)
- **Chiều cao & Mật độ pixel:**
  - Chiều cao `Idle`: **`h = 17–18 px`** (`y = 12..29`; ngoại lệ tối đa `19 px` chỉ cho phần sừng/gạc/mũ vươn cao như `StagPriest` với đầu–thân vẫn `17 px`).
  - Mật độ pixel thân: **`115–153 px`** tùy thể trạng (`115–135 px` cho dạng mảnh/pháp sư/đấu sĩ; `135–153 px` cho chiến binh giáp nặng, gấu vạm vỡ hoặc áo choàng nhiều tầng). **Không bóp các tộc to/thú nhân xuống dưới ngưỡng nhận diện** (`~110 px`) làm biến dạng thành khối hộp mảnh.
- **Trục cột sống thẳng hàng (`Plumb Center Axis`):** Tâm đôi chân (`c = 7, 10` ↔ `x = 10, 13`, tâm `8.5`) phải thẳng đứng xuyên suốt **hông/thắt lưng → ngực → đầu/mặt → đỉnh đầu/tai**. Cấm lệch đầu ra sau và đẩy thân ra trước.
- **Kỷ luật chân thẳng `FootW = 4`:**
  - Kéo gấu áo giáp, tassets, quần hakama hoặc váy xuống **`y = 25..26`**, chỉ để lộ **`3–4 hàng` ống chân/giày thẳng đứng (`y = 26/27..29`)** với khoảng hở giữa 2 chân đúng **`2 px`** (`..x..x..`, `FootW = 4`).
  - **Cấm lỗi chân que/vòng kiềng:** Không vẽ chân mảnh `1 px` dài `5–6 hàng`, không mở háng `FootW = 6+`, không bẻ đầu gối gấp khúc ở `Idle`.
  - **Váy chữ A:** Mở rộng dần từ eo xuống gấu (`6 -> 7 -> 8 px` tại `y = 24..27`); tránh phình tròn ở giữa rồi bóp lại ở đáy.
- **Góc nhìn `3/4` & Tay cầm vũ khí tự nhiên:**
  - Khuôn mặt, ngực và hông phải xoay rõ góc `3/4` hướng phải (hai mắt đặt lệch phải, phân tách độ sâu vai sau – vai trước), thân trên và thân dưới cân đối; cấm vẽ mặt/thân nhìn thẳng chính diện đơ cứng.
  - Cánh tay phải tách màu rõ khỏi thân áo, có khớp vai – khuỷu – bàn tay tự nhiên và nắm đúng chuôi/trọng tâm vũ khí; cấm dán bệt tay vào áo hoặc chĩa ngang vũ khí cứng đơ.

## 3. Bảo Toàn Nhận Diện Loài & Thiết Kế Gốc (`Species-Faithful Design`)
- **Chống che khuất khuôn mặt (`Anti-Occlusion`):** Áo choàng, mũ trùm, cổ áo cao hoặc khăn quàng tuyệt đối không được che lấp mắt, hàm/mõm hoặc tai đặc trưng gây mất nhận diện loài.
- **Không ép phi nhân/thú nhân vào mặt hộp người:** Mặt gọn `6–7 px` + mắt dọc `1x2` chuẩn cho người/á nhân (`Dragonkin`) và một số loài tai vểnh (`Catfolk`), nhưng không được bóp mất cấu trúc mõm, hướng nhìn và tai của từng loài:
  - **Báo (`Panther`):** Hộp sọ tròn gọn, **tai tròn thấp đặt rộng hai bên đỉnh đầu**, mắt xếch sắc đặt ngang trên **đệm hàm/mõm ngắn tù rộng ngang** (cấm kéo mõm nhọn tam giác hay để áo choàng che tai gây giống cáo; cấm đẩy mõm hộp dài nhô ra trước gây giống chó); giữ đủ khăn đỏ dày dưới cằm, vệt bạc ngực và đai lưng ngọc bích.
  - **Gấu (`Bear`):** Tai tròn đặt ra **2 mép ngoài đầu**, băng đô ngang rõ, mắt tách rộng, **mũi đen rộng `2 px` nằm giữa khối hàm xám tròn**, vai lông rộng. Tránh đầu cột hẹp khiến giống robot/đầu lâu.
  - **Lửng (`Badger`):** Chỏm lông trắng dẹt trên đỉnh, **dải mặt nạ tối ngang mắt**, **vệt má/hàm trắng tách cổ** và **áo giáp da đúng màu gốc** (cấm tự ý thêm khăn cổ hay kéo mặt trắng dọc tạo ảo giác đầu lâu).
  - **Hươu (`Stag`):** Gạc vươn nhánh rõ, **mõm trắng góc `3/4` nhô sang phải `1–2 px` có chóp mũi đen**, cầu vai vàng và tà áo choàng mở vạt. Tránh ép thành trụ nâu phẳng.
  - **Tinh linh bay (`Floating Spirit`):** Gấu áo/tà nâng cao `y = 24..26`, chỉ kéo `1` chóp linh khí hoặc vạt đuôi mảnh chạm `y = 29` lệch nhẹ ra sau để không tạo ảo giác 2–3 chân giả.
- **Không chế màu/cắt chi tiết gốc:** Khi chuyển đổi phong cách, giữ nguyên toàn bộ color-blocking cốt lõi của thiết kế gốc; chỉ tinh giản chi tiết rườm rà ở cấp `1 px`.

## 4. Kỷ Luật Animation, Backup & Quy Trình Sửa Dần
- **Khóa chi tiết trung tâm khi thở (`Idle`):** Khi hạ thân `+1 px` ở `Idle_02/04`, thắt lưng/hông/tâm mặt tuyệt đối không trượt ngang sang cột khác; mọi mối nối đuôi, tà áo, tay cầm vũ khí phải giữ liền 8 hướng.
- **Backup an toàn & Xác minh từng cụm:** Trước khi ghi đè pack có sẵn, bắt buộc lưu snapshot đủ 4 dải gốc (`idle`, `walk`, `attack`, `die`) + metadata/parts sang backup trước khi xuất.
- **Duyệt thị giác A/B bắt buộc:** Mỗi đợt chuyển đổi hoặc pack mới phải xuất bảng `BEFORE` vs `AFTER` (hoặc `1x` + `4x/6x` cạnh đội hình chuẩn `Warrior`, `FrostMage`, `AzureSamurai`, `Peasant`) và kiểm tra trực tiếp bằng mắt hình ảnh kết quả trước khi coi là hoàn tất.
- **Tái sử dụng helper chung:** Import và tái sử dụng các module sẵn có (`classic_pack_lib.py`, `hero_pack_lib.py`, `spirit_pack_utils.py`) thay vì lặp lại mã `audit_frame`, render preview hoặc đóng gói strip.
- **Tôn trọng bản sửa tay (`Reverse Sync Priority`):** Khi người dùng tự cập nhật bất kỳ file `*_strip.png` nào trên đĩa, coi file strip đó là nguồn chuẩn duy nhất (`Single Source of Truth`); chỉ chạy đồng bộ ngược sang `full_strip`, `spritesheet`, `preview` và tuyệt đối không chạy đè generator cũ làm mất nét vừa sửa.

## 5. Quy Trình 2 Pha Chống Đốt Token (`Token-Lean Sprite Workflow`)
- **Pha 1 — Cổng duyệt tĩnh `Idle_01` bắt buộc (`Idle-First Gate`):**
  - Khi **tạo mới nhân vật** hoặc **cải tổ tạo hình** (sửa mặt/nhận diện loài, đổi góc nhìn, đổi trang phục, đổi loại vũ khí, chỉnh tỷ lệ thân): **NGHIÊM CẤM** code hoặc xuất ngay 17 frame (`Walk`, `Attack`, `Die`).
  - Chỉ dựng duy nhất khung `Idle_01` (kèm vũ khí tĩnh nếu đổi vũ khí), kiểm tra `audit_frame`, xuất **1 ảnh preview gọn** (`BEFORE vs AFTER` ở `1x` và `4x/6x` cạnh 1–2 mẫu chuẩn) và **dừng lại chờ người dùng chốt tạo hình**.
- **Pha 2 — Triển khai `17 Frame` & Đóng gói:**
  - Chỉ sau khi người dùng xác nhận duyệt `Idle_01` (hoặc yêu cầu rõ *"làm luôn full bộ"* ngay trong lệnh), mới sinh tiếp `Idle_02..04`, `Walk`, `Attack`, `Die` và xuất đủ bộ tài nguyên tại Mục 1.
  - **Lối tắt sửa nhỏ (`Fast-Track`):** Với yêu cầu sửa cục bộ rất nhỏ đã chốt dáng (ví dụ chỉnh `1–2 px` mắt, đổi nhẹ mã màu) hoặc đồng bộ lại file strip người dùng vừa sửa tay, xử lý trọn gói luôn trong 1 lượt.
- **Tự kiểm duyệt thị giác 4 điểm trước khi gửi (`Pre-Reply Self-Audit`):**
  - Sau khi xuất ảnh preview, AI bắt buộc đọc ảnh vừa tạo và tự rà soát đủ 4 mục: **(1)** đúng góc `3/4` và cân đối thân trên–dưới; **(2)** rõ mặt, không bị áo/khăn che và không nhầm sang loài khác; **(3)** tay tách khối rõ, cầm vũ khí tự nhiên; **(4)** tách sáng–tối đọc rõ ngay ở `1x`. Nếu trượt bất kỳ mục nào phải **tự sửa ngay trong cùng lượt**, không đẩy bản lỗi sang cho người dùng bắt lỗi.
- **Kỷ luật I/O & Làm rõ sớm:**
  - Chỉ đọc đúng script/strip của nhân vật đang làm, không mở dàn trải sang các pack khác; mỗi vòng chỉ xuất và đọc **duy nhất 1 ảnh preview**.
  - Nếu yêu cầu thiết kế lại còn thiếu thông tin dễ đoán sai (loại vũ khí, phong cách trang phục, màu chủ đạo), hỏi ngắn gọn tối đa 2–3 ý cốt lõi hoặc trình ngay 1 mẫu `Idle_01` thay vì suy diễn trên toàn bộ animation.
