//! ภาพรวมทั้งไฟล์ ค่ายอดกับค่าเฉลี่ยต่อช่อง และชนิดข้อมูลที่ส่งให้หน้าจอ (แบ่งจาก mod.rs BUGS ข้อ 850)

use super::*;

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Overview {
    pub duration: f64,
    pub cols: usize,
    pub env: Vec<Vec<f32>>,
    pub spec_cols: usize,
    pub spec_bins: usize,
    /// ความถี่แบบเส้นตรง 0 ถึงครึ่งอัตราสุ่ม ต่อช่อง (แบบวิเคราะห์ทั้งเรื่อง)
    pub spec: Vec<String>,
    /// ความดังต่อคอลัมน์ LUFS · −70 = เงียบ
    pub loud: Vec<f32>,
    pub integrated: Option<f64>,
    pub lra: Option<f64>,
    pub true_peak: Option<f64>,
    /// ต่อช่อง dBFS
    pub peaks: Vec<f32>,
    pub rms: Vec<f32>,
    pub clips: Vec<u32>,
    pub silences: Vec<[f64; 2]>,
    /// อ่านได้ถึงวินาทีไหน (ไฟล์ขาดท้ายจะน้อยกว่าความยาว)
    pub read_to: f64,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Window {
    pub t0: f64,
    pub t1: f64,
    pub cols: usize,
    pub env: Vec<Vec<f32>>,
    pub bins: usize,
    pub spec: Vec<String>,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Psd {
    pub size: usize,
    pub rate: u32,
    /// ช่วงสั้นกว่าขนาด FFT คิดครั้งเดียวแบบเติมศูนย์ เส้นหยาบกว่าความละเอียดที่เลือก (AUDIT ข้อ 107)
    pub short: bool,
    /// ความยาวอย่างน้อยที่ขนาด FFT นี้ต้องใช้ วินาที
    pub need: f64,
    /// ต่อชุดเส้น dB ทีละช่องความถี่ (size/2 ช่อง)
    pub db: Vec<Vec<f32>>,
}

pub(super) fn rms_db(sq: f64, n: u64) -> f32 {
    if n == 0 || sq <= 0.0 {
        -120.0
    } else {
        (20.0 * (sq / n as f64).sqrt().log10()) as f32
    }
}

/// หน้าต่าง FFT ของภาพรวม
const N_FFT: usize = 1024;

/// อ่านทั้งไฟล์ · on ได้ 0–100 · เสียงยาวกว่าที่หัวไฟล์บอก อ่านอีกรอบด้วยความยาวจริง ไม่งั้นส่วนเกินกองท้ายกราฟ (BUGS ข้อ 1526)
pub fn overview(
    tools: &Path,
    path: &Path,
    track: &GTrack,
    duration: f64,
    on: &dyn Fn(f64),
    stop: &dyn Fn() -> bool,
) -> Result<Option<Overview>, String> {
    let first = read_all(tools, path, track, duration, on, stop)?;
    match first {
        Some(o) if o.read_to > duration * 1.01 + 0.5 => {
            read_all(tools, path, track, o.read_to, on, stop)
        }
        done => Ok(done),
    }
}

fn read_all(
    tools: &Path,
    path: &Path,
    track: &GTrack,
    duration: f64,
    on: &dyn Fn(f64),
    stop: &dyn Fn() -> bool,
) -> Result<Option<Overview>, String> {
    let ch = track.names.len();
    let total = (duration * track.rate as f64).max(1.0);
    let (cols, spec_cols, spec_bins) = (1200usize, 800usize, 256usize);
    // หนึ่งคอลัมน์ของหนังสองชั่วโมงยาวเก้าวินาที คิดทุกช่วงต่อกัน เสียงสั้น ๆ กลางคอลัมน์ไม่หาย (BUGS ข้อ 1509 · รายงานตรวจรวมข้อ 164)
    // เดิมสุ่มสี่จุดต่อคอลัมน์ เห็นเสียงแค่หนึ่งในร้อยของเรื่อง
    let per_col = ((total / spec_cols as f64 / N_FFT as f64).ceil() as usize).max(4);
    let mut an = Analyzer::new(ch, track.rate, total, cols, N_FFT, spec_cols, per_col);
    // ความดังวัดในโปรแกรมไปพร้อมกัน ไม่ให้ ffmpeg วัด (ตัววัดของ ffmpeg ช้ากว่าการถอดเสียง 20 เท่า BUGS ข้อ 145)
    let mut r128 = crate::audio::loudness::R128::new(&track.names, track.rate);
    let mut last = Instant::now();
    // เสียงเริ่มช้ากว่าต้นไฟล์ เติมเงียบให้ตรงเวลาเดียวกับกราฟตอนซูม (BUGS ข้อ 1526)
    let lead = (track.start * f64::from(track.rate)).round() as u64;
    let quiet = vec![0.0; ch];
    for _ in 0..lead {
        an.push(&quiet);
        r128.push(&quiet);
    }
    let mut feed = |f: &[f32]| {
        an.push(f);
        r128.push(f);
        if an.frame.is_multiple_of(4096) && last.elapsed() >= Duration::from_millis(100) {
            on((an.frame as f64 / total * 100.0).min(99.0));
            last = Instant::now();
        }
    };
    let Some(run) = decode(
        tools,
        path,
        &Cut {
            track: track.index,
            ch,
            ..Default::default()
        },
        &mut feed,
        stop,
    )?
    else {
        return Ok(None);
    };
    if an.frame <= lead {
        return Err(format!(
            "อ่านเสียงไม่ได้  {}",
            run.tail.last().cloned().unwrap_or_default()
        ));
    }
    let (r_loud, r_integrated, r_lra, r_tp) = r128.finish();
    let run = Run {
        loud: r_loud,
        integrated: r_integrated,
        lra: r_lra,
        true_peak: r_tp,
        ..run
    };
    // ความดังต่อคอลัมน์ เฉลี่ยพลังงานของค่า Momentary ที่ตกในคอลัมน์นั้น
    let mut e = vec![0.0f64; cols];
    let mut n = vec![0u32; cols];
    for &(t, m) in &run.loud {
        let c = ((t / duration.max(0.001)) * cols as f64) as usize;
        if c < cols && m > -70.0 {
            e[c] += 10f64.powf(m / 10.0);
        }
        if c < cols {
            n[c] += 1;
        }
    }
    // ebur128 ให้ค่า Momentary ทุก 0.1 วินาที · ไฟล์สั้นคอลัมน์แคบกว่านั้น คอลัมน์ที่ไม่มีค่าใช้ค่าของคอลัมน์ก่อนหน้า
    // ไม่งั้นนับเป็น −70 เส้นความดังเป็นซี่หวี (เจอตอนเทสหน้าจอ 7 พ.ย. 2569 ไฟล์ 20 วินาที)
    let mut loud: Vec<f32> = (0..cols)
        .map(|c| {
            if n[c] == 0 {
                f32::NAN
            } else if e[c] <= 0.0 {
                -70.0
            } else {
                (10.0 * (e[c] / n[c] as f64).log10()) as f32
            }
        })
        .collect();
    let mut prev = loud.iter().copied().find(|v| !v.is_nan()).unwrap_or(-70.0);
    for v in &mut loud {
        if v.is_nan() { *v = prev } else { prev = *v }
    }
    Ok(Some(Overview {
        duration,
        cols,
        env: an.env(),
        spec_cols,
        spec_bins,
        spec: an.spec(Scale::Lin, spec_bins, None),
        loud,
        integrated: run.integrated,
        lra: run.lra,
        true_peak: run.true_peak,
        peaks: an
            .peak
            .iter()
            .map(|&p| {
                if p <= 0.0 {
                    -120.0
                } else {
                    (20.0 * (p as f64).log10()) as f32
                }
            })
            .collect(),
        rms: an.sq.iter().map(|&s| rms_db(s, an.frame)).collect(),
        clips: an.clips.clone(),
        silences: an.silences(0.0),
        read_to: an.frame as f64 / track.rate as f64,
    }))
}
