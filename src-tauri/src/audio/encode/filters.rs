//! ตัวกรองเสียงของขั้นแปลง ความดังมาตรฐาน ลดบิต ตัวเลข หัวคำสั่ง ffmpeg และความถี่ตัดสูง
//! แยกจาก audio/encode/mod.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R7 (BUGS ข้อ 977.7) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด
use super::*;

/// ตัวกรองก่อนความดังมาตรฐาน ติดป้ายช่อง แต่งเสียง ความเร็ว ความดัง · รอบวัดความดัง (loud::measure) ใช้ชุดเดียวกัน ค่าที่วัดได้จะตรงกับเสียงที่เข้า loudnorm จริง
/// mix รวมช่องเสียงก่อนตัวอื่น (ดู mix_first)
pub(super) fn pre_filters(spec: &EncodeSpec, mix: Option<&str>) -> Vec<String> {
    let mut f: Vec<String> = mix
        .map(|layout| format!("aformat=channel_layouts={layout}"))
        .into_iter()
        .collect();
    // ALAC เก็บ 8 ช่องได้แบบเดียวคือ 7.1 ลำโพงหน้าคู่กลาง (MPEG 7.1 B ของ Apple) · 7.1 ลำโพงข้างที่หนังใช้ refalac ล้ม ffmpeg ตัดเหลือ 6.1 เงียบ ๆ
    // ติดป้ายใหม่ตามลำดับเดิม ไม่ผสมเสียง ตัวอย่างเสียงทั้ง 8 ช่องตรงกับต้นทางทุกตัว (ลองจริง 11 พ.ย. 2569 · พี่กันสั่ง "แก้ด้วย อะไรที่เจอต้องแก้หมด")
    if spec.wide71 {
        f.push("channelmap=channel_layout=7.1(wide)".into());
    }
    // ซ่อมกับลดซ่าดูรูปคลื่นเดิม ยืดเวลาแล้วรอยตัดของยอดคลื่นเพี้ยนไป
    f.extend(spec.polish.filters());
    if let Some([from, to]) = spec.speed
        && from > 0.0
        && to > 0.0
        && (from - to).abs() > 1e-6
    {
        // เสียงจาก 25 fps เร็วกว่าหนัง 23.976 · ยืดให้ช้าลง tempo = 23.976 / 25
        // คืนระดับเสียง ตั้ง pitch อัตราเดียวกับ tempo = เล่นช้าลงแบบหมุนแผ่นช้าลง (ไม่ใช้ asetrate เพราะรับอัตราสุ่มเป็นจำนวนเต็ม ความยาวคลาดได้ถึง 58 ms ต่อ 2 ชั่วโมง)
        let r = to / from;
        f.push(if spec.keep_pitch {
            format!("rubberband=tempo={r:.6}")
        } else {
            format!("rubberband=tempo={r:.6}:pitch={r:.6}")
        });
    }
    if spec.gain.abs() > 1e-9 {
        f.push(format!("volume={}dB", fmt_num(spec.gain)));
    }
    f
}

/// จำนวนช่องที่ต้องได้ ไม่มีคือเท่าต้นทาง
fn channels_out(spec: &EncodeSpec, cap: Option<u32>) -> Option<u32> {
    match (spec.channels, cap) {
        (Some(c), Some(cap)) => Some(c.min(cap)),
        (c, cap) => c.or(cap),
    }
}

/// ผังช่องที่ต้องรวมให้เสร็จก่อนตัวกรองอื่น · -ac ของ ffmpeg ทำงานหลังตัวกรองทั้งชุด ความดังที่ปรับไว้กับ dither จึงเพี้ยน
/// เดิมเสียง 5.1 ปรับความดังมาตรฐานพร้อมลดเป็นสองช่อง ได้ไฟล์เบากว่าที่จอบอก 5 ถึง 9 dB (BUGS ข้อ 1525)
/// ชื่อผังเป็นชุดเดียวกับที่ -ac เลือกให้ ได้เสียงเหมือนกัน
pub(super) fn mix_first(
    spec: &EncodeSpec,
    cap: Option<u32>,
    dither16: bool,
) -> Option<&'static str> {
    if !(spec.loudnorm || dither16 || spec.wide71) {
        return None;
    }
    let out = channels_out(spec, cap)?;
    if spec.src_channels.is_some_and(|src| src <= out) {
        return None;
    }
    Some(match out {
        1 => "mono",
        2 => "stereo",
        3 => "2.1",
        4 => "4.0",
        5 => "5.0",
        6 => "5.1",
        7 => "6.1",
        8 => "7.1",
        _ => return None,
    })
}

