//! แยกข้อความคำสั่งเป็นคำแบบที่ Command Prompt PowerShell และ bash เขียน (BUGS ข้อ 1075)
//! แบ็กสแลชเป็นตัวกันเฉพาะหน้าเครื่องหมายคำพูดกับท้ายบรรทัด นอกนั้นเป็นที่อยู่ของ Windows หรือค่าอย่าง deblock=-1\:-1
use super::codecs::{self, Codec};

/// โปรแกรมที่คำแรกของบรรทัดบอก
#[derive(Clone, Copy, Debug)]
pub enum Program {
    Ffmpeg,
    /// ตัวเข้ารหัสของซีพียูที่มีบรรทัดคำสั่งเอง
    Encoder(&'static Codec),
    /// ชื่อยี่ห้อการ์ดของ NVEncC QSVEncC VCEEncC
    Card(&'static str),
}

impl Program {
    pub fn of(word: &str) -> Option<Self> {
        let name = word.rsplit(['/', '\\']).next()?.to_lowercase();
        let name = name.strip_suffix(".exe").unwrap_or(&name);
        if name == "ffmpeg" {
            return Some(Self::Ffmpeg);
        }
        // ชื่อไฟล์ที่ขึ้นต้นเหมือนกันแต่มีนามสกุลไม่ใช่โปรแกรม
        if name.contains(['.', '=', ':']) {
            return None;
        }
        let cards = [
            ("nvencc", "NVIDIA"),
            ("qsvencc", "Intel"),
            ("vceencc", "AMD"),
        ];
        if let Some((_, card)) = cards.iter().find(|(tool, _)| name.starts_with(tool)) {
            return Some(Self::Card(card));
        }
        let ids = [
            ("x264", "x264"),
            ("x265", "x265"),
            ("svtav1enc", "svt-av1"),
            ("aomenc", "aom"),
            ("rav1e", "rav1e"),
            ("vvencapp", "vvenc"),
            ("vvencffapp", "vvenc"),
        ];
        let (_, id) = ids.iter().find(|(tool, _)| name.starts_with(tool))?;
        codecs::find(id).map(Self::Encoder)
    }
}

/// คำของแต่ละคำสั่ง · ตัดที่ท่อ ที่ตัวต่อคำสั่ง และที่ขึ้นบรรทัดใหม่ด้วยชื่อโปรแกรม
pub fn lines(text: &str) -> Vec<Vec<String>> {
    let mut all = Splitter::default();
    let mut chars = text.chars().peekable();
    let mut quote = None;
    while let Some(c) = chars.next() {
        let next = chars.peek().copied();
        match (quote, c) {
            (Some('"') | None, '\\') if next == Some('"') => {
                all.push('"');
                chars.next();
            }
            (Some(q), _) if c == q => quote = None,
            (Some(_), _) => all.push(c),
            // ต่อบรรทัดของ bash cmd และ PowerShell
            (None, '\\' | '^' | '`') if matches!(next, Some('\n' | '\r')) => {
                while chars.next_if(|n| matches!(n, '\n' | '\r')).is_some() {}
                all.end_word();
            }
            (None, '"') => {
                quote = Some('"');
                all.open = true;
            }
            (None, '\'') if all.word.is_empty() || all.word.ends_with('=') => {
                quote = Some('\'');
                all.open = true;
            }
            (None, '\n') => {
                all.end_word();
                all.fresh_line = true;
            }
            (None, '|') => all.end_line(),
            (None, '&' | ';') if all.word.is_empty() && !all.open => all.end_line(),
            (None, _) if c.is_whitespace() => all.end_word(),
            (None, _) => all.push(c),
        }
    }
    all.end_line();
    all.lines
}

#[derive(Default)]
struct Splitter {
    lines: Vec<Vec<String>>,
    line: Vec<String>,
    word: String,
    /// คำที่เปิดเครื่องหมายคำพูดแล้ว ว่างก็นับเป็นคำ
    open: bool,
    fresh_line: bool,
}

impl Splitter {
    fn push(&mut self, c: char) {
        self.word.push(c);
        self.open = true;
    }

    fn end_word(&mut self) {
        if !self.open {
            return;
        }
        self.open = false;
        let word = std::mem::take(&mut self.word);
        let first = std::mem::take(&mut self.fresh_line) || self.line.is_empty();
        // เครื่องหมายหน้าบรรทัดที่คัดลอกติดมา
        if first && matches!(word.as_str(), "$" | ">" | "#") {
            return;
        }
        if first && Program::of(&word).is_some() {
            self.flush();
        }
        self.line.push(word);
    }

    fn end_line(&mut self) {
        self.end_word();
        self.flush();
    }

    fn flush(&mut self) {
        if !self.line.is_empty() {
            self.lines.push(std::mem::take(&mut self.line));
        }
    }
}
