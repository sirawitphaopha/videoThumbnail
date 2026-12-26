//! โหวตคะแนนของทุกภาพเป็นท่าที่มีเริ่มมีจบ ไม่กระโดดไปมา (แผนใหญ่ข้อ 1.60 · รายงานลองโมเดลหาฉาก ข้อ 8.3.9 กับ 8.4)
//! ยกจาก v6.mjs ที่ลองกับสองเรื่องที่มีเฉลยทุกบรรทัด ค่าทุกตัวจูนมาจากเรื่องแรก ใช้กับเรื่องที่สองได้โดยไม่จูนใหม่
//! เฉลี่ยคะแนนกับภาพข้างเคียงในซีนเดียวกัน แล้วหาทางเดินที่คะแนนรวมสูงสุดโดยการเปลี่ยนท่าเสียแต้ม (Viterbi)

/// เฉลี่ยกับภาพที่ห่างไม่เกินเท่านี้ วินาที
const AROUND: f64 = 45.0;
/// คะแนนของการไม่มีท่า ท่าไหนต่ำกว่านี้ตลอดถือว่าไม่มี
pub const FLOOR: f64 = 0.1;
/// คะแนนต่ำสุดที่เอาไปคิด ศูนย์แล้วทางนั้นตายทั้งเรื่อง
const LEAST: f64 = 0.01;
/// แต้มที่เสียตอนเปลี่ยนท่า ของการดูทุก 5 วินาที ดูห่างขึ้นเสียน้อยลงตามส่วน
const SWITCH: f64 = 15.0;
const TUNED_AT: f64 = 5.0;

/// คะแนนของทุกท่าในภาพหนึ่งภาพ ลำดับเดียวกันทุกภาพ
pub type Scores<const N: usize> = [f64; N];

/// อยู่ซีนที่เท่าไหร่ · ภาพที่ตรงเส้นพอดีเป็นของซีนหลัง
pub fn scene_of(cuts: &[f64], at: f64) -> usize {
    cuts.iter().filter(|cut| at >= **cut).count()
}

/// คะแนนเฉลี่ยกับภาพข้างเคียงในซีนเดียวกัน · times เรียงแล้ว ยาวเท่า scores
pub fn smooth<const N: usize>(times: &[f64], scores: &[Scores<N>], cuts: &[f64]) -> Vec<Scores<N>> {
    let shots: Vec<(f64, usize, &Scores<N>)> = times
        .iter()
        .zip(scores)
        .map(|(at, one)| (*at, scene_of(cuts, *at), one))
        .collect();
    let mean = |(at, scene, _): &(f64, usize, &Scores<N>)| {
        let first = shots.partition_point(|(t, s, _)| at - t > AROUND || s < scene);
        let near = shots.iter().skip(first);
        let near = near.take_while(|(t, s, _)| t - at <= AROUND && s == scene);
        let (mut sum, mut count) = ([0.0; N], 0.0);
        for (_, _, one) in near {
            for (sum, score) in sum.iter_mut().zip(*one) {
                *sum += score;
            }
            count += 1.0;
        }
        sum.map(|sum| sum / f64::max(count, 1.0))
    };
    shots.iter().map(mean).collect()
}

fn best(values: &[f64]) -> (usize, f64) {
    let start = (0, f64::NEG_INFINITY);
    let pick = |top: (usize, f64), (i, v): (usize, &f64)| if *v > top.1 { (i, *v) } else { top };
    values.iter().enumerate().fold(start, pick)
}

/// ท่าของทุกภาพ ไม่มีท่าเป็น None · means มาจาก smooth step คือดูภาพทุกกี่วินาที
pub fn decide<const N: usize>(
    times: &[f64],
    means: &[Scores<N>],
    cuts: &[f64],
    step: f64,
) -> Vec<Option<usize>> {
    let cost = SWITCH * TUNED_AT / step;
    // ช่องสุดท้ายคือไม่มีท่า
    let mut total = vec![0.0; N + 1];
    let mut came: Vec<Vec<usize>> = Vec::with_capacity(means.len());
    let mut before = None;
    for (at, mean) in times.iter().zip(means) {
        let scene = scene_of(cuts, *at);
        // ข้ามซีนแล้วเปลี่ยนท่าได้ฟรี
        let free = before.is_some_and(|last| last != scene);
        before = Some(scene);
        let (top, most) = best(&total);
        let switched = most - if free { 0.0 } else { cost };
        let mut from = Vec::with_capacity(N + 1);
        for (state, total) in total.iter_mut().enumerate() {
            from.push(if *total >= switched { state } else { top });
            let score = mean.get(state).map_or(FLOOR, |score| score.max(LEAST));
            *total = total.max(switched) + score.ln();
        }
        came.push(from);
    }
    let mut state = best(&total).0;
    let mut out: Vec<Option<usize>> = came
        .iter()
        .rev()
        .map(|from| {
            let now = (state < N).then_some(state);
            state = from.get(state).copied().unwrap_or(N);
            now
        })
        .collect();
    out.reverse();
    out
}

#[cfg(test)]
#[path = "vote_tests.rs"]
mod tests;
