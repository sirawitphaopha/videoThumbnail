//! แผนแก้ไฟล์แนบตอนเปลี่ยนปกใน MKV เดิม · ตัวคิดล้วน ไม่แตะไฟล์ เทสได้
//! AUDIT-2026-12-12 ข้อ 81 (BUGS ข้อ 482.6 พี่กันสั่ง "ทำต่อ") ใช้ --replace-attachment แทนลบแล้วเพิ่ม
//! แบบ MKVToolNix คงตำแหน่งกับ UID ของไฟล์แนบ โปรแกรมเล่นหรือ Jellyfin ที่จำปกด้วย UID ไม่ต้องอ่านใหม่
//! ทุกคำสั่งชี้ไฟล์แนบด้วยเลขตามที่ mkvmerge -J บอก (เลขของไฟล์ก่อนแก้ ลองจริงกับ mkvpropedit 82 แล้ว ลบเลข 1 แทนเลข 2 ลบเลข 3 ในคำสั่งเดียว เลขไม่เลื่อน)
//! เดิมชี้ด้วยชื่อ ไฟล์ที่มีปกชื่อซ้ำกันสองอันจะลบทั้งคู่
use std::ffi::OsString;
use std::path::Path;

/// ปกเดิมหนึ่งอัน ชื่อ แนวนอนไหม เลขไฟล์แนบ
#[derive(Clone, Debug, PartialEq)]
pub(crate) struct OldAtt {
    pub name: String,
    pub land: bool,
    pub id: u64,
}

/// จะทำอะไรกับไฟล์แนบเดิม
#[derive(Debug, Default, PartialEq)]
pub(crate) struct CoverPlan {
    /// ปกแนวเดียวกับรูปใหม่อันแรก แทนที่ด้วยรูปใหม่ คง UID
    pub replace: Option<u64>,
    /// ปกแนวเดียวกันที่เกิน กับปกแนวนอนชื่อ cover ที่ซ้ำกับ cover_land
    pub delete: Vec<u64>,
    /// ปกแนวนอนเก่าที่ชื่อ cover ตอนใส่ปกตั้ง เปลี่ยนชื่อเป็น cover_land ไม่ลบ
    pub rename: Option<(u64, String)>,
    /// ปกอีกแนวยังอยู่ในไฟล์
    pub keep_other: bool,
}

impl CoverPlan {
    /// เลขไฟล์แนบที่ภาพเดิมจะหายจากไฟล์ (แทนที่หรือลบ) ต้องเก็บสำเนาไว้ก่อน (ข้อ 77)
    pub fn lost(&self) -> Vec<u64> {
        self.replace
            .iter()
            .chain(self.delete.iter())
            .copied()
            .collect()
    }
}

fn stem(name: &str) -> String {
    crate::media::probe::att_stem(name)
}

/// คิดแผนจากปกเดิมทุกอัน (ชื่อ cover.* กับ cover_land.*) กับแนวของรูปใหม่
pub(crate) fn plan_cover(olds: &[OldAtt], land: bool) -> CoverPlan {
    let mut same = olds.iter().filter(|o| o.land == land);
    let replace = same.next().map(|o| o.id);
    let mut delete: Vec<u64> = same.map(|o| o.id).collect();
    let others: Vec<&OldAtt> = olds.iter().filter(|o| o.land != land).collect();
    let mut rename = None;
    if !land {
        let has_land_name = others.iter().any(|o| stem(&o.name) == "cover_land");
        for o in others.iter().filter(|o| stem(&o.name) == "cover") {
            if has_land_name || rename.is_some() {
                delete.push(o.id);
            } else {
                let ext = Path::new(&o.name)
                    .extension()
                    .map(|e| e.to_string_lossy().to_lowercase())
                    .unwrap_or_else(|| "jpg".into());
                rename = Some((o.id, format!("cover_land.{ext}")));
            }
        }
    }
    let keep_other = !others.is_empty();
    CoverPlan {
        replace,
        delete,
        rename,
        keep_other,
    }
}

/// อาร์กิวเมนต์ของ mkvpropedit ตามแผน · ชื่อกับชนิดมาก่อนคำสั่งแนบหรือแทนที่เสมอ (TECH-REVIEW ข้อ 2)
pub(crate) fn propedit_args(
    src: &Path,
    plan: &CoverPlan,
    cover_name: &str,
    mime: &str,
    cover_file: &Path,
) -> Vec<OsString> {
    let mut args: Vec<OsString> = vec![src.as_os_str().to_owned()];
    for id in &plan.delete {
        args.push("--delete-attachment".into());
        args.push(id.to_string().into());
    }
    if let Some((id, to)) = &plan.rename {
        args.extend([
            "--attachment-name".into(),
            to.into(),
            "--update-attachment".into(),
            id.to_string().into(),
        ]);
    }
    args.extend([
        "--attachment-name".into(),
        cover_name.into(),
        "--attachment-mime-type".into(),
        mime.into(),
    ]);
    match plan.replace {
        // เลข:ที่อยู่ไฟล์ · ที่อยู่ที่มีโคลอนของไดรฟ์ (C:\) ใช้ได้ ตัวอ่านแยกที่โคลอนแรกหลังเลข (ลองจริงแล้ว)
        Some(id) => {
            let mut spec = OsString::from(format!("{id}:"));
            spec.push(cover_file.as_os_str());
            args.extend(["--replace-attachment".into(), spec]);
        }
        None => args.extend(["--add-attachment".into(), cover_file.as_os_str().to_owned()]),
    }
    args
}
