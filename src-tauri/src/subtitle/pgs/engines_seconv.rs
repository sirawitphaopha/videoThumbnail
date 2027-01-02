//! ตัวสร้าง PGS แบบ Subtitle Edit (SeConv) แปลงสไตล์ซับเป็นตัวเลือก รันตัวแปลง และส่งออก
//! แยกจาก pgs/engines.rs ตอนจัดบรรทัดทั้งโปรเจกต์รอบ R4 (BUGS ข้อ 977.4) ย้ายมาทั้งก้อน เนื้อโค้ดเดิมทุกบรรทัด
use super::*;

// ---------------------------------------------------------------- ตัวสร้าง Subtitle Edit (SeConv)

/// SeConv ตัวแปลงซับแบบบรรทัดคำสั่งของ Subtitle Edit (fetch-tools แตกไว้ที่ tools\seconv)
/// พี่กันสั่ง 15 พ.ย. 2569 "เอามาด้วยก็ดีนะ เเต่ใส่หมายเหตุ เเละภาพตัวอย่างอยู่เเล้วว่ามันจะหายหมด เเต่ถ้าเอามาแปลงเเค่ srt ก็ใช้ได้"
/// วาดด้วยตัววาดของมันเอง (SkiaSharp) ไม่อ่านสไตล์ ตำแหน่ง และเอฟเฟกต์ของ ASS ใช้หน้าตาเดียวทั้งไฟล์ตามที่ตั้งในหน้าต่าง
pub fn seconv_exe(tools: &Path) -> PathBuf {
    tools.join("seconv").join("seconv.exe")
}

/// ตัวเลือกหน้าตาซับของ SeConv · ขนาด ขอบ เงา ระยะ ในหน้าต่างคิดที่ภาพสูง 1080 ย่อขยายตามภาพจริง (ตัวเลือกของ SeConv เป็นจุดบนภาพ)
/// SeConv ไม่มีตัวเลือกตัวเอียงทั้งไฟล์ แท็ก <i> ในบรรทัดยังใช้ได้
fn seconv_style_args(st: &SrtStyle, h: u32) -> Vec<OsString> {
    let k = h.max(16) as f64 / 1080.0;
    let n = |v: f64| {
        let v = if v.is_finite() { (v * k).max(0.0) } else { 0.0 };
        let s = format!("{v:.1}");
        s.trim_end_matches('0').trim_end_matches('.').to_string()
    };
    let hex = |s: &str| {
        let x = s.trim().trim_start_matches('#');
        if x.len() == 6 && x.chars().all(|c| c.is_ascii_hexdigit()) {
            x.to_uppercase()
        } else {
            "FFFFFF".into()
        }
    };
    let font = {
        let f = st.font.trim();
        if f.is_empty() { "Tahoma" } else { f }
    };
    let shadow_a = (255.0 * st.shadow_opacity.min(100) as f64 / 100.0).round() as u8;
    let mut a: Vec<OsString> = vec![
        format!("--font-name:{font}").into(),
        format!("--font-size:{}", n(st.size)).into(),
        format!("--font-color:#{}", hex(&st.color)).into(),
        format!("--outline-color:#{}", hex(&st.outline_color)).into(),
        format!("--outline-width:{}", n(st.outline)).into(),
        format!("--shadow-color:#{shadow_a:02X}{}", hex(&st.shadow_color)).into(),
        format!("--shadow-width:{}", n(st.shadow)).into(),
        format!(
            "--bottom-top-margin:{}",
            (st.margin_v.max(0.0) * k).round() as i64
        )
        .into(),
        format!(
            "--left-right-margin:{}",
            (st.margin_h.max(0.0) * k).round() as i64
        )
        .into(),
        format!(
            "--alignment:{}",
            [
                "bottom-left",
                "bottom-center",
                "bottom-right",
                "middle-left",
                "middle-center",
                "middle-right",
                "top-left",
                "top-center",
                "top-right"
            ][st.align.clamp(1, 9) as usize - 1]
        )
        .into(),
        format!(
            "--content-alignment:{}",
            match st.content_align.as_str() {
                "left" | "right" | "from-alignment" => st.content_align.as_str(),
                _ => "center",
            }
        )
        .into(),
        format!(
            "--line-spacing:{}",
            st.line_spacing.clamp(0.0, 200.0).round() as i64
        )
        .into(),
    ];
    if st.bold {
        a.push("--font-bold".into());
    }
    if matches!(st.box_type.as_str(), "one-box" | "box-per-line") {
        let box_a = (255.0 * st.box_opacity.min(100) as f64 / 100.0).round() as u8;
        a.push(format!("--box-type:{}", st.box_type).into());
        a.push(format!("--background-color:#{box_a:02X}{}", hex(&st.box_color)).into());
        a.push(
            format!(
                "--box-padding:{}",
                (st.box_padding.max(0.0) * k).round() as i64
            )
            .into(),
        );
        a.push(
            format!(
                "--background-corner-radius:{}",
                (st.box_radius.max(0.0) * k).round() as i64
            )
            .into(),
        );
    }
    a
}

