//! ตรวจและซ่อมค่าตั้งที่อ่านมา ค่านอกช่วงกลับเป็นค่าตั้งต้น คีย์ลัดกับโฟลเดอร์ที่ซ้ำตัดออก · แยกจาก store.rs ตอนจัดบรรทัดแล้วเกิน 450 (BUGS ข้อ 738.2)
use super::*;

impl Settings {
    /// ติ๊กทั้งข้างไฟล์หนังกับในโปรแกรม ได้สำเนาสองที่ · จับคู่อย่างเดียวติ๊กคู่กับแบบอื่นไม่เพิ่มไฟล์ โปรแกรมจำที่อยู่รูปต้นฉบับอยู่แล้วทุกแบบ
    pub fn normalize_link_stores(&mut self) {
        const STORES: [&str; 3] = ["beside", "app", "link"];
        self.link_stores.retain(|s| STORES.contains(&s.as_str()));
        if self.link_stores.is_empty() {
            self.link_stores = vec![self.link_store.clone()];
        }
        if let Some(main) = STORES
            .iter()
            .find(|s| self.link_stores.iter().any(|x| x == *s))
        {
            self.link_store = main.to_string();
        }
    }

    pub fn also_app(&self) -> bool {
        self.link_stores.iter().any(|x| x == "beside")
            && self.link_stores.iter().any(|x| x == "app")
    }

    /// ค่าที่อยู่นอกรายการที่รับ กลับเป็นค่าตั้งต้น ไม่ปล่อยค่ามั่วลงไฟล์
    pub(super) fn sanitize(mut self) -> Self {
        let d = Settings::default();
        let pick = |v: &str, ok: &[&str], dflt: &str| {
            if ok.contains(&v) {
                v.to_string()
            } else {
                dflt.to_string()
            }
        };
        self.output_format = pick(&self.output_format, &["mkv", "mp4"], &d.output_format);
        self.original_after = pick(&self.original_after, &["keep", "trash"], &d.original_after);
        self.poster_format = pick(&self.poster_format, &["jpg", "png"], &d.poster_format);
        self.default_check = pick(&self.default_check, &["quick", "full"], &d.default_check);
        if !(1..=50).contains(&self.old_cover_keep) {
            self.old_cover_keep = d.old_cover_keep;
        }
        if !(1..=720).contains(&self.snapshot_hours) {
            self.snapshot_hours = d.snapshot_hours;
        }
        if !(1..=3650).contains(&self.snapshot_days) {
            self.snapshot_days = d.snapshot_days;
        }
        self.cover_size = pick(&self.cover_size, &["s", "m", "l"], &d.cover_size);
        self.view_mode = pick(&self.view_mode, &["grid", "table"], &d.view_mode);
        self.jav_view = pick(&self.jav_view, &["grid", "spine", "table"], &d.jav_view);
        self.dvd_shelf = pick(&self.dvd_shelf, &["wood", "plain", "steel"], &d.dvd_shelf);
        self.jav_name_mode = pick(
            &self.jav_name_mode,
            &["romaji", "kanji", "both"],
            &d.jav_name_mode,
        );
        self.jav_romaji_style = pick(
            &self.jav_romaji_style,
            &["hepburn", "kunrei"],
            &d.jav_romaji_style,
        );
        // คู่ชื่อที่สั่งแยก ตัดช่องว่าง ตัวเล็ก ไม่ซ้ำ (BUGS ข้อ 518)
        let mut seen = std::collections::BTreeSet::new();
        self.jav_alias_no_merge = self
            .jav_alias_no_merge
            .iter()
            .map(|k| k.trim().to_lowercase())
            .filter(|k| !k.is_empty() && seen.insert(k.clone()))
            .collect();
        // ป้ายคลังรับแค่สองค่า ค่าอื่นทิ้ง (เรื่องนั้นกลับไปแยกตามโฟลเดอร์)
        self.jav_scope_override
            .retain(|k, v| !k.trim().is_empty() && (v == "adult" || v == "regular"));
        // ช่องหรือเว็บที่ตัวดึงไม่รู้จักทิ้ง (AUDIT-2026-12-12 ข้อ 72)
        self.jav_field_priority =
            crate::app::javmeta::merge::clean_priority(&self.jav_field_priority);
        self.cover_orient = pick(&self.cover_orient, &["tall", "wide"], &d.cover_orient);
        self.link_store = pick(&self.link_store, &["beside", "app", "link"], &d.link_store);
        self.normalize_link_stores();
        self.tone = pick(&self.tone, TONE_IDS, &d.tone);
        self.link_board_images = pick(
            &self.link_board_images,
            &["list", "only"],
            &d.link_board_images,
        );
        self.link_board_movies = pick(
            &self.link_board_movies,
            &["list", "only"],
            &d.link_board_movies,
        );
        self.sub_player = pick(&self.sub_player, &["mpv", "aegisub"], &d.sub_player);
        if self.extract_pattern.trim().is_empty() || self.extract_pattern.chars().count() > 200 {
            self.extract_pattern.clone_from(&d.extract_pattern);
        }
        if !(50..=100).contains(&self.jpg_quality) {
            self.jpg_quality = d.jpg_quality;
        }
        if ![0, 7, 30, 90].contains(&self.recheck_reminder_days) {
            self.recheck_reminder_days = d.recheck_reminder_days;
        }
        // ค่ารูปกราฟกรองช่องต่อช่องเหมือนช่องอื่น ค่าผิดหลุดลงไฟล์แล้วบันทึกรูปกราฟพังทุกครั้ง (AUDIT ข้อ 130)
        // ช่วงตามที่หน้าตั้งค่ารับ กว้าง 0 คือตามจอ ไม่งั้น 320 ถึง 8192 · DPI 1 ถึง 9600 · คุณภาพ 1 ถึง 100
        let (g, gd) = (&mut self.graph_img, &d.graph_img);
        g.format = pick(
            &g.format,
            &["png", "jpg", "webp", "heic", "tiff"],
            &gd.format,
        );
        g.subsampling = pick(&g.subsampling, &["444", "420"], &gd.subsampling);
        g.compress = pick(&g.compress, &["fast", "default", "best"], &gd.compress);
        g.dir_mode = pick(&g.dir_mode, &["beside", "folder"], &gd.dir_mode);
        if g.bits != 8 && g.bits != 16 {
            g.bits = gd.bits;
        }
        if g.width != 0 && !(320..=8192).contains(&g.width) {
            g.width = gd.width;
        }
        if !(1..=9600).contains(&g.dpi) {
            g.dpi = gd.dpi;
        }
        if !(1..=100).contains(&g.quality) {
            g.quality = gd.quality;
        }
        // โฟลเดอร์ซ้ำ เทียบทั้งรายการ ไม่สนตัวพิมพ์ และไม่สนเครื่องหมาย \ หรือ / ท้าย · D:\หนัง กับ D:\หนัง\ คือที่เดียวกัน เก็บตัวแรก (AUDIT ข้อ 130)
        // เดิม dedup_by ตัดเฉพาะตัวที่อยู่ติดกันและข้อความต้องเหมือนกันทุกตัว
        let mut seen = std::collections::HashSet::new();
        self.folders
            .retain(|f| !f.trim().is_empty() && seen.insert(folder_key(f)));
        // โฟลเดอร์คลังหนังผู้ใหญ่กับโฟลเดอร์รูปปกตัดซ้ำแบบเดียวกัน (Gemini ชุดแรก BUGS ข้อ 592)
        let mut seen = std::collections::HashSet::new();
        self.adult_folders
            .retain(|f| !f.trim().is_empty() && seen.insert(folder_key(f)));
        let mut seen = std::collections::HashSet::new();
        self.jav_cover_folders
            .retain(|f| !f.trim().is_empty() && seen.insert(folder_key(f)));
        self.hotkeys = clean_hotkeys(std::mem::take(&mut self.hotkeys));
        self.frame_img = std::mem::take(&mut self.frame_img).sanitized();
        self.encode = std::mem::take(&mut self.encode).sanitized();
        self.anim = std::mem::take(&mut self.anim).sanitized();
        self.film_tag = std::mem::take(&mut self.film_tag).sanitized();
        self
    }
}

