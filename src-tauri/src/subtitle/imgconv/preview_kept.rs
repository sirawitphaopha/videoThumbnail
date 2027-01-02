//! ผลตัวอย่างของหน้าแปลงซับภาพที่เก็บไว้ในโฟลเดอร์ชั่วคราว ชื่อจากเลขสั้น เก็บกี่ชุดล่าสุด และอ่านภาพกลับ
//! แยกจาก imgconv/preview.rs กับ preview_sup.rs ซึ่งเขียนซ้ำกัน (BUGS ข้อ 1534 รายงานตรวจรอบ 2 ข้อ 73)
use super::*;

/// เลขสั้นของข้อความ (FNV-1a) ใช้ตั้งชื่อของที่เก็บไว้
pub(super) fn short_hash(s: &str) -> String {
    let hash = s.bytes().fold(0xcbf2_9ce4_8422_2325_u64, |h, b| {
        (h ^ u64::from(b)).wrapping_mul(0x0100_0000_01b3)
    });
    format!("{hash:016x}")
}

/// ของที่ชื่อขึ้นต้นด้วย start เก็บไว้ keep ชิ้นล่าสุดนับรวม mine ที่เพิ่งทำ ที่เหลือลบ
pub(super) fn keep_latest(work: &Path, start: &str, mine: &Path, keep: usize) {
    let all = std::fs::read_dir(work).into_iter().flatten().flatten();
    let mut old: Vec<(std::time::SystemTime, PathBuf)> = all
        .filter(|e| e.file_name().to_string_lossy().starts_with(start) && e.path() != mine)
        .map(|e| {
            let made = e.metadata().and_then(|m| m.modified());
            (made.unwrap_or(std::time::UNIX_EPOCH), e.path())
        })
        .collect();
    old.sort_by_key(|x| std::cmp::Reverse(x.0));
    for (_, path) in old.into_iter().skip(keep.saturating_sub(1)) {
        let _ = if path.is_dir() {
            std::fs::remove_dir_all(path)
        } else {
            std::fs::remove_file(path)
        };
    }
}

/// โฟลเดอร์ของผลตัวอย่างหนึ่งชุด
pub(super) struct Shown {
    dir: PathBuf,
}

impl Shown {
    pub(super) fn at(dir: PathBuf) -> Self {
        Self { dir }
    }

    pub(super) fn ready(&self) -> bool {
        self.dir.join(".ok").exists()
    }

    fn xml(&self) -> PathBuf {
        self.dir.join("bdn").join("prev.xml")
    }

    /// แปลง input ด้วยตัวเลือกเดียวกับตอนแปลงจริง แล้วให้ BDSup2Sub++ แปลงผลนั้นต่อเป็น BDN XML กับ PNG
    /// (palette keep resolution keep ภาพจึงเป็นพิกเซลของผลจริง รวม VobSub ที่เหลือ 4 สี)
    pub(super) fn make(
        &self,
        (tools, work): (&Path, &Path),
        req: &ImgReq,
        kind: &str,
        input: impl FnOnce(&Path) -> Result<PathBuf, String>,
        cancel: &dyn Fn() -> bool,
    ) -> Result<(), String> {
        let _ = std::fs::remove_dir_all(&self.dir);
        std::fs::create_dir_all(self.dir.join("bdn")).map_err(|e| e.to_string())?;
        let input = input(&self.dir)?;
        let cfg = work.join("bdsup2sub-cfg");
        let _ = std::fs::create_dir_all(&cfg);
        let out = self.dir.join(format!("t.{kind}"));
        let args = if req.engine == "seconv" {
            seconv_args(req, &input, &out, kind)
        } else {
            bdsup_args(req, &input, &out, kind)?
        };
        let log = run(tools, &cfg, &req.engine, &args, &|_, _| {}, cancel)?;
        if req.engine == "seconv" {
            seconv_settle(kind, &out)?;
        }
        if req.align_base {
            baseline::align(kind, &out)?;
        }
        let warns: Vec<&str> = log
            .iter()
            .map(|l| l.trim())
            .filter(|l| l.starts_with("WARNING"))
            .map(|l| l.trim_start_matches("WARNING:").trim())
            .collect();
        let _ = std::fs::write(self.dir.join("warnings.txt"), warns.join("\n"));
        let back: Vec<OsString> = vec![
            "--resolution".into(),
            "keep".into(),
            "--palette-mode".into(),
            "keep".into(),
            "--no-export-palette".into(),
            "--output".into(),
            self.xml().into(),
            out.into(),
        ];
        run(tools, &cfg, "bdsup", &back, &|_, _| {}, cancel)?;
        std::fs::write(self.dir.join(".ok"), b"").map_err(|e| e.to_string())
    }

    /// ขนาดจอกับภาพทั้งหมดของผล
    pub(super) fn events(&self) -> Result<((u32, u32), Vec<BdnEvent>), String> {
        let xml = std::fs::read_to_string(self.xml()).map_err(|_| "ทำภาพตัวอย่างไม่ได้")?;
        Ok(parse_bdn(&xml))
    }

    /// คำตอบให้หน้าจอ ภาพที่ index จาก total
    pub(super) fn answer(
        &self,
        (w, h): (u32, u32),
        ev: &BdnEvent,
        (index, total): (usize, usize),
    ) -> Result<ImgPreview, String> {
        let graphic = |(file, x, y, gw, gh): &(String, u32, u32, u32, u32)| {
            let png = std::fs::read(self.dir.join("bdn").join(file))
                .map_err(|e| format!("อ่านภาพตัวอย่างไม่ได้ {e}"))?;
            Ok(PrevGraphic {
                png: format!(
                    "data:image/png;base64,{}",
                    crate::audio::audiograph::b64(&png)
                ),
                x: *x,
                y: *y,
                w: *gw,
                h: *gh,
            })
        };
        let warnings = std::fs::read_to_string(self.dir.join("warnings.txt")).unwrap_or_default();
        Ok(ImgPreview {
            total,
            index,
            w,
            h,
            start: ev.start,
            end: ev.end,
            forced: ev.forced,
            graphics: ev
                .graphics
                .iter()
                .map(graphic)
                .collect::<Result<_, String>>()?,
            warnings: warnings
                .lines()
                .filter(|l| !l.is_empty())
                .map(str::to_string)
                .collect(),
        })
    }
}

#[cfg(test)]
#[path = "preview_kept_tests.rs"]
mod tests;
