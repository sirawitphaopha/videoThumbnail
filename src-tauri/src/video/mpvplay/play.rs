//! เปิดหนังแล้วเล่นจากเวลาที่ส่งมา พร้อมเสียงกับซับที่เลือก (mpv_play) และเปิดไฟล์ใหม่แทนไฟล์เดิม (open_new)
//! แยกจาก video/mpvplay.rs ตอนรวมค่าของคำสั่งเป็นก้อนเดียวแล้วไฟล์เกิน 450 บรรทัด (BUGS ข้อ 983) ย้ายมาทั้งก้อน ส่วนนี้ไม่มี unsafe
use super::*;

/// เล่นหนังจาก t0 วินาที (นับแบบ ffmpeg -ss จาก start_time ของไฟล์) · ภาพวาดในหน้าต่างลูกตรงตำแหน่ง x y w h
/// audio_ff เลขสตรีมเสียงในไฟล์หนัง (แทร็กเดียวกับคลื่นเสียงของหน้าแก้ซับ) · audio_file ไฟล์เสียงแยกที่เปิดไว้
/// sub ข้อความทั้งไฟล์ของซับที่กำลังแก้ · sub_delay วินาทีที่เลื่อนซับ (ดีเลย์ของแทร็กซับกับฐานเวลาของเฟรมแรก)
/// volume 0 ถึง 200 แบบ mpv (ยกกำลังสามในตัว ตรงกับความดังแบบ Aegisub ของหน้าแก้ซับ) · zoom pan ภาพที่ซูมเกินกรอบ
/// หน้าจอส่ง { req: {...} } (BUGS ข้อ 983)
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlayReq {
    movie: String,
    t0: f64,
    audio_ff: Option<i64>,
    audio_file: Option<String>,
    sub: Option<String>,
    sub_delay: f64,
    x: i32,
    y: i32,
    w: i32,
    h: i32,
    zoom: f64,
    pan_x: f64,
    pan_y: f64,
    volume: f64,
}

