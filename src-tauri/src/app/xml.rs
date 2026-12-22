//! อ่าน XML ด้วย crate quick-xml (ห้องสมุด Rust) แทนตัวหาข้อความที่เขียนเอง (BUGS ข้อ 313.2 · ROADMAP 62.5.4)
//! ใช้กับรายการคำของตัวแก้ OCR (ocr/ocrfix_words.rs ocr/userdict.rs) รายการแก้คำของ Subtitle Edit (ocr/ocrfix_list.rs)
//! และซับภาพ BDN XML (subtitle/imgconv/preview.rs) · ตัวเดิมหาข้อความ <แท็ก> ตรง ๆ พลาดเมื่อมีคอมเมนต์ CDATA
//! เลขอักขระแบบ &#x0E01; แอตทริบิวต์ใช้เครื่องหมายคำพูดเดี่ยว หรือชื่อไฟล์มี &amp;
//! ตัวเขียนไฟล์ของผู้ใช้ยังแทรกข้อความแบบเดิม ไฟล์ที่ผู้ใช้จัดหน้าไว้ไม่ถูกจัดใหม่ทั้งไฟล์
use quick_xml::Reader;
use quick_xml::escape::resolve_predefined_entity;
use quick_xml::events::{BytesStart, Event};

/// แท็กหนึ่งตัวในเอกสาร
#[derive(Debug, Clone, Default, PartialEq)]
pub struct Elem {
    pub name: String,
    /// แอตทริบิวต์ตามลำดับในไฟล์ ถอดตัวหนีแล้ว
    pub attrs: Vec<(String, String)>,
    /// ข้อความตรงในแท็ก (รวม CDATA ไม่รวมข้อความในแท็กลูก) ตัดช่องว่างหัวท้าย ถอดตัวหนีแล้ว
    pub text: String,
    /// ชื่อแท็กที่ครอบอยู่ จากนอกสุดเข้ามา
    pub parents: Vec<String>,
    /// ตำแหน่งของแท็กแม่ในรายการที่ elements คืน
    pub up: Option<usize>,
}

impl Elem {
    pub fn attr(&self, k: &str) -> Option<String> {
        self.attrs.iter().find(|a| a.0 == k).map(|a| a.1.clone())
    }
    pub fn inside(&self, tag: &str) -> bool {
        self.parents.iter().any(|p| p == tag)
    }
    pub fn parent(&self) -> Option<&str> {
        self.parents.last().map(String::as_str)
    }
}

/// ถอดตัวหนี (&amp; &lt; &#10; &#xD; …) · ข้อความที่ถอดไม่ได้คืนตามเดิม
pub fn unescape(s: &str) -> String {
    quick_xml::escape::unescape(s).map_or_else(|_| s.to_string(), std::borrow::Cow::into_owned)
}

/// ใส่ตัวหนีให้ใช้ในข้อความหรือค่าแอตทริบิวต์ได้ (& < > " ')
pub fn escape(s: &str) -> String {
    quick_xml::escape::escape(s).into_owned()
}

fn make(e: &BytesStart, stack: &[usize], out: &[Elem]) -> Elem {
    let attrs = e
        .attributes()
        .with_checks(false)
        .flatten()
        // ถอดตัวหนีอย่างเดียว ไม่แปลงแท็บกับขึ้นบรรทัดเป็นเว้นวรรค ค่าเหมือนตัวเดิม (นิพจน์ในรายการแก้คำ OCR ต้องได้ตามที่เขียน)
        .map(|a| (a.key.as_ref().to_string(), unescape(&a.value)))
        .collect();
    Elem {
        name: e.name().as_ref().to_string(),
        attrs,
        text: String::new(),
        parents: stack.iter().map(|&i| out[i].name.clone()).collect(),
        up: stack.last().copied(),
    }
}

/// ทุกแท็กในเอกสารตามลำดับที่เปิด · เอกสารพังกลางทางคืนเท่าที่อ่านได้
/// ไม่ตรวจว่าแท็กปิดตรงชื่อแท็กเปิด ไฟล์รายการคำที่ผู้ใช้แก้มือมักพังนิดหน่อย ตัวเดิมก็ยอม
pub fn elements(doc: &str) -> Vec<Elem> {
    let mut r = Reader::from_str(doc);
    r.config_mut().check_end_names = false;
    let mut out: Vec<Elem> = vec![];
    let mut stack: Vec<usize> = vec![];
    let push_text = |out: &mut Vec<Elem>, stack: &[usize], s: &str| {
        if let Some(&i) = stack.last() {
            out[i].text.push_str(s);
        }
    };
    loop {
        match r.read_event() {
            Ok(Event::Start(e)) => {
                let el = make(&e, &stack, &out);
                out.push(el);
                stack.push(out.len() - 1);
            }
            Ok(Event::Empty(e)) => {
                let el = make(&e, &stack, &out);
                out.push(el);
            }
            Ok(Event::End(_)) => {
                if let Some(i) = stack.pop() {
                    out[i].text = out[i].text.trim().to_string();
                }
            }
            Ok(Event::Text(t)) => push_text(&mut out, &stack, &t.xml10_content()),
            Ok(Event::CData(c)) => push_text(&mut out, &stack, &c.xml10_content()),
            Ok(Event::GeneralRef(g)) => {
                let s = match g.resolve_char_ref() {
                    Ok(Some(ch)) => ch.to_string(),
                    _ => {
                        let name = g.xml10_content();
                        resolve_predefined_entity(&name)
                            .map_or_else(|| format!("&{name};"), str::to_string)
                    }
                };
                push_text(&mut out, &stack, &s);
            }
            Ok(Event::Eof) | Err(_) => break,
            Ok(_) => {}
        }
    }
    for i in stack {
        out[i].text = out[i].text.trim().to_string();
    }
    out
}

#[cfg(test)]
#[path = "xml_tests.rs"]
mod tests;