/// รัน SeConv ทำ .sup จากไฟล์ซับ input ลง out (ชื่อไฟล์ในโฟลเดอร์ของ out) · cancel บอกให้หยุด
pub(crate) fn run_seconv(
    tools: &Path,
    input: &Path,
    out: &Path,
    w: u32,
    h: u32,
    req: &PgsReq,
    cancel: &dyn Fn() -> bool,
) -> Result<(), String> {
    let (dir, name) = (
        out.parent().ok_or("ที่เก็บไม่ถูกต้อง")?,
        out.file_name()
            .ok_or("ที่เก็บไม่ถูกต้อง")?
            .to_string_lossy()
            .to_string(),
    );
    let (rate, _) = bdn_rate(req.fps_num, req.fps_den);
    let mut args: Vec<OsString> = vec![
        input.as_os_str().to_owned(),
        "bluraysup".into(),
        format!("--resolution:{w}x{h}").into(),
        format!("--fps:{rate}").into(),
        format!("--output-folder:{}", dir.display()).into(),
        format!("--output-filename:{name}").into(),
        "--overwrite".into(),
        "--quiet".into(),
    ];
    args.extend(seconv_style_args(&req.style.clone().unwrap_or_default(), h));
    let mut child = tool_command(&tools.join("seconv"), "seconv", &args)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("เปิด SeConv ไม่ได้ {e}"))?;
    crate::app::winutil::kill_with_app(&child);
    let (ok, msg) = hear_out(&mut child, cancel)?;
    if ok && out.exists() {
        return Ok(());
    }
    let why = msg
        .lines()
        .map(str::trim)
        .rfind(|l| !l.is_empty() && !l.starts_with(['│', '┌', '└', '─', '╭', '╰']))
        .unwrap_or("");
    Err(format!("SeConv ทำไฟล์ไม่สำเร็จ {why}"))
}

/// รอโปรแกรมจบ คืนว่าสำเร็จไหมกับข้อความที่พิมพ์ · อ่านทั้งสองท่อระหว่างที่มันทำงาน
/// เดิมอ่านหลังจบ ข้อความเกินขนาดท่อแล้วต่างคนต่างรอ ค้างจนกดหยุด (BUGS ข้อ 1534)
pub(super) fn hear_out(
    child: &mut std::process::Child,
    cancel: &dyn Fn() -> bool,
) -> Result<(bool, String), String> {
    fn listen(pipe: Option<impl Read + Send + 'static>) -> std::thread::JoinHandle<Vec<u8>> {
        std::thread::spawn(move || {
            let mut said = vec![];
            // อ่านไม่ได้กลางทางใช้เท่าที่ได้ เป็นแค่ข้อความบอกเหตุ
            pipe.map(|mut p| p.read_to_end(&mut said));
            said
        })
    }
    let pipes = [listen(child.stdout.take()), listen(child.stderr.take())];
    let status = loop {
        if cancel() {
            let _ = child.kill();
            let _ = child.wait();
            return Err("stopped".into());
        }
        match child.try_wait() {
            Ok(Some(st)) => break st,
            Ok(None) => std::thread::sleep(std::time::Duration::from_millis(80)),
            Err(e) => return Err(format!("SeConv ทำไฟล์ไม่สำเร็จ {e}")),
        }
    };
    let said = pipes.map(|p| p.join().unwrap_or_default());
    Ok((
        status.success(),
        String::from_utf8_lossy(&said.concat()).into_owned(),
    ))
}

/// นามสกุลของไฟล์ซับที่เขียนให้ SeConv อ่าน ตามชนิดของเอกสาร
pub(crate) fn kind_ext(kind: &str) -> &'static str {
    match kind {
        "ass" => "ass",
        "ssa" => "ssa",
        "vtt" => "vtt",
        _ => "srt",
    }
}

/// จำนวนชุดที่มีภาพในไฟล์ .sup
pub fn shown_sets(b: &[u8]) -> usize {
    let (mut i, mut n) = (0, 0);
    while i + 13 <= b.len() && &b[i..i + 2] == b"PG" {
        let len = u16::from_be_bytes([b[i + 11], b[i + 12]]) as usize;
        if b[i + 10] == 0x16 && len >= 11 && b.get(i + 13 + 10).is_some_and(|&c| c > 0) {
            n += 1;
        }
        i += 13 + len;
    }
    n
}

/// ตัวสร้าง SeConv · เขียนซับเป็นไฟล์ชั่วคราวชนิดเดิม แล้วให้ SeConv วาดและทำ .sup เอง
pub(crate) fn export_seconv(
    tools: &Path,
    work: &Path,
    doc: &SubDoc,
    req: &PgsReq,
    progress: &dyn Fn(usize, usize, &str),
) -> Result<PgsOut, String> {
    if !seconv_exe(tools).exists() {
        return Err("ยังไม่มี SeConv ในโฟลเดอร์เครื่องมือ".into());
    }
    let target = PathBuf::from(&req.target);
    let (w, h) = (req.w.clamp(16, 4096), req.h.clamp(16, 4096));
    let input = work.join(format!(
        "seconv-{}.{}",
        crate::cover::poster_image::unique(),
        kind_ext(&doc.kind)
    ));
    std::fs::write(&input, crate::subtitle::subdoc::render(doc)).map_err(|e| e.to_string())?;
    let (tmp, tracked) = half_made(&target)?;
    progress(0, 1, "seconv");
    let r = run_seconv(tools, &input, &tmp, w, h, req, &|| {
        STOP.load(Ordering::SeqCst)
    });
    let _ = std::fs::remove_file(&input);
    if let Err(e) = r {
        let _ = std::fs::remove_file(&tmp);
        return Err(e);
    }
    progress(1, 1, "seconv");
    let images = std::fs::read(&tmp).map_or(0, |b| shown_sets(&b));
    has_pictures(images, &tmp)?;
    settle(&tmp, &target, &tracked)?;
    let bytes = std::fs::metadata(&target).map_or(0, |m| m.len());
    Ok(PgsOut {
        path: target.display().to_string(),
        images,
        bytes,
        ..Default::default()
    })
}
