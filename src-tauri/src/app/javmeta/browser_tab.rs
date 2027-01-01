//! สร้างแท็บใหม่ใต้แถบบนของหน้าต่างเว็บ ตัวกันโฆษณา ล็อกโดเมน จดชื่อหน้าเว็บแยกแท็บ จดคุกกี้ Cloudflare (BUGS ข้อ 394.6 968)
//! แยกจาก browser.rs ตอนเพิ่มแท็บแยกตามงาน ไฟล์เดิมจะได้ไม่เกิน 450 บรรทัด เนื้อโค้ดเดิม (BUGS ข้อ 968)
//! ห้ามใช้ unsafe / unwrap / expect

use tauri::webview::{NewWindowResponse, PageLoadEvent, WebviewBuilder};
use tauri::{AppHandle, LogicalPosition, LogicalSize, Manager, Url, WebviewUrl, Window};

use crate::app::lock::LockExt;
use crate::app::webview_args::with_proxy;

use super::browser::{
    BAR_H, TABS, TabInfo, activate, logical_size, new_tab_at, profile_dir, update_tab,
};
use super::webview_js::{AD_BLOCK_JS, REGION_PREFIX, TITLE_PREFIX};
use super::webview_title;

/// ค่าที่แท็บชุดนี้เปิดด้วย · แท็บที่ใช้โปรไฟล์เดียวกันต้องได้ค่าเท่ากัน เปลี่ยน Proxy ระหว่างที่ยังมีแท็บเปิดอยู่ ใช้ค่าเดิมต่อจนปิดครบ
static NET_ARGS: std::sync::Mutex<String> = std::sync::Mutex::new(String::new());

/// ออกเน็ตทางเดียวกับตัวดึง คุกกี้ที่ผ่านด่านในหน้าต่างนี้ผูกกับที่อยู่เครือข่าย คนละทางแล้วตัวดึงใช้ไม่ได้ (BUGS ข้อ 1526)
fn net_args(app: &AppHandle) -> String {
    let proxy = app
        .state::<crate::app::store::SettingsStore>()
        .current
        .lock_or_recover()
        .jav_proxy
        .clone();
    let first = TABS.lock_or_recover().list.is_empty();
    same_way(&mut NET_ARGS.lock_or_recover(), first, &proxy)
}

fn same_way(used: &mut String, first: bool, proxy: &str) -> String {
    if first || used.is_empty() {
        *used = with_proxy(proxy);
    }
    used.clone()
}

/// เพิ่มแท็บใหม่ใต้แถบแล้วเลือกแท็บนั้น · เรียกจากเธรดที่ไม่ใช่เธรดหลักเท่านั้น
pub(super) fn add_tab(
    app: &AppHandle,
    win: &Window,
    url: Url,
    job: &str,
) -> Result<String, String> {
    // โฟลเดอร์โปรไฟล์ต้องได้ก่อนจดแท็บ ไม่งั้นแท็บผีค้างในรายการ (Gemini ชี้ BUGS ข้อ 541)
    let dir = profile_dir(app)?;
    let args = net_args(app);
    let label = {
        let mut t = TABS.lock_or_recover();
        let l = format!("jav-tab-{}", t.next);
        t.next += 1;
        t.list.push(TabInfo {
            label: l.clone(),
            title: String::new(),
            url: url.to_string(),
            loading: true,
            job: job.to_string(),
        });
        l
    };
    let (a_new, a_title, a_load, a_nav) = (app.clone(), app.clone(), app.clone(), app.clone());
    let (l_new, l_nav) = (label.clone(), label.clone());
    let builder = WebviewBuilder::new(&label, WebviewUrl::External(url))
        .data_directory(dir)
        .additional_browser_args(&args)
        // User-Agent ตัวเดียวกับ curl ของตัวดึง คุกกี้ cf_clearance ที่ได้จากหน้าต่างนี้จึงใช้กับตัวดึงได้ (AUDIT-2026-12-12 ข้อ 71)
        .user_agent(super::fetch::BROWSER_UA)
        .initialization_script(AD_BLOCK_JS)
        // ลิงก์ที่ขอเปิดหน้าต่างใหม่ เปิดเป็นแท็บในหน้าต่างนี้ · เว็บอื่นที่ไม่ผ่านล็อกโดเมน (ป๊อปอัปโฆษณา) ไม่เปิด แต่ขึ้นป้ายที่แถบบน (ข้อ 76)
        .on_new_window(move |u, _| {
            if super::browser_block::check(&a_new, &u, &l_new, true) {
                let a = a_new.clone();
                tauri::async_runtime::spawn(async move {
                    let _ = new_tab_at(&a, Some(u)).await;
                });
            }
            NewWindowResponse::Deny
        })
        // ชื่อหน้าเว็บ ส่งต่อให้อ่านทั้งหน้ากับลากกรอบเฉพาะแท็บที่เลือก · ชื่อที่ใช้ส่งข้อมูลไม่เอาไปขึ้นแท็บ
        .on_document_title_changed(move |wv, title| {
            let label = wv.label().to_string();
            // จดทุกแท็บแยกกัน งานที่อ่านแท็บของตัวเองไม่โดนผลของแท็บอื่นทับ (BUGS ข้อ 968)
            webview_title::set(&label, title.clone());
            if !title.starts_with(TITLE_PREFIX) && !title.starts_with(REGION_PREFIX) {
                update_tab(&a_title, &label, |x| x.title = title);
            }
        })
        .on_page_load(move |wv, p| {
            let label = wv.label().to_string();
            let url = p.url().to_string();
            let loading = p.event() == PageLoadEvent::Started;
            // หน้าโหลดเสร็จ จดคุกกี้ Cloudflare ของเว็บนั้นให้ตัวดึงอัตโนมัติ (AUDIT-2026-12-12 ข้อ 71 · BUGS ข้อ 464.2)
            if !loading {
                super::webcookie::capture(&a_load, wv.clone(), p.url().clone());
            }
            update_tab(&a_load, &label, |x| {
                x.url = url;
                x.loading = loading;
            });
        })
        // ล็อกโดเมน ลิงก์ที่ถูกกันขึ้นป้ายที่แถบบน ไม่กันเงียบ (AUDIT-2026-12-12 ข้อ 76 · BUGS ข้อ 464.7)
        .on_navigation(move |u| super::browser_block::check(&a_nav, u, &l_nav, false));
    let (width, height) = logical_size(win);
    win.add_child(
        builder,
        LogicalPosition::new(0.0, BAR_H),
        LogicalSize::new(width, (height - BAR_H).max(80.0)),
    )
    .map_err(|e| {
        TABS.lock_or_recover().list.retain(|x| x.label != label);
        format!("เปิดแท็บใหม่ไม่ได้ {e}")
    })?;
    activate(app, &label);
    Ok(label)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// เปลี่ยน Proxy ระหว่างมีแท็บเปิด แท็บถัดไปต้องได้ค่าเดิม ไม่งั้นเปิดไม่ขึ้น · ปิดครบแล้วได้ค่าใหม่
    #[test]
    fn every_open_tab_goes_the_same_way() {
        let (mut used, a, b) = (String::new(), "http://a.test:1", "http://b.test:2");
        assert_eq!(same_way(&mut used, true, a), with_proxy(a));
        assert_eq!(same_way(&mut used, false, b), with_proxy(a));
        assert_eq!(same_way(&mut used, true, b), with_proxy(b));
    }
}
