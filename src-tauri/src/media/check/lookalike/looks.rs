//! ลายมืดสว่างของภาพ ใช้บอกว่าสองไฟล์เป็นหนังเรื่องเดียวกันไหม (แผน encode ชั้น 6.2 · BUGS ข้อ 1186) คิดล้วน ไม่แตะไฟล์
//! ตัดขอบดำก่อนทำลาย ไฟล์ที่ตัดขอบกับไม่ตัดขอบจึงได้ลายเดียวกัน · สีกับความสว่างรวมไม่อยู่ในลาย
//! เทียบแบบเลื่อนเวลาได้ ไฟล์ที่มีโลโก้ค่ายนำหน้ายังเจอ

/// ขนาดภาพที่ ffmpeg ย่อมาให้ เทาหนึ่งไบต์ต่อจุด
pub const W: usize = 160;
pub const H: usize = 90;
pub const PIXELS: usize = W * H;
/// สว่างไม่เกินนี้คือขอบดำ รวมที่บีบแล้วมีจุดรบกวน
const BLACK: u8 = 28;
/// ภาพเรียบเกินไป เช่น จอดำ ตัวหนังสือบนพื้นดำ ไม่บอกว่าเป็นเรื่องไหน
const FLAT: f64 = 6.0;
/// ต่างไม่เกินกี่บิตจาก 128 ถือว่าภาพเดียวกัน ภาพคนละเรื่องต่างกันราว 64
const BITS: u32 = 26;
/// ภาพของสองไฟล์อยู่ห่างกันได้เท่านี้ คีย์เฟรมของแต่ละไฟล์ไม่ตรงกัน วินาที
const NEAR: f64 = 1.5;
/// ช่วงที่ไม่มีภาพให้เทียบ ยาวเกินนี้ไม่นับเป็นหลักฐาน วินาที
const GAP: f64 = 12.0;
/// ต้องเหมือนกันนานเท่านี้ ยาวกว่าเพลงเปิดของอนิเมะทุกเรื่อง ตอนอื่นของเรื่องเดียวกันจึงไม่โดนจับ
pub const ENOUGH: f64 = 135.0;
/// ในช่วงที่เหมือนกันต้องมีภาพที่ต่างกันจริงเท่านี้ กล้องนิ่งในห้องเดียวกันเหมือนกันได้นานทั้งที่คนละเรื่อง (AUDIT encode ข้อ 58)
const VARIED: usize = 4;
/// ความยาวเรื่องต่างกันได้
pub const LENGTH: f64 = 0.05;

/// ลายของภาพหนึ่ง at คือวินาทีในเรื่อง
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Look {
    pub at: f64,
    pub hash: u128,
}

/// เนื้อภาพอยู่แถวไหนคอลัมน์ไหน ดูจากทุกภาพรวมกัน ฉากมืดฉากเดียวจึงไม่ถูกมองเป็นขอบดำ
fn picture(frames: &[&[u8]]) -> Option<[usize; 4]> {
    let lit = |x: usize, y: usize| {
        frames
            .iter()
            .any(|f| f.get(y * W + x).is_some_and(|v| *v > BLACK))
    };
    // จุดสว่างจุดเดียวในขอบ เช่น โลโก้ช่อง ไม่นับ
    let row = |y: usize| (0..W).filter(|x| lit(*x, y)).count() > W / 5;
    let column = |x: usize| (0..H).filter(|y| lit(x, *y)).count() > H / 5;
    let (top, bottom) = ((0..H).find(|y| row(*y))?, (0..H).rfind(|y| row(*y))?);
    let (left, right) = ((0..W).find(|x| column(*x))?, (0..W).rfind(|x| column(*x))?);
    // ขอบของขอบดำเป็นจุดผสม ตัดเข้าไปอีกหนึ่งจุด
    let inner = |from: usize, to: usize, all: usize| {
        let from = if from > 0 { from + 1 } else { 0 };
        let to = if to + 1 < all { to } else { to + 1 };
        (to > from + 16).then_some([from, to])
    };
    let ([left, right], [top, bottom]) = (inner(left, right, W)?, inner(top, bottom, H)?);
    Some([left, top, right, bottom])
}

/// ค่าเฉลี่ยของแต่ละช่องเมื่อแบ่งเนื้อภาพเป็น cols × rows
fn cells(
    frame: &[u8],
    [left, top, right, bottom]: [usize; 4],
    cols: usize,
    rows: usize,
) -> Vec<f64> {
    let cut = |from: usize, to: usize, n: usize, of: usize| from + (to - from) * n / of;
    let mean = |c: usize, r: usize| {
        let (x0, x1) = (cut(left, right, c, cols), cut(left, right, c + 1, cols));
        let (y0, y1) = (cut(top, bottom, r, rows), cut(top, bottom, r + 1, rows));
        let rows = (y0..y1).filter_map(|y| frame.get(y * W + x0..y * W + x1));
        let sum: u32 = rows.flatten().map(|v| u32::from(*v)).sum();
        f64::from(sum) / ((x1 - x0) * (y1 - y0)).max(1) as f64
    };
    (0..rows)
        .flat_map(|r| (0..cols).map(move |c| (c, r)))
        .map(|(c, r)| mean(c, r))
        .collect()
}

