//! รายชื่อเว็บที่ถามข้อมูลหนังผู้ใหญ่หนึ่งเรื่อง เรียงตามลำดับที่ลอง กับตัวจับเวลาแต่ละเว็บ · แยกจาก fetch.rs (BUGS ข้อ 818)
//! MGStage ของรหัสค่าย MGS · FANZA เมื่อใส่กุญแจ · r18.dev · JavDB · JavBus · JavLibrary · เว็บเสริมอยู่ fetch_more.rs

use std::time::Instant;

use serde_json::Value;
use tauri::{AppHandle, Emitter};

use super::fetch::checked_code;
use super::fetch_json::{jstr, parse_fanza_json, r18_checked};
use super::fetch_more::Run;
use super::fetch_net::{http_get, url_part};
use super::fetch_sites::{fetch_javbus, fetch_javdb, fetch_javlibrary, fetch_mgstage};
use super::{AskedSite, CoverSrc, JavMeta, fetch_hires, fetch_more, pace, prefix};
use crate::media::javcode::{ParsedCode, same_code};

/// เรื่องที่กำลังถาม กับของที่ทุกเว็บใช้ร่วมกัน
pub(super) struct Ask {
    pub app: AppHandle,
    pub code: String,
    pub movie_id: String,
    pub parsed: ParsedCode,
    /// รหัสภายในของ FANZA ที่เป็นไปได้ แบบมีเลขค่ายก่อน (BUGS ข้อ 373.1 471.3)
    pub cids: Vec<String>,
    pub proxy: String,
    /// ถาม r18.dev เว็บเดียว
    pub quick: bool,
    /// api_id กับ affiliate_id
    pub fanza_key: (String, String),
    pub ck_db: String,
    pub ck_bus: String,
    pub ck_lib: String,
}

/// รหัสภายในจากตารางเลขค่ายก่อน แล้วแบบไม่มีเลขค่าย (เดิมไม่รู้เลขค่าย 16 เรื่องดึงไม่ได้)
pub(super) fn cids_of(app: &AppHandle, code: &str, plain: Option<&str>) -> Vec<String> {
    let mut cids = prefix::candidates(app, code);
    if let Some(c) = plain
        && !cids.iter().any(|x| x == c)
    {
        cids.push(c.to_string());
    }
    cids
}

impl Ask {
    /// ทุกเว็บที่ลองได้ตามลำดับ · ผู้เรียกรวมผลหลายเว็บ เลือกเว็บต่อช่องตามค่าตั้ง และถามต่อเมื่อช่องหลักยังว่าง
    /// (AUDIT-2026-12-12 ข้อ 72 · BUGS ข้อ 464.3 · merge.rs)
    pub fn sources(&self) -> Vec<(&'static str, Run<'_>)> {
        let mut out: Vec<(&'static str, Run)> = vec![];
        if self.quick {
            out.push(("r18.dev", Box::new(|| self.r18())));
            return out;
        }
        let (kind, code, id, proxy) = (
            self.parsed.kind.as_str(),
            self.code.as_str(),
            self.movie_id.as_str(),
            self.proxy.as_str(),
        );
        // รหัสไม่เซ็นเซอร์ (FC2 Caribbeancom ตระกูล 1Pondo Tokyo-Hot) ลองเว็บของค่ายนั้นก่อน (BUGS ข้อ 471.3)
        out.extend(fetch_more::first_sources(kind, code, id, proxy));
        // รหัสค่าย MGS Prestige ลอง MGStage ก่อน ต้องอยู่ญี่ปุ่นหรือตั้ง Proxy ญี่ปุ่น
        if kind == "mgs" {
            let run = move || pace::call("MGStage", || fetch_mgstage(code, id, proxy));
            out.push(("MGStage", Box::new(run)));
        }
        if kind == "standard" && !self.fanza_key.0.is_empty() && !self.fanza_key.1.is_empty() {
            out.push(("FANZA", Box::new(|| self.fanza())));
        }
        out.push(("r18.dev", Box::new(|| self.r18())));
        out.push((
            "JavDB",
            Box::new(move || {
                pace::call("JavDB", || fetch_javdb(code, id, proxy, &self.ck_db))
                    .and_then(|m| checked_code(m, code, "JavDB"))
            }),
        ));
        out.push((
            "JavBus",
            Box::new(move || {
                pace::call("JavBus", || fetch_javbus(code, id, proxy, &self.ck_bus))
                    .and_then(|m| checked_code(m, code, "JavBus"))
            }),
        ));
        out.push((
            "JavLibrary",
            Box::new(move || {
                pace::call("JavLibrary", || {
                    fetch_javlibrary(code, id, proxy, &self.ck_lib)
                })
                .and_then(|m| checked_code(m, code, "JavLibrary"))
            }),
        ));
        // Jav321 เว็บเสริมแบบ Javinizer (BUGS ข้อ 471.3)
        out.extend(fetch_more::late_sources(kind, code, id, proxy, &self.cids));
        out
    }

    /// FANZA API v3 · กุญแจกับคำค้นเข้ารหัสก่อนใส่ลิงก์ ตัดช่องว่างหัวท้าย (Gemini ชุดแรก BUGS ข้อ 592)
    fn fanza(&self) -> Result<JavMeta, String> {
        let word = self.parsed.dmm_cid.as_deref().unwrap_or(&self.code);
        let (ai, af, k) = (
            url_part(self.fanza_key.0.trim()),
            url_part(self.fanza_key.1.trim()),
            url_part(word.trim()),
        );
        let url = format!(
            "https://api.dmm.com/affiliate/v3/ItemList?api_id={ai}&affiliate_id={af}&site=FANZA&service_code=digital&floor_code=videoa&keyword={k}&hits=5&output=json"
        );
        let text = pace::call("FANZA", || http_get(&url, &self.proxy))?;
        parse_fanza_json(&text, &self.movie_id, &self.code)
    }

    /// r18.dev ด้วยรหัสภายใน ได้แล้วจดเลขค่ายไว้ (BUGS ข้อ 373.1)
    fn r18_by_cid(&self, cid: &str) -> Result<JavMeta, String> {
        let url = format!("https://r18.dev/videos/vod/movies/detail/-/combined={cid}/json");
        let text = pace::call("r18.dev", || http_get(&url, &self.proxy))?;
        let m = r18_checked(&text, &self.movie_id, &self.code)?;
        prefix::learn_from_name(&self.app, &format!("{cid}pl.jpg"), "ผลดึงจาก r18.dev");
        Ok(m)
    }

    /// r18.dev · ลองรหัสภายในที่คำนวณเองก่อน แล้วค่อยถามด้วย dvd_id · ทุกผลต้องมี content_id ตรงกับรหัสที่ขอ
    /// (BUGS ข้อ 370.7 เดิมถาม dvd_id ก่อนแล้วเชื่อ content_id ที่ได้ทันที r18.dev ส่งเรื่องอื่นมา ขอ CAWB-040 ได้ cawb00004
    ///  ขอ FWAY-105 ได้ fway00015 ข้อมูล 18 จาก 101 เรื่องในรายงานผิดทั้งเรื่อง ทั้งชื่อเรื่อง นักแสดง ปก)
    fn r18(&self) -> Result<JavMeta, String> {
        let mut why = vec![];
        for cid in &self.cids {
            match self.r18_by_cid(cid) {
                Ok(m) => return Ok(m),
                Err(e) => why.push(format!("{cid}: {e}")),
            }
        }
        let url = format!(
            "https://r18.dev/videos/vod/movies/detail/-/dvd_id={}/json",
            url_part(&self.code)
        );
        let text = pace::call("r18.dev", || http_get(&url, &self.proxy))?;
        let cid = serde_json::from_str::<Value>(&text)
            .ok()
            .map(|v| jstr(&v, "content_id"))
            .unwrap_or_default();
        if !cid.is_empty() && !self.cids.contains(&cid) {
            if !same_code(&cid, &self.code) {
                why.push(format!("ส่งเรื่องอื่นมา ({cid}) ไม่ใช่ {}", self.code));
                return Err(why.join(" · "));
            }
            if let Ok(m) = self.r18_by_cid(&cid) {
                return Ok(m);
            }
        }
        r18_checked(&text, &self.movie_id, &self.code).map_err(|e| {
            why.push(e);
            why.join(" · ")
        })
    }
}

/// บอกหน้าจอว่ากำลังลองเว็บไหน ลำดับที่เท่าไหร่ (BUGS ข้อ 369.4) และจดเวลาเริ่มของแต่ละเว็บ
/// ไว้บอกว่าเว็บไหนใช้กี่วินาที ลงบันทึกการใช้งานทุกครั้งทั้งได้และไม่ได้ (BUGS ข้อ 370.8)
pub(super) struct Steps<'a> {
    app: &'a AppHandle,
    code: &'a str,
    total: usize,
    marks: Vec<(String, Instant)>,
}