/// กรองคีย์ลัดที่ตั้งเอง ไม่ปล่อยค่ามั่วลงไฟล์ (BUGS ข้อ 162.3)
/// รหัสคำสั่งเป็นตัวเล็ก ตัวเลข จุด ขีด ยาวไม่เกิน 60 · ไม่เกิน 400 คำสั่ง · คำสั่งละไม่เกิน 4 คีย์ ไม่ซ้ำกัน
/// คีย์เป็นตัวกด Ctrl Shift Alt ตามลำดับนี้ คั่นด้วย + แล้วตามด้วยชื่อปุ่ม (KeyboardEvent.code) เช่น Ctrl+Shift+KeyS F3 Numpad5
pub fn clean_hotkeys(
    map: std::collections::BTreeMap<String, Vec<String>>,
) -> std::collections::BTreeMap<String, Vec<String>> {
    let id_ok = |id: &str| {
        !id.is_empty()
            && id.len() <= 60
            && id
                .chars()
                .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '.' || c == '-')
    };
    let key_ok = |k: &str| {
        let parts: Vec<&str> = k.split('+').collect();
        let Some((code, mods)) = parts.split_last() else {
            return false;
        };
        let order = ["Ctrl", "Shift", "Alt"];
        let mut last = -1i32;
        for m in mods {
            let Some(i) = order.iter().position(|o| o == m) else {
                return false;
            };
            if i as i32 <= last {
                return false;
            }
            last = i as i32;
        }
        !code.is_empty()
            && code.len() <= 24
            && code.chars().all(|c| c.is_ascii_alphanumeric())
            && !["Control", "Shift", "Alt", "Meta"]
                .iter()
                .any(|x| code.starts_with(x))
    };
    map.into_iter()
        .filter(|(id, _)| id_ok(id))
        .take(400)
        .map(|(id, keys)| {
            let mut seen = std::collections::HashSet::new();
            let keys: Vec<String> = keys
                .into_iter()
                .filter(|k| key_ok(k) && seen.insert(k.clone()))
                .take(4)
                .collect();
            (id, keys)
        })
        .collect()
}

/// ตัวเทียบโฟลเดอร์ซ้ำ ตัดช่องว่างกับเครื่องหมายคั่นท้าย แล้วเป็นตัวพิมพ์เล็ก · ใช้เทียบอย่างเดียว ค่าที่เก็บยังเป็นแบบที่พี่กันเลือก (ราก D:\ ต้องคง \ ไว้)
pub fn folder_key(f: &str) -> String {
    f.trim().trim_end_matches(['\\', '/']).to_lowercase()
}
