//! คำสั่ง Tauri ของตัวแปลงเสียง หน้าตั้งค่ากับกล่องคำสั่งตัวอย่าง · แยกจาก mod.rs ตอนเพิ่มรอบวัดความดัง (BUGS ข้อ 438.4)
use super::*;

#[tauri::command]
pub async fn encoders_status(app: tauri::AppHandle) -> Result<Vec<EncoderInfo>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let tools = crate::app::tools::tools_dir(&app)?;
        let user = user_dir(&app)?;
        if let Err(e) = std::fs::create_dir_all(&user) {
            crate::app::actlog::note("สร้างโฟลเดอร์ตัวแปลงที่ใส่เองไม่ได้", &e.to_string());
        }
        Ok(status(&tools, &user))
    })
    .await
    .map_err(|e| e.to_string())?
}

/// ที่อยู่โฟลเดอร์ตัวแปลงที่ใส่เอง ให้หน้าตั้งค่าแสดง (ไม่เปิด Explorer)
#[tauri::command]
pub fn encoders_user_dir(app: tauri::AppHandle) -> Result<String, String> {
    Ok(user_dir(&app)?.to_string_lossy().to_string())
}

/// เปิดโฟลเดอร์ตัวแปลงที่ใส่เองใน Explorer (หน้าตั้งค่า) · สร้างให้ก่อนถ้ายังไม่มี
#[tauri::command(async)]
pub fn encoders_open_dir(app: tauri::AppHandle) -> Result<String, String> {
    use tauri_plugin_opener::OpenerExt;
    let user = user_dir(&app)?;
    std::fs::create_dir_all(&user).map_err(|e| e.to_string())?;
    app.opener()
        .open_path(user.to_string_lossy().to_string(), None::<&str>)
        .map_err(|e| e.to_string())?;
    Ok(user.to_string_lossy().to_string())
}

/// คำสั่งที่จะรันจริงของค่าในการ์ด · หน้าจอแสดงในกล่องคำสั่งพร้อมปุ่มคัดลอก (ชื่อไฟล์เป็นตัวอย่าง ของจริงเป็นที่อยู่เต็มในโฟลเดอร์ชั่วคราว)
#[tauri::command]
pub fn encode_preview(
    mut spec: EncodeSpec,
    src_name: &str,
    stream: u64,
    channels: Option<u32>,
    bits: Option<u32>,
    rate: Option<u32>,
) -> Result<Plan, String> {
    spec.src_rate = rate;
    let out = format!("เสียง {}.{}", stream, spec.ext());
    build(&spec, src_name, stream, &out, channels, bits)
}