#[tauri::command]
pub async fn mpv_play(app: AppHandle, req: PlayReq) -> Result<(), String> {
    let PlayReq {
        movie,
        t0,
        audio_ff,
        audio_file,
        sub,
        sub_delay,
        x,
        y,
        w,
        h,
        zoom,
        pan_x,
        pan_y,
        volume,
    } = req;
    tauri::async_runtime::spawn_blocking(move || {
        if !Path::new(&movie).exists() {
            return Err("หาไฟล์หนังไม่เจอ ไดรฟ์อาจถอดออกอยู่".to_string());
        }
        let _one = PLAY.lock().map_err(|_| "ตัวเล่น mpv ค้าง".to_string())?;
        let m = match cur() {
            Some(m) => m,
            None => {
                let m = load(&app)?;
                *slot().lock().map_err(|_| "ตัวเล่น mpv ค้าง".to_string())? = Some(m);
                m
            }
        };
        m.set("pause", "yes")?;
        m.set("volume", &format!("{:.1}", volume.clamp(0.0, 200.0)))?;
        // ค่าตั้งการเล่นวิดีโอของหน้าดูหนังไม่ติดมาหน้าแก้ซับ (ขนาดซับ ตัดขอบ ภาษา) mpv ตัวเดียวกัน (BUGS ข้อ 256.1)
        let plain = crate::video::mpvwatch::default_props().into_iter();
        for (k, v) in plain.chain(crate::video::mpvwatch::fresh_props(1.0)) {
            let _ = m.set(k, &v);
        }
        m.view(zoom, pan_x, pan_y);
        let t0 = t0.max(0.0);
        // รอไฟล์เปิดเสร็จ (รายการแทร็กมาแล้ว) ไม่เกิน 10 วินาที
        let ready = |m: &Mpv| -> bool {
            let t = Instant::now();
            while m
                .get("track-list/count")
                .and_then(|v| v.parse::<i64>().ok())
                .unwrap_or(0)
                == 0
            {
                if t.elapsed() > Duration::from_secs(10) {
                    return false;
                }
                std::thread::sleep(Duration::from_millis(30));
            }
            true
        };
        // ไฟล์เดิมยังเปิดอยู่ (ย้ายภาพระหว่างเล่น) ไปเวลาใหม่แบบตรงเฟรม ไม่ต้องเปิดไฟล์ใหม่
        // ไฟล์ที่กำลังเปิดอยู่ (กดเล่นแล้วเลือกบรรทัดทันที) รอให้เปิดเสร็จก่อน ไม่งั้นคำสั่ง seek ล้ม · seek ไม่ได้ เปิดไฟล์ใหม่จากเวลานั้นแทน
        m.aim(&movie, t0);
        let loaded = m.is_open(&movie) && m.get("idle-active").as_deref() == Some("no");
        let sought = loaded
            && ready(&m)
            && m.command(&["seek", &format!("{t0:.4}"), "absolute+exact"])
                .is_ok();
        if !sought {
            *SUB_ID.lock().map_err(|_| "ตัวเล่น mpv ค้าง".to_string())? = None;
            m.set("start", &format!("{t0:.4}"))?;
            m.set("sid", "no")?;
            // แทร็กเสียงที่หน้าดูหนังเลือกไว้ไม่ติดมา (ผู้ช่วยตรวจทานระบบเฟรม ข้อ 7)
            m.set("aid", "auto")?;
            if !open_new(&m, &movie) {
                return Err("mpv เปิดไฟล์หนังไม่สำเร็จ".into());
            }
        }
        if let Some(f) = audio_file.as_deref().filter(|f| Path::new(f).exists()) {
            let have = audio_id(&m, None, true);
            match have {
                Some(id)
                    if m.get("current-tracks/audio/external-filename").as_deref() == Some(f) =>
                {
                    let _ = m.set("aid", &id);
                }
                _ => {
                    m.command(&["audio-add", f, "select"])?;
                    if let Some(id) = audio_id(&m, None, true) {
                        let _ = m.set("aid", &id);
                    }
                }
            }
        } else if let Some(id) = audio_id(&m, audio_ff, false) {
            let _ = m.set("aid", &id);
        }
        let _ = m.set("sub-delay", &format!("{sub_delay:.4}"));
        put_sub(&m, sub.as_deref())?;
        place(m.wnd, x, y, w, h, true);
        m.set("pause", "no")?;
        Ok(())
    })
    .await
    .map_err(|e| e.to_string())?
}

/// เปิดไฟล์ใหม่แทนไฟล์เดิม แล้วรอจนเป็นไฟล์ใหม่จริง (path ตรง ไม่ว่าง มีรายการแทร็ก) ไม่เกิน 10 วินาที
/// loadfile แค่ต่อคิว ไฟล์เดิมยังเปิดอยู่ตอนคำสั่งคืนค่า เดิมดูแค่จำนวนแทร็กแล้วเห็นแทร็กของไฟล์เดิม ใส่ซับหรือเสียงเข้าไฟล์เดิมที่กำลังจะปิด (ผู้ช่วยตรวจทานระบบเฟรม ข้อ 2)
pub(crate) fn open_new(m: &Mpv, movie: &str) -> bool {
    let _ = m.command(&["stop"]);
    let t = Instant::now();
    while m.get("idle-active").as_deref() != Some("yes") && t.elapsed() < Duration::from_secs(3) {
        std::thread::sleep(Duration::from_millis(15));
    }
    if m.command(&["loadfile", movie, "replace"]).is_err() {
        return false;
    }
    let t = Instant::now();
    loop {
        let ok = m.is_open(movie)
            && m.get("idle-active").as_deref() == Some("no")
            && m.get("track-list/count")
                .and_then(|v| v.parse::<i64>().ok())
                .unwrap_or(0)
                > 0;
        if ok {
            return true;
        }
        if t.elapsed() > Duration::from_secs(10) {
            return false;
        }
        std::thread::sleep(Duration::from_millis(30));
    }
}
