//! ตัดสินไฟล์ที่ตัวเฝ้าเห็น ไฟล์นิ่งแล้วสั่งอ่าน ยังคัดลอกอยู่ให้รอ หรือข้าม · ตรรกะล้วน แยกจากของจริงให้เทสได้ (watch_tests.rs)
//! แยกจาก library/watch.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R1 (BUGS ข้อ 977.1) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด · key เปิดให้ watch.rs ใช้ต่อ
use super::*;

/// สถานะของไฟล์ที่รอตัดสิน
#[derive(Debug, Clone)]
pub(crate) struct Pending {
    pub last_event: Instant,
    pub last_size: Option<u64>,
    pub busy_since: Option<Instant>,
}

impl Pending {
    pub(crate) fn new(now: Instant) -> Self {
        Self {
            last_event: now,
            last_size: None,
            busy_since: None,
        }
    }
}

/// ของจริงบนดิสก์ตอนตัดสิน
#[derive(Debug, Clone, Copy, PartialEq)]
pub(crate) enum Probe {
    Missing,
    Dir,
    File { size: u64, mtime: i64, busy: bool },
}

/// คลังรู้จักที่อยู่นี้แค่ไหน
#[derive(Debug, Clone, Copy, PartialEq)]
pub(crate) enum Known {
    /// มีในคลัง ขนาดกับเวลาตรงกับที่จด (โปรแกรมจดเองแล้ว หรือไม่มีอะไรเปลี่ยนจริง)
    Same,
    /// มีในคลัง หรือมีหนังในคลังอยู่ใต้โฟลเดอร์นี้
    Listed,
    No,
}

#[derive(Debug, PartialEq)]
pub(crate) enum Verdict {
    Wait,
    Drop,
    Scan,
    /// โฟลเดอร์ใหม่ เอาไฟล์หนังข้างในมารอตัดสินทีละไฟล์ (โฟลเดอร์ที่กำลังคัดลอกเข้ามา ไฟล์ข้างในยังไม่ครบ)
    Expand,
}

/// ตัดสินไฟล์หนึ่งไฟล์ · แยกจากของจริงให้เทสได้ (watch_tests.rs)
pub(crate) fn judge(
    st: &mut Pending,
    now: Instant,
    probe: Probe,
    own: bool,
    known: Known,
) -> Verdict {
    if own {
        return Verdict::Drop;
    }
    if now.duration_since(st.last_event) < QUIET {
        return Verdict::Wait;
    }
    match probe {
        Probe::Missing => {
            if known == Known::No {
                Verdict::Drop
            } else {
                Verdict::Scan
            }
        }
        Probe::Dir => Verdict::Expand,
        Probe::File { size, busy, .. } => {
            if known == Known::Same {
                return Verdict::Drop;
            }
            // ขนาดยังเปลี่ยน หรือเพิ่งเห็นครั้งแรก รออีกหนึ่งช่วง (ไฟล์ที่กำลังคัดลอกโตขึ้นเรื่อย ๆ)
            if st.last_size != Some(size) {
                st.last_size = Some(size);
                st.last_event = now;
                return Verdict::Wait;
            }
            if busy {
                // เริ่มนับช่วงเงียบใหม่ ไฟล์ที่โปรแกรมอื่นถืออยู่เช็กซ้ำทุก QUIET ไม่ใช่ทุกวินาที
                // เดิมไม่เลื่อน ตัวทำงานเช็กไฟล์กับคลังทุกวินาทีนานถึง 6 ชั่วโมง (BUGS ข้อ 334.2 รายงาน Gemini ข้อ 6)
                st.last_event = now;
                let since = *st.busy_since.get_or_insert(now);
                return if now.duration_since(since) > GIVE_UP {
                    Verdict::Drop
                } else {
                    Verdict::Wait
                };
            }
            Verdict::Scan
        }
    }
}

pub(crate) fn is_video(p: &Path) -> bool {
    p.extension()
        .is_some_and(|e| ACCEPTED.contains(&e.to_string_lossy().to_lowercase().as_str()))
}

/// เหตุการณ์ที่ควรสนใจ · ไฟล์หนังทุกแบบยกเว้นแค่เปิดอ่าน (ตัวอ่านโฟลเดอร์กับตัวเล่นหนังเปิดอ่านตลอด)
/// อย่างอื่นสนเฉพาะสร้าง ย้าย ลบ เผื่อเป็นโฟลเดอร์ทั้งก้อน · โฟลเดอร์ที่แค่ของข้างในเปลี่ยนไม่นับ
pub(crate) fn wanted(kind: &EventKind, p: &Path) -> bool {
    if is_video(p) {
        return !matches!(kind, EventKind::Access(_));
    }
    matches!(
        kind,
        EventKind::Create(_) | EventKind::Remove(_) | EventKind::Modify(ModifyKind::Name(_))
    )
}

pub(super) fn key(p: &Path) -> String {
    p.to_string_lossy().to_lowercase()
}

/// เหตุการณ์นี้บอกว่าโฟลเดอร์หนังทั้งโฟลเดอร์หายไปจากที่เดิมไหม
pub(crate) fn lost_root(kind: &EventKind, paths: &[PathBuf], roots: &[String]) -> bool {
    matches!(
        kind,
        EventKind::Remove(_) | EventKind::Modify(ModifyKind::Name(_))
    ) && paths.iter().any(|p| {
        let gone = key(p);
        roots
            .iter()
            .any(|root| root.trim_end_matches('\\').to_lowercase() == gone)
    })
}

/// ไล่ดูทั้งคลังเองเมื่อ Windows แจ้งไม่ครบหรือไดรฟ์กลับมา (BUGS ข้อ 1526)
/// ไฟล์ที่ยังคัดลอกอยู่รอตัดสินทีละไฟล์เหมือนเดิม ทุกไฟล์นิ่งแล้วจึงสั่งอ่านครั้งเดียว ไฟล์ที่ถูกลบรู้จากการอ่านครั้งนั้น
#[derive(Debug, Default)]
pub(crate) struct Sweep {
    asked: Option<Instant>,
    looking: bool,
}

impl Sweep {
    /// ขอซ้ำระหว่างที่ยังแจ้งไม่ครบ เลื่อนไปจนเงียบ
    pub(crate) fn ask(&mut self, now: Instant) {
        self.asked = Some(now);
    }

    /// เงียบครบแล้ว เริ่มไล่ดูได้ · จริงครั้งเดียวต่อการขอหนึ่งชุด
    pub(crate) fn start(&mut self, now: Instant) -> bool {
        let quiet = self.asked.is_some_and(|t| now.duration_since(t) >= QUIET);
        if quiet {
            (self.asked, self.looking) = (None, true);
        }
        quiet
    }

    /// ไล่ครบและไม่มีไฟล์ไหนรออยู่ สั่งอ่านโฟลเดอร์ได้
    pub(crate) fn finish(&mut self, settled: bool) -> bool {
        settled && std::mem::take(&mut self.looking)
    }
}
