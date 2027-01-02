//! คำสั่งหาเรื่องที่คุ้มของหน้า encode (BUGS ข้อ 1160 · แผน encode ชั้น 4.3 · สัญญากับหน้าจอ src/lib/api/vencode.ts) · อ่านอย่างเดียว ไม่ใส่คิวให้
use crate::app::finish::Trouble;
use std::sync::Arc;

use tauri::{AppHandle, Manager};

use super::super::cmds::light;
use super::super::{history, shelf};
use super::{Guide, Made, Worth};
use crate::app::finish::{ApplyProblem, fail};
use crate::app::library::LibraryStore;
use crate::app::lock::LockExt;
use crate::app::store::SettingsStore;
use crate::scene::Sides;

/// adult คือคลังหนังผู้ใหญ่ ไม่งั้นคลังหนังทั่วไป
#[tauri::command]
pub async fn venc_worth(app: AppHandle, adult: bool) -> Result<Worth, ApplyProblem> {
    let bad = |why: String| fail(Trouble::Other, "หาเรื่องที่คุ้มไม่ได้", vec![why]);
    light(move || look(&app, adult).map_err(bad)).await
}

fn look(app: &AppHandle, adult: bool) -> Result<Worth, String> {
    let data = app.path().app_data_dir().map_err(|e| e.to_string())?;
    // ไม่รู้ว่าเรื่องไหนแปลงไปแล้วจะชวนแปลงซ้ำ จึงบอกว่าอ่านไม่ได้ ไม่ทำต่อเหมือนไม่เคยแปลงอะไร
    let encoded = history::all(&data.join("encodes.json"))
        .map_err(|why| format!("อ่านรายการไฟล์ที่แปลงแล้วไม่ได้ จึงไม่รู้ว่าเรื่องไหนแปลงไปแล้ว {why}"))?;
    let made = Made::of(&encoded, &shelf::seen(app, Made::places(&encoded))?);
    let guide = Guide::of(&encoded);
    let sides = Sides::of(&app.state::<SettingsStore>().current.lock_or_recover());
    let library = app.state::<Arc<LibraryStore>>();
    let movies = library.movies.lock_peek();
    let mine = movies.iter().filter(|movie| sides.movie(movie) == adult);
    Ok(Worth::of(mine, adult, &made, &guide))
}