impl<'a> Steps<'a> {
    pub fn new(app: &'a AppHandle, code: &'a str, total: usize) -> Self {
        Self {
            app,
            code,
            total,
            marks: vec![],
        }
    }

    pub fn begin(&mut self, source: &str) {
        self.marks.push((source.to_string(), Instant::now()));
        let _ = self.app.emit(
            "jav-fetch-step",
            serde_json::json!({ "code": self.code, "source": source, "n": self.marks.len(), "total": self.total }),
        );
    }

    pub fn took(&self) -> String {
        let ends = self.marks.iter().skip(1).map(|x| x.1);
        let parts: Vec<String> = self
            .marks
            .iter()
            .zip(ends.chain([Instant::now()]))
            .map(|((src, t), end)| format!("{src} {:.1}", end.duration_since(*t).as_secs_f64()))
            .collect();
        format!("{} วินาที", parts.join(" · "))
    }
}

/// หาปกความละเอียดสูงแทนปกเดิม ใบแรกที่เจอเป็นปกหลัก ที่เหลือเป็นตัวเลือก (BUGS ข้อ 475.4 738 · fetch_hires.rs)
pub(super) fn add_hires(
    m: &mut JavMeta,
    asked: &mut Vec<AskedSite>,
    ask: &Ask,
    skip: &[String],
    collect: bool,
) {
    let known: Vec<&str> = std::iter::once(m.cover_url.as_str())
        .chain(m.covers.iter().map(|c| c.url.as_str()))
        .collect();
    let found = fetch_hires::hires_covers(&ask.code, &known, &ask.proxy, skip, collect);
    // เก็บทุกที่ที่มี จึงถามครบทั้งสามที่ · ไม่เก็บ หยุดที่แรกที่เจอ บอกเฉพาะที่เจอ
    for site in ["FANZA รูปใหญ่", "XCITY", "av-channel"] {
        let cover = found.iter().any(|(s, _)| *s == site);
        let off = skip
            .iter()
            .any(|s| s == site || site.strip_suffix(" รูปใหญ่") == Some(s.as_str()));
        if cover || (collect && !off) {
            asked.push(AskedSite {
                site: site.to_string(),
                cover,
                ..Default::default()
            });
        }
    }
    if let Some((site, url)) = found.first() {
        m.source = format!("{} + ปกจาก {site}", m.source);
        m.cover_url.clone_from(url);
    }
    m.covers
        .extend(found.into_iter().map(|(site, url)| CoverSrc {
            site: site.to_string(),
            url,
        }));
}
