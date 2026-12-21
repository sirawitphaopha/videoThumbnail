//! คิวชุดแสดงซับก่อนเขียนลงไฟล์ กับการแก้ชุดที่เครื่องเล่น Blu-ray ถอดไม่ทัน (BUGS ข้อ 168 · ROADMAP ข้อ 50.6)
//! พี่กันสั่ง 29 พ.ย. 2569 "ทำเลย … ไปดูซอสของ super ว่าเขาทำยังไงด้วย ขอสิ่งที่ดีสุด" · อ่านวิธีคิดจาก doc/codec.md กับ filter_events ใน encoder/engine.py ของ SUPer
//! แล้วเขียนเองตามแบบจำลองตัวถอดของมาตรฐาน ไม่ได้แปลโค้ด SUPer (สัญญา GPLv3 · ROADMAP ข้อ 50.3)
//!
//! เดิม ชุดที่ห่างจากชุดก่อนน้อยกว่าเวลาถอดยังเขียนลงไฟล์ แล้วนับไว้ว่าอาจถอดไม่ทัน
//! ใหม่ ชุดยังไม่เขียนทันที เข้าคิวก่อน พอชุดที่มีภาพหรือชุดล้างจอ k มาถึง คิดเวลาเริ่มถอดที่ต้องการ (เวลาแสดงลบเวลาถอด)
//!   ① ชุดภาพหรือชุดล้างจอก่อนหน้าที่ยังไม่ได้แสดงตอน k ต้องเริ่มถอด แปลว่าขึ้นจอสั้นกว่าเวลาถอดของ k ทิ้งชุดนั้นกับทุกชุดหลังจากนั้น
//!      ชุดยาวชนะชุดสั้น แบบ SUPer ("short-duration nodes that prevent the display of long-standing ones are dropped")
//!      ⚠️ ป้ายเอฟเฟกต์อลังการจาก ASS ที่ภาพเปลี่ยนทุกเฟรมนานหลายวินาที ทิ้งต่อกันจนบทพูดที่ขึ้นพร้อมกันหายได้ ดูคอมเมนต์ที่กฎ ① ใน push (BUGS ข้อ 174.8)
//!   ② ชุดเปลี่ยนแค่จานสีที่ภาพฐานยังอยู่ เก็บไว้ได้ เพราะไม่ใช้ตัวถอดภาพ ขยับเวลาเริ่มถอดให้ก่อน k (SUPer ทำแบบเดียวกัน) · เกินที่ตัวถอดพักได้ 8 ชุดค่อยทิ้งท้ายสุด
//!   ③ ทิ้งชุดเริ่ม epoch ไปแล้ว ชุด k ที่เป็นจุดเริ่มอ่านใน epoch นั้นเลื่อนขึ้นเป็นชุดเริ่ม epoch แทน (SUPer เรียกว่า Epoch Start squeeze)
//!      ชุดล้างจอที่ epoch ของตัวเองถูกทิ้งหมด ล้างกรอบของภาพที่ยังขึ้นอยู่แทน · ไม่มีอะไรขึ้นอยู่แล้วไม่ต้องเขียนชุดล้างจอ
//! เวลาเริ่มถอดเพิ่มขึ้นเสมอ และน้อยกว่าเวลาแสดงอย่างน้อยหนึ่งจังหวะ ตามข้อห้ามของ H.222 ที่ SUPer เขียนไว้
//! ชุดที่เก่ากว่าเวลาถอดนานสุดที่เป็นได้ ไม่มีทางขวางชุดใหม่แล้ว เขียนลงไฟล์ไปเลย คิวจึงสั้น ไม่กินหน่วยความจำ
//! ยังไม่ได้ลองกับเครื่องเล่น Blu-ray จริง (พี่กันบอกว่าไม่ต้อง) ตัวตรวจเทียบกับแบบจำลองในเทส
#![allow(
    clippy::unwrap_used,
    reason = "ของเดิมก่อนตั้งราวกั้น เก็บทีละไฟล์ จำนวนต่อไฟล์ห้ามเพิ่ม scripts/check-rust-guard.mjs BUGS ข้อ 195.4"
)]

