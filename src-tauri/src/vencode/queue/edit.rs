//! คำสั่งแก้รายการในคิว (BUGS ข้อ 1069) · เรื่องที่กำลังทำอยู่ห้ามแก้ค่าและห้ามเอาออก
use std::collections::HashSet;
use std::path::Path;
use std::sync::Arc;

use serde::{Deserialize, Deserializer};

use super::langs::{auto_tracks, keep_langs};
use super::{EncodeItem, EncodeState, Queue, QueueProblem};
use crate::vencode::power::After;
use crate::vencode::segment::SegmentRule;
use crate::vencode::size::Estimate;
use crate::vencode::spec::{Borders, Burn, EncodeJob, EncodeSpec, TrackPick, Zone};

/// ค่าที่จะเปลี่ยน ช่องที่ไม่มีคงเดิม
#[derive(Default, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Change {
    pub spec: Option<EncodeSpec>,
    pub preset: Option<String>,
    pub preset_name: Option<String>,
    pub tracks: Option<Vec<TrackPick>>,
    pub name: Option<String>,
    /// ส่ง null คือเลิกตัดขอบ ไม่ส่งคือคงเดิม
    #[serde(deserialize_with = "sent")]
    pub crop: Option<Option<Borders>>,
    #[serde(deserialize_with = "sent")]
    pub burn: Option<Option<Burn>>,
    /// รายการว่างคือเลิกแยกช่วง
    pub zones: Option<Vec<Zone>>,
    /// ป้ายสามมิติกับ 360 องศา ว่างคือตามต้นฉบับ
    pub view: Option<String>,
    pub segments: Option<SegmentRule>,
}

/// มีช่องนี้มาในคำสั่ง แม้ค่าเป็น null
fn sent<'de, D: Deserializer<'de>, T: Deserialize<'de>>(from: D) -> Result<Option<T>, D::Error> {
    T::deserialize(from).map(Some)
}

impl Change {
    fn apply(&self, item: &mut EncodeItem) {
        if let Some(spec) = &self.spec {
            item.job.spec.clone_from(spec);
        }
        if let Some(preset) = &self.preset {
            item.preset.clone_from(preset);
        }
        if let Some(name) = &self.preset_name {
            item.preset_name.clone_from(name);
        }
        if let Some(name) = &self.name {
            item.job.name.clone_from(name);
        }
        if let Some(tracks) = &self.tracks {
            item.job.tracks.clone_from(tracks);
            // รายการว่างคือเลิกเลือกเอง กลับไปตามชุด
            item.own_tracks = !tracks.is_empty();
        }
        if let Some(crop) = self.crop {
            item.job.crop = crop;
        }
        if let Some(burn) = &self.burn {
            item.job.burn.clone_from(burn);
        }
        if let Some(zones) = &self.zones {
            item.job.zones.clone_from(zones);
        }
        if let Some(view) = &self.view {
            item.job.view.clone_from(view);
        }
        if let Some(rule) = self.segments {
            item.job.segments = rule;
        }
        auto_tracks(item);
        let picture = self.crop.is_some() || self.burn.is_some() || self.zones.is_some();
        if self.spec.is_some() || self.tracks.is_some() || picture {
            item.forget_tries();
        }
        if item.state == EncodeState::Done {
            item.back_to_wait();
        }
    }
}

impl EncodeItem {
    /// ผลที่ลองด้วยค่าเดิมใช้ไม่ได้แล้ว
    fn forget_tries(&mut self) {
        self.estimate = None;
        self.found = None;
    }

    fn back_to_wait(&mut self) {
        self.state = EncodeState::Wait;
        self.problem = None;
        self.result = None;
        self.finished = None;
        self.trashed = false;
    }

    /// ต้นฉบับอยู่ในถังขยะ แปลงใหม่ไม่ได้จนกว่าจะกู้คืน
    fn source_gone(&self) -> bool {
        self.trashed && !Path::new(&self.job.src).is_file()
    }
}

/// เรื่องที่เลือก · มีเรื่องที่กำลังทำอยู่ปนมา ไม่ทำเลยทั้งชุด ไม่แก้บางเรื่องแล้วเงียบ
fn chosen<'a>(
    items: &'a mut [EncodeItem],
    ids: &[String],
    cannot: &str,
) -> Result<Vec<&'a mut EncodeItem>, QueueProblem> {
    let ids: HashSet<&str> = ids.iter().map(String::as_str).collect();
    let list: Vec<_> = items
        .iter_mut()
        .filter(|i| ids.contains(i.id.as_str()))
        .collect();
    if let Some(busy) = list.iter().find(|i| i.state == EncodeState::Work) {
        return Err(QueueProblem::new(
            "busy",
            format!("{} กำลังทำอยู่ {cannot}", busy.title),
            vec!["หยุดเรื่องนี้ก่อน หรือรอให้เสร็จ".into()],
        ));
    }
    Ok(list)
}

/// เรื่องที่แก้แล้วแปลงใหม่ได้ · เลือกหลายเรื่องข้ามเรื่องที่ต้นฉบับอยู่ในถังขยะ ถ้ามีแต่เรื่องแบบนั้นบอกเหตุผล
fn reusable<'a>(
    items: &'a mut [EncodeItem],
    ids: &[String],
) -> Result<Vec<&'a mut EncodeItem>, QueueProblem> {
    let list = chosen(items, ids, "แก้ค่าไม่ได้")?;
    let any = !list.is_empty();
    let list: Vec<_> = list.into_iter().filter(|i| !i.source_gone()).collect();
    if any && list.is_empty() {
        return Err(QueueProblem::new(
            "trash",
            "ต้นฉบับอยู่ในถังขยะ แปลงใหม่ไม่ได้",
            vec!["กู้คืนต้นฉบับจากถังขยะของ Windows ก่อน".into()],
        ));
    }
    Ok(list)
}