/// ลายของทุกภาพ ภาพเรียบไม่เอา
pub fn looks_of(frames: &[(f64, &[u8])]) -> Vec<Look> {
    let all: Vec<&[u8]> = frames.iter().map(|f| f.1).collect();
    let Some(inside) = picture(&all) else {
        return vec![];
    };
    let look = |(at, frame): &(f64, &[u8])| {
        // ช่องข้าง ๆ สว่างกว่าไหม แนวนอน 64 บิต แนวตั้ง 64 บิต
        let (across, down) = (cells(frame, inside, 9, 8), cells(frame, inside, 8, 9));
        let mean = across.iter().sum::<f64>() / across.len() as f64;
        let spread = across.iter().map(|v| (v - mean).abs()).sum::<f64>() / across.len() as f64;
        if spread < FLAT {
            return None;
        }
        let right = across
            .chunks(9)
            .flat_map(|r| r.windows(2).map(|w| w[1] > w[0]));
        let below = down.windows(9).map(|w| w[8] > w[0]);
        let hash = right
            .chain(below)
            .fold(0u128, |h, bit| h << 1 | u128::from(bit));
        Some(Look { at: *at, hash })
    };
    frames.iter().filter_map(look).collect()
}

fn alike(a: Look, b: Look) -> bool {
    (a.hash ^ b.hash).count_ones() <= BITS
}

/// มีภาพที่ต่างกันจริงกี่ภาพ
pub fn kinds<'a>(looks: impl Iterator<Item = &'a Look>) -> usize {
    let mut seen: Vec<Look> = vec![];
    for look in looks {
        if seen.iter().all(|s| !alike(*s, *look)) {
            seen.push(*look);
        }
    }
    seen.len()
}

/// ภาพเดียวกันของสองไฟล์ วินาทีในไฟล์แรกกับไฟล์ที่สอง
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Match {
    /// เหมือนกันนานกี่วินาที
    pub secs: f64,
    pub at: [f64; 2],
}

/// สองไฟล์เป็นเรื่องเดียวกันไหม · lengths ความยาวเรื่อง วินาที
pub fn same_film(a: &[Look], b: &[Look], lengths: [f64; 2]) -> Option<Match> {
    let [long_a, long_b] = lengths;
    if long_a <= 0.0 || long_b <= 0.0 || (long_a - long_b).abs() > LENGTH * long_a.max(long_b) {
        return None;
    }
    let need = if long_a.min(long_b) < 300.0 {
        0.6 * long_a.min(long_b)
    } else {
        ENOUGH
    };
    // แผ่นยุโรปเร่งความเร็วสี่เปอร์เซ็นต์ เวลาของไฟล์ที่สองยืดตามสัดส่วนความยาว
    let paces = [1.0, long_a / long_b];
    let tries = if (paces[1] - 1.0).abs() < 0.005 {
        &paces[..1]
    } else {
        &paces[..]
    };
    let runs = tries.iter().filter_map(|pace| at_pace(a, b, *pace));
    runs.max_by(|x, y| x.secs.total_cmp(&y.secs))
        .filter(|m| m.secs >= need)
}

fn at_pace(a: &[Look], b: &[Look], pace: f64) -> Option<Match> {
    let mut shifts: Vec<f64> = vec![];
    for x in a {
        shifts.extend(
            b.iter()
                .filter(|y| alike(*x, **y))
                .map(|y| x.at - y.at * pace),
        );
    }
    shifts.sort_by(f64::total_cmp);
    // ระยะเลื่อนที่มีคู่ภาพเห็นตรงกันมากสุดในหน้าต่างกว้างเท่า NEAR
    let mut best = (0, 0);
    let mut from = 0;
    for to in 0..shifts.len() {
        while shifts[to] - shifts[from] > NEAR {
            from += 1;
        }
        if to - from >= best.1 - best.0 {
            best = (from, to);
        }
    }
    let shift = (shifts.get(best.0)? + shifts.get(best.1)?) / 2.0;
    longest(a, b, pace, shift)
}

/// ช่วงต่อเนื่องยาวสุดที่ภาพตรงกันเมื่อวางสองไฟล์ตามระยะเลื่อนนี้
fn longest(a: &[Look], b: &[Look], pace: f64, shift: f64) -> Option<Match> {
    let mut best: Option<Match> = None;
    let mut run: Vec<(&Look, f64)> = vec![];
    let mut wrong = 0u32;
    let mut end = |run: &mut Vec<(&Look, f64)>, wrong: &mut u32| {
        let secs: f64 = run
            .windows(2)
            .map(|w| w[1].0.at - w[0].0.at)
            .filter(|gap| *gap <= GAP)
            .sum();
        // ภาพที่โชว์ให้เทียบเอาจากกลางช่วง
        if let Some((look, other)) = run.get(run.len() / 2)
            && best.is_none_or(|m| secs > m.secs)
            && kinds(run.iter().map(|(look, _)| *look)) >= VARIED
        {
            best = Some(Match {
                secs,
                at: [look.at, *other],
            });
        }
        (*run, *wrong) = (vec![], 0);
    };
    for x in a {
        let near = |y: &&Look| (x.at - y.at * pace - shift).abs() <= NEAR;
        let mut others = b.iter().filter(near).peekable();
        // ไฟล์ที่สองไม่มีภาพตรงนี้ ไม่นับว่าผิด
        if others.peek().is_none() {
            continue;
        }
        if let Some(y) = others
            .min_by_key(|y| (x.hash ^ y.hash).count_ones())
            .filter(|y| alike(*x, **y))
        {
            run.push((x, y.at));
            wrong = wrong.saturating_sub(1);
        } else {
            wrong += 2;
            // ผิดติดกันหลายภาพคือคนละเนื้อเรื่องแล้ว ผิดแทรกหนึ่งสองภาพเพราะคีย์เฟรมคนละฝั่งของภาพตัด
            if wrong > 6 {
                end(&mut run, &mut wrong);
            }
        }
    }
    end(&mut run, &mut wrong);
    best
}

#[cfg(test)]
#[path = "looks_tests.rs"]
mod tests;