use super::*;
use std::collections::VecDeque;
use std::io::Write;

/// ตัวถอดพักชุดที่ถอดแล้วรอแสดงได้ไม่เกิน 8 ชุด (doc/codec.md ของ SUPer "At most 8 unique display updates can be buffered")
const MAX_BUFFERED: usize = 8;

pub enum Body {
    Show {
        img: Image,
        pal_ver: u8,
        obj_ver: u8,
    },
    /// img เก็บแค่ตำแหน่งกับขนาดของภาพฐาน ไม่เก็บจุดภาพ
    Pal {
        img: Image,
        pal: Vec<[u8; 4]>,
        pal_ver: u8,
    },
    Clear,
}

/// หนึ่งชุดแสดงที่รอเขียน · epoch คือเลขของ epoch ที่ชุดนี้อยู่ (นับเองตอนสร้าง)
pub struct Pend {
    pub pts: u32,
    pub state: u8,
    pub epoch: u32,
    pub wins: Vec<(u16, u16, u16, u16)>,
    pub body: Body,
    dts: u32,
}

impl Pend {
    pub fn new(
        pts: u32,
        state: u8,
        epoch: u32,
        wins: Vec<(u16, u16, u16, u16)>,
        body: Body,
    ) -> Self {
        Pend {
            pts,
            state,
            epoch,
            wins,
            body,
            dts: 0,
        }
    }
    fn visible(&self) -> bool {
        !matches!(self.body, Body::Clear)
    }
    fn pal_only(&self) -> bool {
        matches!(self.body, Body::Pal { .. })
    }
}

/// ภาพฐานของชุดเปลี่ยนจานสี เก็บแค่ตำแหน่งกับขนาด (palette_set ใช้แค่นี้)
pub fn outline(img: &Image) -> Image {
    Image {
        objs: img
            .objs
            .iter()
            .map(|o| Obj {
                x: o.x,
                y: o.y,
                w: o.w,
                h: o.h,
                px: vec![],
            })
            .collect(),
        ..Default::default()
    }
}

/// ชุดล่าสุดที่เขียนลงไฟล์แล้ว
#[derive(Default, Clone)]
struct Done {
    dts: Option<u32>,
    epoch: Option<u32>,
    visible: bool,
    wins: Vec<(u16, u16, u16, u16)>,
    bitmap_pts: Option<u32>,
}

#[derive(Default, Debug, Clone, PartialEq)]
pub struct PlanStats {
    pub images: usize,
    pub pal_updates: usize,
    pub reused: usize,
    pub reduced: usize,
    pub merged: usize,
    pub max_colors: usize,
    /// ชุดที่ทิ้งเพราะขวางชุดถัดไป (ขึ้นจอสั้นกว่าเวลาที่ชุดถัดไปต้องใช้ถอด)
    pub dropped: usize,
    /// ชุดจุดเริ่มอ่านที่เลื่อนขึ้นเป็นชุดเริ่ม epoch เพราะชุดเริ่ม epoch เดิมถูกทิ้ง
    pub promoted: usize,
    /// ชุดที่ยังถอดไม่ทันหลังแก้แล้ว (เช่นซับเริ่มก่อนเวลาถอดตั้งแต่ต้นเรื่อง)
    pub late: usize,
}

pub struct Planner {
    q: VecDeque<Pend>,
    done: Done,
    w: u16,
    h: u16,
    fps: u8,
    bt709: bool,
    k: usize,
    comp: u16,
    horizon: u32,
    pub st: PlanStats,
}

impl Planner {
    /// k คือจำนวนสีที่ภาพได้ก่อนลด (นับภาพที่ลดสี)
    pub fn new(w: u16, h: u16, fps: u8, bt709: bool, k: usize) -> Self {
        Planner {
            q: VecDeque::new(),
            done: Done::default(),
            w,
            h,
            fps,
            bt709,
            k,
            comp: 0,
            horizon: max_decode_ticks(w, h),
            st: PlanStats::default(),
        }
    }