impl Queue {
    pub fn set(&self, ids: &[String], change: &Change) -> Result<(), QueueProblem> {
        let stale = self.edit(|items| {
            let mut stale = vec![];
            for item in reusable(items, ids)? {
                let before = item.job.clone();
                change.apply(item);
                if !item.job.same_picture(&before) {
                    item.segments = None;
                    stale.push(item.id.clone());
                }
            }
            Ok(stale)
        })?;
        self.clear_parts(&stale);
        Ok(())
    }

    /// คืนชื่อเรื่องที่ไม่มีเสียงภาษาที่เลือกเลย จึงเก็บเสียงแทร็กแรกไว้ · เรื่องที่ยังไม่ได้อ่าน อ่านก่อน ไม่ข้ามเงียบ ๆ
    pub fn langs(
        &self,
        ids: &[String],
        audio: &[String],
        subs: &[String],
    ) -> Result<Vec<String>, QueueProblem> {
        let mut todo = self.unread()?;
        todo.retain(|(id, _)| ids.contains(id));
        self.read_many(&todo, &|| self.host.closing(), |batch| self.keep(&batch))?;
        self.edit(|items| {
            let mut kept = vec![];
            for item in reusable(items, ids)? {
                if item.source.is_none() {
                    continue;
                }
                if keep_langs(item, audio, subs) {
                    kept.push(item.title.clone());
                }
                item.forget_tries();
                if item.state == EncodeState::Done {
                    item.back_to_wait();
                }
            }
            Ok(kept)
        })
    }

    pub fn remove(&self, ids: &[String]) -> Result<(), QueueProblem> {
        self.edit(|items| {
            let gone: HashSet<String> = chosen(items, ids, "เอาออกไม่ได้")?
                .into_iter()
                .map(|i| i.id.clone())
                .collect();
            items.retain(|i| !gone.contains(&i.id));
            Ok(())
        })?;
        self.clear_parts(ids);
        Ok(())
    }

    /// ลบท่อนที่เก็บไว้ทำต่อของเรื่องนี้เพื่อเอาที่คืน เริ่มครั้งหน้าทำใหม่ทั้งเรื่อง
    pub fn forget_segments(&self, id: &str) -> Result<(), QueueProblem> {
        let ids = [id.to_string()];
        self.edit(|items| chosen(items, &ids, "ลบท่อนไม่ได้").map(|_| ()))?;
        let left = self.clear_parts(&ids);
        if left.is_empty() {
            return Ok(());
        }
        let title = "ลบท่อนที่เก็บไว้ไม่ได้";
        Err(QueueProblem::new("folder", title, left))
    }

    /// to คือตำแหน่งหลังย้าย นับจาก 0
    pub fn move_to(&self, id: &str, to: usize) -> Result<(), QueueProblem> {
        self.edit(|items| {
            if let Some(at) = items.iter().position(|i| i.id == id) {
                let item = items.remove(at);
                items.insert(to.min(items.len()), item);
            }
            Ok(())
        })
    }

    /// กลับไปรอทำใหม่ · เรื่องที่เคยอ่านไฟล์ไม่ได้ อ่านใหม่ด้วย ไดรฟ์อาจเสียบกลับแล้ว
    pub fn retry(self: &Arc<Self>, ids: &[String]) -> Result<(), QueueProblem> {
        self.edit(|items| {
            for item in reusable(items, ids)? {
                item.back_to_wait();
                item.bad = None;
                // สั่งลองใหม่ทั้งที่ค่าเดิม คือให้หาใหม่จริง ไม่ใช่ตอบว่าทำไม่ได้ซ้ำ
                item.found = item.found.take().filter(|found| found.crf.is_some());
            }
            Ok(())
        })?;
        self.read_missing();
        Ok(())
    }

    pub fn clear_done(&self) -> Result<(), QueueProblem> {
        self.edit(|items| {
            items.retain(|i| i.state != EncodeState::Done);
            Ok(())
        })
    }

    pub fn set_after(&self, after: After) -> Result<(), QueueProblem> {
        Ok(self.steer(|g| g.after = after)?)
    }

    /// จำขนาดที่คาดไว้กับเรื่องนั้น · ระหว่างที่ลองผู้ใช้เปลี่ยนค่าไปแล้ว ผลใช้ไม่ได้ ทิ้ง
    pub fn estimated(&self, id: &str, tried: &EncodeJob, made: &Estimate) {
        self.tried(id, tried, |item| item.estimate = Some(made.clone()));
    }

    /// จดผลที่ลองลงเรื่องนั้น ถ้าค่าของเรื่องยังเป็นชุดที่ลอง
    pub(super) fn tried(&self, id: &str, job: &EncodeJob, note: impl FnOnce(&mut EncodeItem)) {
        let ours = |i: &EncodeItem| i.id == id && i.job.same_work(job);
        if self.look(|g| g.items.iter().any(ours)) != Ok(true) {
            return;
        }
        // ล็อกเป็นพิษแล้วคำสั่งถัดไปของผู้ใช้บอกเอง ผลที่ลองยังส่งกลับหน้าจอตามปกติ
        let _ = self.record(|g| {
            if let Some(item) = g.items.iter_mut().find(|i| ours(i)) {
                note(item);
            }
        });
    }
}

#[cfg(test)]
#[path = "edit_tests.rs"]
mod tests;
