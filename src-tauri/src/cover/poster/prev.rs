//! จำรูปที่กดใช้ไว้ก่อนเปิดรูปใหม่ ยกเลิกหน้าครอปของรูปใหม่แล้วคืน (AUDIT ข้อ 42)
//! แยกจาก mod.rs ตามเกณฑ์ไฟล์ยาว 450 บรรทัด
use super::*;
use crate::app::lock::LockExt;

/// รูปเดิม ไบต์ที่กดใช้ และไฟล์ภาพตัวอย่างของหน้าครอปเดิม
pub(super) struct Prev {
    source: Source,
    chosen: (Vec<u8>, String),
    src_preview: Option<PathBuf>,
}

impl PosterState {
    /// ทิ้งรูปที่จำไว้คืน พร้อมลบภาพตัวอย่างของมัน
    pub(super) fn drop_prev(&self) {
        if let Some(p) = self.prev.lock_or_recover().take()
            && let Some(f) = p.src_preview
        {
            let _ = std::fs::remove_file(f);
        }
    }
    /// ใส่รูปที่เปิดใหม่ลงช่องของหน้าใส่โปสเตอร์ แล้วจำรูปเดิมไว้คืน
    /// สลับทีเดียวใต้กุญแจของรูปที่ทำแล้ว ลำดับกุญแจเดียวกับ poster_render (rendered แล้ว source) คำสั่งทำรูปที่วิ่งอยู่จึงเห็นรูปเดิมหรือรูปใหม่เสมอ
    /// เดิมยกรูปเดิมออกก่อนแล้วค่อยใส่รูปใหม่ คำสั่งทำรูปที่วิ่งตรงช่วงนั้นเห็นช่องว่าง ตอบว่ายังไม่ได้เลือกรูปโปสเตอร์ (BUGS ข้อ 174.14)
    pub(super) fn open_source(&self, new: Source) {
        let old = {
            let mut cache = self.rendered.lock_or_recover();
            let old = self.source.lock_or_recover().replace(new);
            *cache = None;
            old
        };
        self.stash_for_open(old);
    }
    /// ก่อนเปิดรูปใหม่ในหน้าใส่โปสเตอร์ · มีรูปที่กดใช้อยู่ จำทั้งรูปเดิม ไบต์ และภาพตัวอย่างไว้คืน
    /// ไม่มีรูปที่กดใช้ (เปิดรูปใหม่ซ้อนจากหน้าครอปที่ยังไม่กดใช้) คงของที่จำไว้เดิม ทิ้งรูปที่ยังไม่ได้ใช้
    /// old คือรูปเดิมที่ poster_open สลับออกจากช่องแล้ว (BUGS ข้อ 174.14 · เดิมยกออกจากช่องเองตรงนี้ ช่องว่างอยู่ชั่วขณะ)
    fn stash_for_open(&self, old: Option<Source>) {
        let chosen = self.chosen.lock_or_recover().take();
        if let (Some(chosen), Some(source)) = (chosen, old) {
            self.drop_prev();
            let src_preview = self.previews.lock_or_recover().remove("src");
            *self.prev.lock_or_recover() = Some(Prev {
                source,
                chosen,
                src_preview,
            });
        }
    }
    /// คืนรูปที่จำไว้ · ไม่มีอะไรให้คืนตอบ false
    pub(super) fn restore_prev(&self) -> bool {
        let Some(p) = self.prev.lock_or_recover().take() else {
            return false;
        };
        *self.rendered.lock_or_recover() = None;
        *self.source.lock_or_recover() = Some(p.source);
        *self.chosen.lock_or_recover() = Some(p.chosen);
        if let Some(f) = p.src_preview {
            self.keep_preview("src", f);
        }
        true
    }
}
