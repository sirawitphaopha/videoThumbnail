//! รายชื่อเว็บที่ถามข้อมูลหนังผู้ใหญ่หนึ่งเรื่อง เรียงตามลำดับที่ลอง กับตัวจับเวลาแต่ละเว็บ · แยกจาก fetch.rs (BUGS ข้อ 818)
//! MGStage ของรหัสค่าย MGS · FANZA · libredmm · r18.dev · JavDB · JavBus · JavLibrary · เว็บเสริมอยู่ fetch_more.rs

use std::collections::BTreeMap;
use std::time::Instant;

use serde_json::Value;
use tauri::{AppHandle, Emitter};

use super::fetch::checked_code;
use super::fetch_json::{jstr, parse_fanza_json, r18_checked};
use super::fetch_more::Run;
use super::fetch_net::{http_get, url_part};
use super::fetch_sites::{fetch_javbus, fetch_javdb, fetch_javlibrary, fetch_mgstage};
use super::page_tap::{self, Page};
use super::{
    AskedSite, CoverSrc, JavMeta, fetch_hires, fetch_more, pace, prefix, quota, site_rest,
};
use crate::app::lock::LockExt;
use crate::media::javcode::{ParsedCode, same_code};

/// เรื่องที่กำลังถาม กับของที่ทุกเว็บใช้ร่วมกัน
pub(super) struct Ask {
    pub app: AppHandle,
    pub code: String,
    pub movie_id: String,
    pub parsed: ParsedCode,
    /// ค่ายของรหัสแบบวันที่ จากชื่อไฟล์หนัง (BUGS ข้อ 1518)
    pub house: Option<&'static str>,
    /// รหัสภายในของ FANZA ที่เป็นไปได้ แบบมีเลขค่ายก่อน (BUGS ข้อ 373.1 471.3)
    pub cids: Vec<String>,
    /// รหัสภายในที่ r18.dev บอกตอนถามด้วยรหัสบนกล่อง · Jav321 ลองต่อเมื่อรหัสจากตารางไม่เจอ
    /// (FANZA ถอดเรื่องออกจากร้านแล้วรหัสเดาผิด เจอตอนดึงคลังทดสอบ 21 ธ.ค. 2569 BUGS ข้อ 940)
    pub r18_cid: std::sync::Mutex<String>,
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
        out.extend(fetch_more::first_sources(kind, code, id, proxy, self.house));
        let mgs = || -> Run<'_> {
            Box::new(move || pace::call("MGStage", || fetch_mgstage(code, id, proxy)))
        };
        // รหัสค่าย MGS Prestige ลอง MGStage ก่อน ต้องอยู่ญี่ปุ่นหรือตั้ง Proxy ญี่ปุ่น
        if kind == "mgs" {
            out.push(("MGStage", mgs()));
        }
        // ทุกเรื่องถามเว็บชุดเดียวกันหมดแบบสคริปต์รอบ 916 ไม่ข้ามตามชนิดรหัส (BUGS ข้อ 1417.8 พี่กัน "ถามให้หมด … ทุกเรื่อง ดึงเหมือนกัน")
        // เดิมค่ายที่ขึ้นทะเบียน MGS (ABP CHN BGN) ไม่เคยถาม FANZA กับ libredmm จึงไม่มีชื่อเรื่องญี่ปุ่น
        // FANZA ช่องทางใหม่ไม่ต้องใช้กุญแจ ลองก่อน · ตั้งกุญแจไว้และช่องทางใหม่ไม่ได้ ค่อยถาม API v3 (BUGS ข้อ 941)
        out.push(("FANZA", Box::new(|| self.fanza_new())));
        // libredmm ก่อน r18.dev เรื่องที่ FANZA ถอดจากร้านแล้ว r18.dev ให้แต่ชื่อโรมัน libredmm มีคันจิ คานะ ชื่อเรื่องญี่ปุ่นครบ
        // (นับจากคลังทดสอบ 905 รหัส 14 เรื่อง BUGS ข้อ 986.2 986.3)
        out.push(("libredmm", fetch_more::libre_run(code, id, proxy)));
        out.push(("r18.dev", Box::new(|| self.r18())));
        out.push((
            "JavDB",
            Box::new(move || {
                pace::call("JavDB", || {
                    quota::javdb(|| fetch_javdb(code, id, proxy, &self.ck_db))
                })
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
        if kind != "mgs" {
            out.push(("MGStage", mgs()));
        }
        // Jav321 เว็บเสริมแบบ Javinizer (BUGS ข้อ 471.3)
        out.extend(fetch_more::late_sources(
            kind,
            code,
            id,
            proxy,
            &self.cids,
            &self.r18_cid,
            self.house,
        ));
        out
    }

    /// FANZA ช่องทางใหม่ ลองรหัสภายในทีละตัว เติมศูนย์ → ตารางเลขค่าย → r18.dev บอก (BUGS ข้อ 941)
    fn fanza_new(&self) -> Result<JavMeta, String> {
        let first = super::fetch_fanza::candidates(&self.code, &self.cids);
        let ask = |cid: &str| -> Result<Option<JavMeta>, String> {
            let body = super::fetch_fanza::body_of(cid);
            let text = pace::call("FANZA", || {
                super::fetch_net::http_post_json(
                    super::fetch_fanza::URL,
                    &body,
                    &super::fetch_fanza::HEADERS,
                    &self.proxy,
                )
            })
            .map_err(|e| super::fetch_fanza::net_hint(&e))?;
            super::fetch_fanza::parse(&text, &self.movie_id, &self.code)
        };
        // วิธีที่สาม ให้ r18.dev บอกรหัสภายใน · เก็บไว้ให้ Jav321 ใช้ต่อด้วย
        let more = |tried: &[String]| super::fetch_fanza::from_r18(&self.r18_content_id(), tried);
        let by_key = || self.fanza();
        let has_key = !self.fanza_key.0.is_empty() && !self.fanza_key.1.is_empty();
        super::fetch_fanza::any_way(
            &first,
            &more,
            &ask,
            has_key.then_some(&by_key as super::fetch_fanza::ByKey),
        )
    }

    /// รหัสภายในที่ r18.dev บอกเมื่อถามด้วยรหัสบนกล่อง · จำไว้ใน r18_cid ถามครั้งเดียว · ไม่มีคืนค่าว่าง
    fn r18_content_id(&self) -> String {
        let known = self.r18_cid.lock_or_recover().clone();
        if !known.is_empty() {
            return known;
        }
        let url = format!(
            "https://r18.dev/videos/vod/movies/detail/-/dvd_id={}/json",
            url_part(&self.code)
        );
        let cid = pace::call("r18.dev", || http_get(&url, &self.proxy))
            .ok()
            .and_then(|t| serde_json::from_str::<Value>(&t).ok())
            .map(|v| jstr(&v, "content_id"))
            .filter(|c| same_code(c, &self.code))
            .unwrap_or_default();
        if !cid.is_empty() {
            self.r18_cid.lock_or_recover().clone_from(&cid);
        }
        cid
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
        prefix::learn_cid(&self.app, cid, prefix::Told::R18);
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
            self.r18_cid.lock_or_recover().clone_from(&cid);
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
    /// เวลาที่แต่ละเว็บใช้จริงตอนถามพร้อมกัน · ว่างคือถามทีละเว็บ ใช้ช่วงห่างของ marks แทน
    took_each: Vec<(String, f64)>,
}

impl<'a> Steps<'a> {
    pub fn new(app: &'a AppHandle, code: &'a str, total: usize) -> Self {
        Self {
            app,
            code,
            total,
            marks: vec![],
            took_each: vec![],
        }
    }

    pub fn begin(&mut self, source: &str) {
        self.marks.push((source.to_string(), Instant::now()));
        let _ = self.app.emit(
            "jav-fetch-step",
            serde_json::json!({ "code": self.code, "source": source, "n": self.marks.len(), "total": self.total }),
        );
    }

    /// จดเวลาที่เว็บหนึ่งใช้ ตอนถามพร้อมกัน
    pub fn done(&mut self, source: &str, secs: f64) {
        self.took_each.push((source.to_string(), secs));
    }

    pub fn took(&self) -> String {
        if !self.took_each.is_empty() {
            let parts: Vec<String> = self
                .took_each
                .iter()
                .map(|(s, t)| format!("{s} {t:.1}"))
                .collect();
            // ไม่ใส่วงเล็บ หน้าจอแยกเหตุผลทีละเว็บด้วยวงเล็บปิดตัวสุดท้าย (JavFetchErr.tsx splitFetchErr)
            return format!("{} วินาที ถามพร้อมกัน", parts.join(" · "));
        }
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

/// ผลของเว็บหนึ่งกับหน้าเว็บที่โหลดได้
type Asked = (Result<JavMeta, String>, Option<Page>);

/// ผลของทุกเว็บที่ถามในรอบเดียว
#[derive(Default)]
pub(super) struct Round {
    pub got: Vec<JavMeta>,
    pub asked: Vec<AskedSite>,
    pub errs: Vec<String>,
    pub pages: BTreeMap<String, Page>,
}

impl Round {
    pub(super) fn add(&mut self, site: &str, (out, page): Asked) {
        let mut seen = AskedSite {
            site: site.to_string(),
            ..Default::default()
        };
        match out {
            Ok(m) => {
                seen.cover = m.cover_url.starts_with("http")
                    || m.covers.iter().any(|c| c.url.starts_with("http"));
                if let Some(p) = page {
                    self.pages.insert(m.source.clone(), p);
                }
                self.got.push(m);
            }
            Err(e) => {
                self.errs.push(format!("{site}: {e}"));
                seen.err = e;
            }
        }
        self.asked.push(seen);
    }
}

/// ถามทุกเว็บพร้อมกัน · Jav321 รอรหัสภายในจาก FANZA หรือ r18.dev จึงถามรอบหลัง · ผลเรียงตามลำดับเว็บเดิม ตัวรวมผลเลือกเว็บต่อช่องตามค่าตั้งเหมือนเดิม
/// (พี่กันเคาะ "การดึงข้อมูลจากเว็บ เราดึงพร้อมกันทุกเว็บก็ได้นี่นา" BUGS ข้อ 941 · แยกจาก jav_fetch_one ที่ยาวเกิน 200 บรรทัด)
pub(super) fn ask_parallel(
    sources: &[(&'static str, Run<'_>)],
    steps: &mut Steps<'_>,
    round: &mut Round,
) {
    let (late, early): (Vec<_>, Vec<_>) = sources
        .iter()
        .enumerate()
        .partition(|(_, (n, _))| *n == "Jav321");
    let mut results: Vec<(usize, &str, Asked, f64)> = vec![];
    for wave in [early, late] {
        for (_, (name, _)) in &wave {
            steps.begin(name);
        }
        let out: Vec<_> = std::thread::scope(|sc| {
            let hs: Vec<_> = wave
                .iter()
                .map(|(i, (name, run))| {
                    sc.spawn(move || {
                        let t0 = std::time::Instant::now();
                        let r = page_tap::watch(|| site_rest::ask(name, run));
                        (*i, *name, r, t0.elapsed().as_secs_f64())
                    })
                })
                .collect();
            hs.into_iter()
                .zip(wave.iter())
                .map(|(h, (i, (name, _)))| {
                    h.join()
                        .unwrap_or_else(|_| (*i, *name, (Err("ตัวดึงหยุดกลางทาง".into()), None), 0.0))
                })
                .collect()
        });
        results.extend(out);
    }
    results.sort_by_key(|r| r.0);
    for (_, name, out, secs) in results {
        steps.done(name, secs);
        round.add(name, out);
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
    // เก็บทุกที่ที่มี จึงถามครบทั้งสามที่ · ไม่เก็บ หยุดที่แรกที่เจอ บอกเฉพาะที่เจอกับที่ถามไม่ได้
    for (site, out) in &found {
        let cover = matches!(out, Ok(Some(_)));
        if cover || collect || out.is_err() {
            asked.push(AskedSite {
                site: (*site).to_string(),
                cover,
                err: out.as_ref().err().cloned().unwrap_or_default(),
            });
        }
    }
    let mut covers = found
        .into_iter()
        .filter_map(|(site, out)| {
            Some(CoverSrc {
                site: site.to_string(),
                url: out.ok()??,
            })
        })
        .peekable();
    if let Some(best) = covers.peek() {
        m.source = format!("{} + ปกจาก {}", m.source, best.site);
        m.cover_url.clone_from(&best.url);
    }
    m.covers.extend(covers);
}
