//! ช่วงที่ตัดได้จริงเมื่อไม่เข้ารหัสใหม่ คิดจากลำดับแพ็กเก็ตในไฟล์ (BUGS ข้อ 1112 · แผน encode ชั้น 2.5) · ฟังก์ชันล้วน ไม่แตะไฟล์
//! เริ่มได้ที่คีย์เฟรมเท่านั้น · จบได้เฉพาะจุดที่คัดลอกถึงเฟรมนั้นแล้วไม่มีเฟรมหลังจากนั้นติดมา เฟรม B ใช้เฟรมที่อยู่หลังมันมาถอด
//! จบกลางกลุ่มแล้วได้เฟรมเกินมาพร้อมช่องโหว่ จึงเลื่อนปลายช้าลงไปจุดแรกที่จบได้ ไม่เกินสี่เฟรมในไฟล์ที่ลองทุกไฟล์

/// เวลาในตารางเฟรมตัดเศษเป็นมิลลิวินาที เวลาในไฟล์ละเอียดกว่า · เฟรมที่ห่างกันน้อยสุดในหนัง 240 เฟรมต่อวินาทีคือ 4 มิลลิวินาที
pub const SLACK: f64 = 0.0015;

/// หนึ่งเฟรมที่บีบอยู่ในไฟล์
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Packet {
    /// วินาทีที่เฟรมนี้ขึ้นจอ นับจากต้นไฟล์
    pub at: f64,
    pub key: bool,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Head {
    pub at: f64,
    /// เฟรมที่ติดมาก่อนถึงเฟรมแรกของฉาก
    pub extra: u32,
    /// คีย์เฟรมแบบ open-gop มีเฟรมที่ขึ้นจอก่อนมันตามหลังมา เฟรมพวกนั้นต้องทิ้ง และต่อท้ายไฟล์อื่นไม่ได้
    pub open: bool,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Tail {
    /// เวลาของเฟรมสุดท้าย
    pub last: f64,
    /// เวลาที่เฟรมสุดท้ายหมดหน้าจอ
    pub end: f64,
    /// เฟรมที่ติดมาหลังเฟรมสุดท้ายของฉาก
    pub extra: u32,
}

/// คีย์เฟรมสุดท้ายที่ไม่เลยต้นฉาก · packets เรียงตามลำดับในไฟล์
pub fn head(packets: &[Packet], from: f64) -> Option<Head> {
    let keys = packets.iter().enumerate();
    let (place, key) = keys
        .filter(|(_, p)| p.key && p.at <= from + SLACK)
        .max_by(|(_, a), (_, b)| a.at.total_cmp(&b.at))?;
    let early = packets
        .iter()
        .filter(|p| p.at >= key.at && p.at < from - SLACK);
    Some(Head {
        at: key.at,
        extra: early.count() as u32,
        open: packets.iter().skip(place).any(|p| p.at < key.at),
    })
}

/// จุดจบแรกที่ไม่เร็วกว่าท้ายฉาก · to เวลาที่ท้ายฉากหมดหน้าจอ · seen อ่านแพ็กเก็ตมาถึงเวลานี้ ไม่มีคือถึงท้ายไฟล์
/// None คือยังอ่านไม่พอที่จะตอบ
pub fn tail(packets: &[Packet], to: f64, seen: Option<f64>) -> Option<Tail> {
    // เฟรมที่อยู่ก่อนคีย์เฟรมในไฟล์อาจอ่านมาไม่ครบ นับจากคีย์เฟรมเท่านั้น
    let start = packets.iter().position(|p| p.key && p.at < to - SLACK)?;
    let packets = packets.get(start..)?;
    let mut times: Vec<f64> = packets.iter().map(|p| p.at).collect();
    times.sort_by(f64::total_cmp);
    let wanted = times.partition_point(|t| *t < to - SLACK).checked_sub(1)?;
    // เฟรมที่ยังไม่ได้อ่านอาจมาก่อนเฟรมท้าย ๆ ที่อ่านแล้ว เชื่อแค่ครึ่งแรกของส่วนที่อ่านเผื่อ
    let trusted = |at: f64| seen.is_none_or(|seen| at <= f64::midpoint(to, seen));
    let clean = |at: f64| {
        let last = packets.iter().rposition(|p| p.at <= at);
        let taken = last.and_then(|last| packets.get(..=last));
        taken.is_some_and(|taken| taken.iter().all(|p| p.at <= at))
    };
    let (place, last) = times
        .iter()
        .copied()
        .enumerate()
        .skip(wanted)
        .find(|(_, at)| clean(*at))?;
    if !trusted(last) {
        return None;
    }
    // เฟรมสุดท้ายของเรื่องไม่มีเฟรมถัดไป ยาวเท่าเฟรมก่อนหน้า · to ของฉากนั้นคือความยาวไฟล์ ซึ่งเสียงมักยาวกว่าภาพ
    let next = times.get(place + 1).copied();
    let before = place.checked_sub(1).and_then(|n| times.get(n));
    let alike = before.map(|before| last + last - before);
    Some(Tail {
        last,
        end: next.or(alike).unwrap_or(to),
        extra: (place - wanted) as u32,
    })
}

#[cfg(test)]
#[path = "edges_tests.rs"]
mod tests;