    /// เวลาถอดของชุด · ชุดเปลี่ยนจานสีใช้เวลาวาดทุกกรอบ ตามที่ doc/codec.md ของ SUPer แนะนำ
    fn dur(&self, p: &Pend) -> u32 {
        match &p.body {
            Body::Show { img, .. } => {
                decode_ticks(p.state, self.w, self.h, &obj_wins(img, &p.wins), &p.wins)
            }
            Body::Clear => decode_ticks(p.state, self.w, self.h, &[], &p.wins),
            Body::Pal { .. } => decode_ticks(ACQUISITION, self.w, self.h, &[], &p.wins).max(1),
        }
    }

    /// ชุดที่อยู่ก่อนตำแหน่งท้ายคิว (ในคิวหรือที่เขียนแล้ว) · (epoch, มีภาพขึ้นอยู่ไหม, กรอบ)
    fn prev(&self) -> PrevSet {
        match self.q.back() {
            Some(b) => (Some(b.epoch), b.visible(), b.wins.clone()),
            None => (self.done.epoch, self.done.visible, self.done.wins.clone()),
        }
    }
    fn prev_dts(&self) -> Option<u32> {
        self.q.back().map(|b| b.dts).or(self.done.dts)
    }

    pub fn push(&mut self, mut p: Pend, out: &mut impl Write) -> std::io::Result<()> {
        // ชุดที่เก่าเกินจะขวางชุดนี้ได้ เขียนลงไฟล์เลย
        while self
            .q
            .front()
            .is_some_and(|f| f.pts.saturating_add(self.horizon) < p.pts)
        {
            let f = self.q.pop_front().unwrap();
            self.write(f, out)?;
        }
        if p.pal_only() {
            let want = p.pts.saturating_sub(self.dur(&p));
            match self.prev_dts() {
                Some(d) if d.saturating_add(1) >= p.pts => {
                    self.st.dropped += 1;
                    return Ok(());
                }
                Some(d) => p.dts = want.max(d + 1).min(p.pts - 1),
                None => p.dts = want.min(p.pts.saturating_sub(1)),
            }
            self.q.push_back(p);
            return Ok(());
        }
        let want = loop {
            let want = p.pts.saturating_sub(self.dur(&p));
            // ① ชุดภาพหรือชุดล้างจอล่าสุดในคิวที่ยังไม่ขึ้นจอตอน k เริ่มถอด ทิ้งตั้งแต่ชุดนั้น
            // ⚠️ กรณีที่อาจเจอ (BUGS ข้อ 174.8) ซับ ASS ที่แปลงเป็น PGS แล้วมีป้ายเอฟเฟกต์อลังการ ภาพเปลี่ยนทุกเฟรมต่อเนื่องหลายวินาที
            //    และภาพใหญ่จนถอดนานกว่าหนึ่งเฟรม ชุดใหม่ทุกชุดจะทิ้งชุดก่อนหน้าต่อกันเป็นทอด เหลือแค่ชุดท้ายของช่วงที่ภาพหยุดเปลี่ยน
            //    ชุดแสดงหนึ่งชุดคือทั้งจอ บทพูดที่ขึ้นพร้อมป้ายพวกนี้จึงหายไปด้วย ซับทดสอบหนักเกินจริง 30 วินาทีเหลือ 4 ภาพ ข้าม 943 ชุด
            //    ซับแบบใกล้ของจริงยังไม่โดน ป้ายเลื่อนเดียวข้าม 1 จาก 364 คาราโอเกะกับบทพูดเฟดไม่ข้าม (scripts/check-pgs-fx-real.mjs)
            //    พี่กันเคาะ 30 พ.ย. 2569 ป้ายหายได้ แต่บทพูดห้ามหาย · ถ้าเจอจริง ทางแก้คือลดความถี่ภาพของช่วงที่ขยับ (ข้ามเฟรมแทนการทิ้งต่อกันแบบ SUPer)
            //    กับวาดใหม่เฉพาะส่วนที่ขยับให้ภาพเล็กลง ให้ชุดที่มีบทพูดได้ขึ้นจอเสมอ
            let Some(cut) = self.q.iter().rposition(|x| !x.pal_only() && x.pts > want) else {
                // ③ ปรับชุด k ให้เข้ากับชุดที่ยังอยู่
                let (ep, vis, wins) = self.prev();
                match &p.body {
                    Body::Show { .. } if p.state == ACQUISITION && ep != Some(p.epoch) => {
                        p.state = EPOCH_START;
                        self.st.promoted += 1;
                        continue;
                    }
                    Body::Clear if !vis => return Ok(()),
                    Body::Clear if ep != Some(p.epoch) => {
                        p.epoch = ep.unwrap_or(p.epoch);
                        p.wins = wins;
                        continue;
                    }
                    _ => {}
                }
                break want;
            };
            self.st.dropped += self.q.len() - cut;
            self.q.truncate(cut);
        };
        if p.pts < self.dur(&p) || self.done.bitmap_pts.is_some_and(|b| b > want) {
            self.st.late += 1;
        }
        // ② ชุดเปลี่ยนจานสีที่ขึ้นจอระหว่าง k ถอด ขยับเวลาเริ่มถอดให้ก่อน k · พักได้ไม่เกิน 8 ชุด
        let first = self
            .q
            .iter()
            .position(|x| x.dts >= want || x.pts > want)
            .unwrap_or(self.q.len());
        let base = if first == 0 {
            self.done.dts
        } else {
            Some(self.q[first - 1].dts)
        };
        while self.q.len() - first >= MAX_BUFFERED {
            self.q.pop_back();
            self.st.dropped += 1;
        }
        let mut d = base;
        let mut keep = first;
        for i in first..self.q.len() {
            let nd = d.map_or(0, |x| x + 1).min(self.q[i].dts);
            if nd >= want {
                break;
            }
            self.q[i].dts = nd;
            d = Some(nd);
            keep = i + 1;
        }
        self.st.dropped += self.q.len() - keep;
        self.q.truncate(keep);
        let floor = self.prev_dts().map_or(0, |x| x + 1);
        if floor > want {
            self.st.late += 1;
        }
        p.dts = want.max(floor).min(p.pts.saturating_sub(1));
        self.q.push_back(p);
        Ok(())
    }

