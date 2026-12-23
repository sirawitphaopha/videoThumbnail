//! ลดให้ไฟล์ไม่เกินขนาดที่จำกัด ลดคุณภาพก่อน แล้วค่อยลดขนาดภาพ (BUGS ข้อ 1113 · รายงานข้อ 14.17.6)
//! คิดอย่างเดียว ไม่รู้จักไฟล์กับเครื่องมือ · ได้ค่าที่ใหญ่สุดซึ่งไม่เกิน โดยลองทำจริงไม่กี่รอบ
use super::makers::Dial;

/// ลองลดคุณภาพได้กี่รอบ กับลดขนาดภาพได้กี่รอบ
const TURNS: usize = 5;
/// ได้เกินเท่านี้ของที่จำกัดพอแล้ว ไม่ลองต่อ
const GOOD: f64 = 0.93;

/// ผลของการลด
#[derive(Debug, PartialEq)]
pub enum Fit<T> {
    /// ตัวที่ไม่เกินขนาด กับค่าที่ใช้
    Made(Dial, T),
    /// ลดจนสุดแล้วยังเกิน ได้เล็กสุดเท่านี้
    Never { dial: Dial, bytes: u64 },
}

/// ช่วงของค่าที่ลดได้
#[derive(Clone, Copy, Debug)]
pub struct Room {
    pub start: Dial,
    pub least: Dial,
}

/// make ทำไฟล์ตามค่าที่ให้ คืนขนาดกับไฟล์นั้น · ตัวที่ไม่ได้ใช้ถูกทิ้งเอง
pub fn squeeze<T, E>(
    room: Room,
    limit: u64,
    make: &mut dyn FnMut(Dial) -> Result<(u64, T), E>,
) -> Result<Fit<T>, E> {
    let Room { start, least } = room;
    let (bytes, made) = make(start)?;
    if bytes <= limit {
        return Ok(Fit::Made(start, made));
    }
    drop(made);
    let mut big = bytes;
    if start.level > least.level {
        let low = Dial {
            level: least.level,
            ..start
        };
        let (bytes, made) = make(low)?;
        if bytes <= limit {
            let best = raise(room, limit, (low, bytes, made), make)?;
            return Ok(Fit::Made(best.0, best.2));
        }
        big = bytes;
    }
    shrink(room, limit, big, make)
}

type Best<T> = (Dial, u64, T);

/// คุณภาพสูงสุดที่ยังไม่เกิน ระหว่างต่ำสุดซึ่งพอดีกับที่ตั้งซึ่งเกิน
fn raise<T, E>(
    room: Room,
    limit: u64,
    mut best: Best<T>,
    make: &mut dyn FnMut(Dial) -> Result<(u64, T), E>,
) -> Result<Best<T>, E> {
    let mut over = room.start.level;
    for _ in 0..TURNS {
        if over - best.0.level <= 1 || best.1 as f64 >= limit as f64 * GOOD {
            break;
        }
        let dial = Dial {
            level: best.0.level.midpoint(over),
            ..best.0
        };
        let (bytes, made) = make(dial)?;
        if bytes <= limit {
            best = (dial, bytes, made);
        } else {
            over = dial.level;
        }
    }
    Ok(best)
}

/// ลดความกว้างที่คุณภาพต่ำสุด · ขนาดไฟล์แปรตามพื้นที่ภาพโดยประมาณ เดาจากอัตราส่วนแล้วขยับเข้าหา
fn shrink<T, E>(
    room: Room,
    limit: u64,
    bytes: u64,
    make: &mut dyn FnMut(Dial) -> Result<(u64, T), E>,
) -> Result<Fit<T>, E> {
    let least = room.least;
    let at = |width: u32| Dial {
        level: least.level,
        width,
    };
    let mut over = (room.start.width, bytes);
    let mut best: Option<Best<T>> = None;
    for _ in 0..TURNS {
        let floor = best.as_ref().map_or(least.width, |b| b.0.width + 2);
        if over.0 <= floor {
            break;
        }
        let guess = match &best {
            // เดาจากตัวที่เกิน เผื่อไว้นิดหนึ่ง
            None => f64::from(over.0) * (limit as f64 / over.1 as f64).sqrt() * 0.97,
            Some(b) if b.1 as f64 >= limit as f64 * GOOD => break,
            Some(b) => f64::from(b.0.width.midpoint(over.0)),
        };
        let width = (guess as u32 / 2 * 2).clamp(floor, over.0 - 1);
        let (bytes, made) = make(at(width))?;
        if bytes <= limit {
            best = Some((at(width), bytes, made));
        } else {
            over = (width, bytes);
        }
    }
    if let Some((dial, _, made)) = best {
        return Ok(Fit::Made(dial, made));
    }
    // เดาแล้วยังเกินทุกรอบ ลองตัวเล็กสุดให้รู้แน่
    if over.0 > least.width {
        let (bytes, made) = make(least)?;
        if bytes <= limit {
            return Ok(Fit::Made(least, made));
        }
        over = (least.width, bytes);
    }
    Ok(Fit::Never {
        dial: at(over.0),
        bytes: over.1,
    })
}

#[cfg(test)]
#[path = "squeeze_tests.rs"]
mod tests;
