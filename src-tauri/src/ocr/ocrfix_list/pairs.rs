//! คู่แก้ที่ผู้ใช้เพิ่ม กับตัวเลือกจากคู่ตัวอักษร (แบ่งจาก ocrfix_list.rs BUGS ข้อ 850)

use super::*;
use crate::ocr::userdict::insert_in;

impl ReplaceList {
    /// ตัวเลือกจากคู่ PartialWords (ตัวเอียงอ่าน l เป็น i) · ภาษาเดนมาร์ก อังกฤษ สวีเดน ตัดตัวเลือกที่มีพยัญชนะเดี่ยว · ตาม CreateGuessesFromLetters
    pub fn guesses_from_letters(&self, word: &str, lang3: &str) -> Vec<String> {
        let mut list: Vec<String> = vec![];
        let add = |list: &mut Vec<String>, g: String| {
            if !g.is_empty() && !list.contains(&g) {
                list.push(g);
            }
        };
        let wc: Vec<char> = word.chars().collect();
        let mut prev = 0;
        for (letter, rep) in &self.partial_words {
            let lc: Vec<char> = letter.chars().collect();
            let at = |s: &[char], i: usize| s.len() >= i + lc.len() && s[i..i + lc.len()] == lc[..];
            let splice = |s: &[char], i: usize| -> String {
                s[..i].iter().collect::<String>()
                    + rep
                    + &s[i + lc.len()..].iter().collect::<String>()
            };
            let mut idx = vec![];
            for i in 0..=(wc.len().saturating_sub(lc.len())) {
                if wc.len() < lc.len() {
                    break;
                }
                if at(&wc, i) {
                    if !(i == wc.len() - lc.len() && !rep.contains(' ')) {
                        idx.push(i);
                    }
                    add(&mut list, splice(&wc, i));
                }
            }
            if idx.len() > 1 {
                if !rep.contains(' ') {
                    let mut multi: Vec<char> = wc.clone();
                    for &i in idx.iter().rev() {
                        let s = splice(&multi, i);
                        multi = s.chars().collect();
                        add(&mut list, s);
                    }
                    add(&mut list, word.replace(letter.as_str(), rep));
                }
            } else if !idx.is_empty() {
                add(&mut list, word.replace(letter.as_str(), rep));
            }
            for &i in idx.iter().rev() {
                if i > 1 && i + 2 < wc.len() {
                    add(&mut list, splice(&wc, i));
                }
            }
            for g in 0..prev {
                let pg: Vec<char> = list[g].chars().collect();
                for i in 0..=(pg.len().saturating_sub(lc.len())) {
                    if pg.len() >= lc.len() && at(&pg, i) {
                        let s = splice(&pg, i);
                        add(&mut list, s);
                    }
                }
            }
            prev = list.len();
        }
        if !matches!(lang3, "dan" | "eng" | "swe") {
            return list;
        }
        list.into_iter().filter(|s| s.split(' ').all(|w| { let mut it = w.chars(); !matches!((it.next(), it.next()), (Some(c), None) if c.is_alphabetic() && !"aeiouæøåöüäAEIOUÆØÅÖÜÄ".contains(c)) })).collect()
    }

    /// คู่แก้ที่ผู้ใช้เพิ่ม · มีเว้นวรรคเป็นส่วนของบรรทัด ไม่มีเป็นทั้งคำ · บันทึกลงไฟล์ของผู้ใช้ · ตาม AddWordOrPartial
    /// คืน false เมื่อมีคู่เดียวกันอยู่แล้ว · คำเดิมที่เคยแก้เป็นคำอื่น แทนด้วยคำใหม่ทั้งในงานและในไฟล์ · เขียนไฟล์ไม่ได้คืนผิดพลาด
    /// (ผู้ช่วยตรวจทาน R13 · เดิมคู่แรกชนะตลอด และเขียนไม่ได้ก็ตอบว่าสำเร็จ)
    pub fn add_word_or_partial(&mut self, from: &str, to: &str) -> Result<bool, String> {
        let (section, element) = if from.contains(' ') {
            ("PartialLines", "LinePart")
        } else {
            ("WholeWords", "Word")
        };
        let mut doc =
            crate::ocr::userdict::read_or_new(&self.user_file, "<ReplaceList></ReplaceList>")?;
        match load_pairs(&doc, section, true)
            .into_iter()
            .find(|p| p.0 == from)
        {
            Some(p) if p.1 == to => return Ok(false),
            Some(_) => remove_items(&mut doc, section, from),
            None => {}
        }
        let item = format!(
            "<{element} from=\"{}\" to=\"{}\" />",
            crate::ocr::ocrfix_words::xml_escape(from).replace('"', "&quot;"),
            crate::ocr::ocrfix_words::xml_escape(to).replace('"', "&quot;")
        );
        if doc.contains(&format!("<{section}")) {
            insert_in(&mut doc, section, &item)?;
        } else {
            let root = if doc.contains("<OCRFixReplaceList") {
                "OCRFixReplaceList"
            } else {
                "ReplaceList"
            };
            insert_in(&mut doc, root, &format!("<{section}>{item}</{section}>"))?;
        }
        if let Some(d) = self.user_file.parent() {
            std::fs::create_dir_all(d)
                .map_err(|e| format!("สร้างโฟลเดอร์ {} ไม่ได้ {e}", d.display()))?;
        }
        let part = PathBuf::from(format!("{}.partial", self.user_file.display()));
        std::fs::write(&part, &doc)
            .map_err(|e| format!("เขียนไฟล์ {} ไม่ได้ {e}", self.user_file.display()))?;
        crate::app::outfile::replace_often(&part, &self.user_file)?;
        // ลงไฟล์ได้แล้วค่อยใช้ในงาน
        let list = if from.contains(' ') {
            &mut self.partial_lines
        } else {
            &mut self.words
        };
        match list.iter_mut().find(|p| p.0 == from) {
            Some(p) => p.1 = to.into(),
            None => list.push((from.into(), to.into())),
        }
        Ok(true)
    }
}