    /// เขียนชุดที่เหลือในคิวทั้งหมด
    pub fn finish(&mut self, out: &mut impl Write) -> std::io::Result<()> {
        while let Some(f) = self.q.pop_front() {
            self.write(f, out)?;
        }
        Ok(())
    }

    fn write(&mut self, p: Pend, out: &mut impl Write) -> std::io::Result<()> {
        let hd = Head {
            pts: p.pts,
            dts: p.dts,
            comp: self.comp,
            w: self.w,
            h: self.h,
            fps: self.fps,
            state: p.state,
        };
        let bytes = match &p.body {
            Body::Show {
                img,
                pal_ver,
                obj_ver,
            } => {
                self.st.max_colors = self.st.max_colors.max(img.colors);
                if img.colors > self.k {
                    self.st.reduced += 1;
                }
                if img.merged {
                    self.st.merged += 1;
                }
                if p.state == ACQUISITION {
                    self.st.reused += 1;
                }
                show_set_x(&hd, img, &p.wins, *pal_ver, *obj_ver, self.bt709)
            }
            Body::Pal { img, pal, pal_ver } => {
                self.st.pal_updates += 1;
                palette_set(&hd, img, &p.wins, pal, *pal_ver, self.bt709)
            }
            Body::Clear => clear_set_x(&hd, &p.wins),
        };
        out.write_all(&bytes)?;
        let (vis, pal) = (p.visible(), p.pal_only());
        self.st.images += usize::from(vis);
        self.comp = self.comp.wrapping_add(1);
        let bitmap_pts = if pal {
            self.done.bitmap_pts
        } else {
            Some(p.pts)
        };
        self.done = Done {
            dts: Some(p.dts),
            epoch: Some(p.epoch),
            visible: vis,
            wins: p.wins,
            bitmap_pts,
        };
        Ok(())
    }
}

#[cfg(test)]
#[path = "timing_tests.rs"]
mod tests;

/// ค่าของชุดก่อนหน้า (clippy type_complexity BUGS ข้อ 500.7)
type PrevSet = (Option<u32>, bool, Vec<(u16, u16, u16, u16)>);
