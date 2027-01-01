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

/// รูปที่ทำแล้วหนึ่งครั้ง กับรูปต้นทางที่ใช้ทำ
pub(super) struct Drawn {
    pub img: Arc<RgbImage>,
    pub crop: (u32, u32),
    pub from: Arc<RgbImage>,
}

impl Source {
    pub(super) fn new(img: RgbImage) -> Self {
        Self { img: Arc::new(img) }
    }
}

/// งานทำรูปไม่ถือกุญแจระหว่างคิด · เดิมถือตลอดการหมุน ย่อ และเข้ารหัส กดล้างรูประหว่างนั้นทั้งหน้าต่างค้าง (BUGS ข้อ 1526)
impl PosterState {
    pub(super) fn slots(&self, merge: bool) -> (&Mutex<Option<Source>>, &Mutex<Rendered>) {
        if merge {
            (&self.m_source, &self.m_rendered)
        } else {
            (&self.source, &self.rendered)
        }
    }

    /// รูปที่ทำจากค่านี้ไว้แล้วใช้ของเดิม ไม่มีค่อยทำ · รูปต้นทางถูกเปลี่ยนระหว่างทำ ไม่จำผลของรูปเก่า
    pub(super) fn draw(
        &self,
        merge: bool,
        geo: &Geometry,
        shrink: bool,
        render: impl FnOnce(&RgbImage, &Geometry, bool) -> (RgbImage, (u32, u32)),
    ) -> Result<Drawn, String> {
        let (source, rendered) = self.slots(merge);
        let from = {
            let cache = rendered.lock_or_recover();
            let from = source
                .lock_or_recover()
                .as_ref()
                .map(|s| s.img.clone())
                .ok_or("ยังไม่ได้เลือกรูปโปสเตอร์")?;
            if let Some((_, img, crop, _)) = cache.as_ref().filter(|c| c.0 == *geo && c.3 == shrink)
            {
                let (img, crop) = (img.clone(), *crop);
                return Ok(Drawn { img, crop, from });
            }
            from
        };
        let (img, crop) = render(&from, geo, shrink);
        let img = Arc::new(img);
        let mut cache = rendered.lock_or_recover();
        if self.still_open(merge, &from) {
            *cache = Some((geo.clone(), img.clone(), crop, shrink));
        }
        drop(cache);
        Ok(Drawn { img, crop, from })
    }

    /// รูปต้นทางที่ใช้ทำยังเป็นรูปที่เปิดอยู่ไหม
    pub(super) fn still_open(&self, merge: bool, from: &Arc<RgbImage>) -> bool {
        self.slots(merge)
            .0
            .lock_or_recover()
            .as_ref()
            .is_some_and(|s| Arc::ptr_eq(&s.img, from))
    }

    /// ล้างรูปที่เลือกไว้ · ของช่องปกในหน้าเสียงและซับแยกจากหน้าใส่โปสเตอร์
    pub(super) fn clear(&self, merge: bool) {
        let (source, rendered) = self.slots(merge);
        {
            let mut cache = rendered.lock_or_recover();
            *source.lock_or_recover() = None;
            *cache = None;
        }
        if !merge {
            *self.chosen.lock_or_recover() = None;
            self.drop_prev();
        }
    }
}