/// ตัวกรองเสียงของ ffmpeg ตามลำดับ รวมช่อง ความเร็ว ความดัง ความดังมาตรฐาน ลดบิต
pub(super) fn filters(spec: &EncodeSpec, dither16: bool, mix: Option<&str>) -> Vec<String> {
    let mut f = pre_filters(spec, mix);
    if spec.loudnorm {
        // วัดแล้ว = รอบสองแบบเส้นตรง (ปรับทั้งแทร็กเท่ากัน) · ยังไม่วัด = ผ่านเดียว (คำสั่งตัวอย่างในหน้าจอ ตัวลองขนาด)
        f.push(loud::filter(spec.loud_measured.as_ref()));
    }
    if let Some(r) = spec.rate {
        f.push(format!("aresample={r}"));
    } else if spec.loudnorm {
        // loudnorm บังคับอัตราสุ่มขาออกเป็น 192 kHz ทั้งแบบผ่านเดียวและรอบสอง · คืนเป็นอัตราของต้นทาง
        // (ผู้ช่วยตรวจขั้น 10 ข้อ 3 · ลองแล้วเสียง 48 kHz ได้ 192 kHz ไฟล์ไม่เสียคุณภาพใหญ่ 4 เท่า fdkaac รับไม่ได้)
        f.push(format!("aresample={}", spec.src_rate.unwrap_or(48000)));
    }
    if dither16 {
        f.push("aresample=osf=s16:dither_method=triangular".into());
    }
    f
}

pub(super) fn fmt_num(v: f64) -> String {
    if v.fract().abs() < 1e-9 {
        format!("{}", v as i64)
    } else {
        format!("{v}")
    }
}

/// คำสั่ง ffmpeg ส่วนอ่านต้นทาง ถึงตัวกรอง · stream = เลขสตรีมเสียงในไฟล์ต้นทาง (ffprobe)
pub(super) fn ff_head(
    src: &str,
    stream: u64,
    spec: &EncodeSpec,
    dither16: bool,
    channels_cap: Option<u32>,
) -> Vec<String> {
    let mut a: Vec<String> = [
        "-hide_banner",
        "-nostdin",
        "-v",
        "error",
        "-progress",
        "pipe:2",
        "-nostats",
        "-i",
    ]
    .iter()
    .map(ToString::to_string)
    .collect();
    a.push(src.into());
    a.extend([
        "-map".into(),
        format!("0:{stream}"),
        "-vn".into(),
        "-sn".into(),
        "-dn".into(),
    ]);
    let mix = mix_first(spec, channels_cap, dither16);
    if let (Some(c), None) = (channels_out(spec, channels_cap), mix) {
        a.extend(["-ac".into(), c.to_string()]);
    }
    let f = filters(spec, dither16, mix);
    if !f.is_empty() {
        a.extend(["-af".into(), f.join(",")]);
    }
    a
}

/// ส่วนท้ายของ ffmpeg ที่ส่งเสียงดิบทางท่อ · bits = 16 24 หรือ 32 (depth::plan ตัดสิน)
pub(super) fn ff_pipe_tail(a: &mut Vec<String>, bits: u32) {
    let c = match bits {
        16 => "pcm_s16le",
        32 => "pcm_s32le",
        _ => "pcm_s24le",
    };
    a.extend([
        "-c:a".into(),
        c.into(),
        "-f".into(),
        "wav".into(),
        "-".into(),
    ]);
}

/// ค่า Lowpass ของการ์ด เป็น Hz · Auto หรือไม่ได้ตั้ง = ให้ตัวแปลงเลือกเอง
pub(super) fn lowpass_hz(spec: &EncodeSpec) -> Option<f64> {
    let v = spec.n("lowpass", 0.0);
    (v >= 1000.0).then_some(v)
}
