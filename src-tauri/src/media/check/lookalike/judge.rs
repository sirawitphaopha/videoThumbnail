//! ผลการเทียบ จำว่าเรื่องไหนเทียบกับเรื่องอื่นครบแล้ว และคู่ไหนตรงกัน (AUDIT encode ข้อ 57)
//! เดิมจำทุกคู่ที่เทียบรวมคู่ที่ไม่ตรงด้วยที่อยู่เต็มสองเส้น คลังพันเรื่องคือหลายแสนคู่ และไล่ใหม่ทุกคู่ทุกครั้งที่หน้าจอถาม
use std::collections::{HashMap, HashSet};

use super::keep::pair_key;
use super::looks::{LENGTH, Look, same_film};

/// เรื่องหนึ่งพร้อมลายที่ตัดเพลงเปิดออกแล้ว
#[derive(Clone, Debug)]
pub struct Item {
    pub key: String,
    pub stamp: String,
    pub duration: f64,
    pub looks: Vec<Look>,
}

impl Item {
    /// ยาวต่างกันเกินไปไม่มีทางเป็นเรื่องเดียวกัน ไม่ต้องเทียบ
    fn near(&self, other: &Self) -> bool {
        let long = self.duration.max(other.duration);
        self.key != other.key && (self.duration - other.duration).abs() <= LENGTH * long
    }

    /// ตรงกันแล้วได้กุญแจของคู่กับเวลาของภาพเดียวกัน ลำดับเดียวกับกุญแจ
    fn same(&self, other: &Self) -> Option<([String; 2], [f64; 2])> {
        let (a, b) = if self.key <= other.key {
            (self, other)
        } else {
            (other, self)
        };
        let same = same_film(&a.looks, &b.looks, [a.duration, b.duration])?;
        Some((pair_key(&a.key, &b.key), same.at))
    }
}

#[derive(Default)]
pub struct Judged {
    /// เรื่องที่เทียบกับทุกเรื่องที่รู้จักแล้ว กับลายของไฟล์ตอนที่เทียบ
    done: HashMap<String, String>,
    pub pairs: HashMap<[String; 2], [f64; 2]>,
}

impl Judged {
    pub fn knows(&self, key: &str, stamp: &str) -> bool {
        self.done.get(key).is_some_and(|known| known == stamp)
    }

    /// ผลของเรื่องนี้แทนที่ผลเดิมของไฟล์ก่อนแก้
    pub fn learn(&mut self, item: &Item, found: Vec<([String; 2], [f64; 2])>) {
        self.pairs.retain(|pair, _| !pair.contains(&item.key));
        self.pairs.extend(found);
        self.done.insert(item.key.clone(), item.stamp.clone());
    }
}

/// คู่ที่ตรงกับเรื่องนี้ในหมู่ others
pub fn matches<'a>(
    item: &Item,
    others: impl Iterator<Item = &'a Item>,
) -> Vec<([String; 2], [f64; 2])> {
    others
        .filter(|other| item.near(other))
        .filter_map(|other| item.same(other))
        .collect()
}

/// เทียบเรื่องที่ยังไม่เคยเทียบทีละเรื่อง · tell ได้ผลของเรื่องที่เพิ่งเสร็จ คืนเท็จคือเลิก
pub fn catch_up(
    items: &[Item],
    known: impl Fn(&Item) -> bool,
    mut tell: impl FnMut(&Item, Vec<([String; 2], [f64; 2])>) -> bool,
) {
    let (old, new): (Vec<&Item>, Vec<&Item>) = items.iter().partition(|item| known(item));
    let mut seen: HashSet<&str> = old.iter().map(|item| item.key.as_str()).collect();
    for item in new {
        let others = items
            .iter()
            .filter(|other| seen.contains(other.key.as_str()));
        let found = matches(item, others);
        if !tell(item, found) {
            return;
        }
        seen.insert(&item.key);
    }
}

#[cfg(test)]
#[path = "judge_tests.rs"]
mod tests;
