//! ข้อความแบบที่คนแชร์กันจริง ต้องลงช่องถูก และของที่อันตรายต้องไปอยู่ left (BUGS ข้อ 1075)
use super::*;

pub(super) fn with(encoder: &str, text: &str) -> Parsed {
    let mut spec = EncodeSpec::default();
    spec.video.encoder = encoder.into();
    // เลือกตัวเข้ารหัสบนจอแล้วเลขคุณภาพกลับเป็นค่าเริ่มของตัวนั้น เทสต้องเริ่มจากที่เดียวกัน
    if let Some(c) = codecs::find(encoder) {
        spec.video.rate.crf = c.crf.default;
        if !c.takes(&"crf".into()) {
            spec.video.rate.mode = c.rates.first().cloned().unwrap_or_default();
        }
    }
    parse(text, spec)
}

pub(super) fn got(p: &Parsed, name: &str) -> String {
    let found = p.taken.iter().find(|t| t.name == name);
    found.map_or_else(|| format!("ไม่มี {name}"), |t| t.value.clone())
}

pub(super) fn check(encoder: &str, text: &str, want: &[(&str, &str)]) -> Parsed {
    let p = with("x265", text);
    assert_eq!(p.encoder, encoder, "{text}\n{:?}", p.left);
    for (name, value) in want {
        assert_eq!(got(&p, name), *value, "{name} ใน {text}\n{:?}", p.left);
    }
    p
}

pub(super) fn why(p: &Parsed, text: &str) -> String {
    let found = p.left.iter().find(|l| l.text.contains(text));
    found.map_or_else(
        || panic!("{text} ไม่อยู่ใน left {:?}", p.left),
        |l| l.why.clone(),
    )
}

#[test]
fn an_ffmpeg_line_fills_the_fields() {
    let p = check(
        "x265",
        "ffmpeg -i in.mkv -vf scale=1280:-2 -c:v libx265 -preset slow -crf 18 -x265-params aq-mode=3:deblock=-1,-1:nosuch=1 -c:a copy out.mkv",
        &[
            ("encoder", "x265"),
            ("preset", "slow"),
            ("crf", "18"),
            ("aq-mode", "3"),
            ("deblock", "-1:-1"),
        ],
    );
    assert_eq!(p.spec.video.params.len(), 3);
    assert_eq!(p.spec.video.extra, "");
    assert!(why(&p, "-i in.mkv").contains("ไฟล์เข้าออก"));
    assert!(why(&p, "scale=1280").contains("หน้าต่างปรับภาพ"));
    assert_eq!(why(&p, "nosuch=1"), "x265 ไม่มีค่าชื่อนี้");
    assert_eq!(p.left.last().unwrap().text, "-c:a copy out.mkv");
}

/// สองบรรทัดของ 2-pass คำสั่ง Windows ที่มีเครื่องหมายคำพูดกับ ^ ต่อบรรทัด และค่าของ ffmpeg เอง
#[test]
fn two_passes_and_windows_writing() {
    let p = check(
        "x264",
        "\"C:\\Program Files\\ffmpeg\\ffmpeg.exe\" -y -i \"D:\\หนัง ใหม่\\a b.mkv\" -c:v libx264 -b:v 4500k -maxrate 9M -bufsize 18000000 ^\r\n -g 240 -bf 5 -refs 4 -pix_fmt yuv420p10le -level 41 -pass 1 -an -f null NUL && ^\r\nffmpeg -y -i \"D:\\หนัง ใหม่\\a b.mkv\" -c:v libx264 -b:v 4500k -g 240 -pass 2 out.mp4",
        &[
            ("bitrate", "4500"),
            ("passes", "2"),
            ("vbv-maxrate", "9000"),
            ("vbv-bufsize", "18000"),
            ("keyint", "240"),
            ("bframes", "5"),
            ("ref", "4"),
            ("bits", "10"),
            ("chroma", "420"),
            ("level", "4.1"),
        ],
    );
    assert_eq!(p.spec.video.rate.mode, "bitrate");
    assert_eq!(p.spec.video.extra, "", "ค่าที่มีช่องต้องลงช่อง ไม่ใช่ช่องพิมพ์เอง");
}

#[test]
fn encoder_command_lines() {
    check(
        "x264",
        "x264 --preset veryslow --tune film --crf 17 --deblock -2:-1 --no-mbtree --partitions all -b 8 --vbv-maxrate 40000 --vbv-bufsize 30000 --output-depth 10 -o out.264 in.y4m",
        &[
            ("preset", "veryslow"),
            ("tune", "film"),
            ("crf", "17"),
            ("deblock", "-2:-1"),
            ("mbtree", "0"),
            ("partitions", "all"),
            ("bframes", "8"),
            ("vbv-maxrate", "40000"),
            ("bits", "10"),
        ],
    );
    // ท่อจากโปรแกรมอื่น สวิตช์ที่ไม่มีค่าตามหลัง และชื่อย่อ
    let p = check(
        "x265",
        "vspipe -c y4m a.vpy - | x265-10b.exe --y4m - -D 10 -p slower --crf=19.5 --no-sao --rect --limit-tu 4 --no-open-gop --psy-rd 1.5 --colorprim bt709 --range limited --output o.hevc",
        &[
            ("bits", "10"),
            ("preset", "slower"),
            ("crf", "19.5"),
            ("sao", "0"),
            ("rect", "1"),
            ("limit-tu", "4"),
            ("open-gop", "0"),
            ("colorprim", "bt709"),
            ("range", "tv"),
        ],
    );
    assert!(why(&p, "vspipe").contains("ไม่ใช่คำสั่งของตัวเข้ารหัส"));
    check(
        "svt-av1",
        "SvtAv1EncApp -i in.y4m --preset 4 --crf 28 --tune 0 --film-grain 8 --enable-variance-boost 1 --keyint -1 -b out.ivf",
        &[
            ("preset", "4"),
            ("crf", "28"),
            ("tune", "0"),
            ("film-grain", "8"),
            ("enable-variance-boost", "1"),
            ("keyint", "-1"),
        ],
    );
    let aom = check(
        "aom",
        "aomenc --passes=2 --end-usage=q --cq-level=24 --cpu-used=4 --bit-depth=10 --aq-mode=0 --enable-fwd-kf=1 --arnr-strength=2 -o a.webm in.y4m",
        &[
            ("crf", "24"),
            ("cpu-used", "4"),
            ("bits", "10"),
            ("aq-mode", "0"),
            ("arnr-strength", "2"),
        ],
    );
    assert!(!why(&aom, "--enable-fwd-kf=1").is_empty());
    let vbr = check(
        "aom",
        "aomenc --end-usage=vbr --cq-level=24 --target-bitrate=3000 --buf-sz=2000 --passes=2 in.y4m -o o.ivf",
        &[("bitrate", "3000"), ("passes", "2")],
    );
    assert!(why(&vbr, "--cq-level=24").contains("ไม่มีผล"));
    assert_eq!(
        vbr.spec.video.rate.buf_kbps, 6000,
        "2000 มิลลิวินาทีของ 3000 kbps"
    );
    check(
        "rav1e",
        "rav1e in.y4m -s 6 --quantizer 80 --tile-cols 2 --low-latency --no-scene-detection -I 120 -o a.ivf",
        &[
            ("speed", "6"),
            ("crf", "80"),
            ("tile-cols", "2"),
            ("low-latency", "true"),
            ("keyint", "120"),
        ],
    );
    check(
        "vvenc",
        "vvencapp -i in.y4m --preset slow -b 1.5M --passes 2 --sao 0 -o o.266",
        &[("preset", "slow"), ("bitrate", "1500"), ("passes", "2")],
    );
}

#[test]
fn nvencc_lines_use_the_names_in_the_guide() {
    let p = check(
        "hevc_nvenc",
        "NVEncC64 --avhw -i in.mkv -c hevc -u P7 --qvbr 22 --multipass 2pass-full --lookahead 32 --aq --aq-temporal --bframes 3 --bref-mode middle --output-depth 10 --vpp-deband --audio-copy -o out.mkv",
        &[
            ("preset", "p7"),
            ("crf", "22"),
            ("multipass", "fullres"),
            ("rc-lookahead", "32"),
            ("spatial-aq", "1"),
            ("temporal-aq", "1"),
            ("bf", "3"),
            ("b_ref_mode", "middle"),
            ("bits", "10"),
        ],
    );
    assert!(why(&p, "--vpp-deband").contains("ปรับภาพ"));
    assert!(why(&p, "-o out.mkv").contains("ไฟล์เข้าออก"));
    let cqp = check("h264_nvenc", "nvencc --cqp 20:23:25 --vbr 0", &[]);
    assert!(why(&cqp, "--cqp").contains("QP คงที่"));
    check(
        "h264_amf",
        "VCEEncC64 -c h264 --cqp 20:22:24 -o a.mp4",
        &[("crf", "20")],
    );
}

#[test]
fn bare_values_use_the_open_encoder() {
    let p = with(
        "x264",
        "crf=18:bframes=8:deblock=-2:-1:no-mbtree:psy-rd=0.8,0.1:me=umh",
    );
    for (name, value) in [
        ("crf", "18"),
        ("bframes", "8"),
        ("deblock", "-2:-1"),
        ("mbtree", "0"),
        ("psy-rd", "0.8:0.1"),
        ("me", "umh"),
    ] {
        assert_eq!(got(&p, name), value, "{:?}", p.left);
    }
    assert_eq!(got(&p, "encoder"), "ไม่มี encoder");
    assert!(p.left.is_empty(), "{:?}", p.left);
    let rav1e = with("rav1e", "key_frame_interval=120:tile_rows=2");
    assert_eq!(got(&rav1e, "keyint"), "120");
    assert_eq!(got(&rav1e, "tile-rows"), "2");
}

/// วางทับเฉพาะช่องที่มีในข้อความ เปลี่ยนตัวเข้ารหัสแล้วค่าของตัวเดิมไม่ตามไป
#[test]
fn what_is_kept_and_what_is_dropped() {
    let mut spec = EncodeSpec {
        container: "mp4".into(),
        ..EncodeSpec::default()
    };
    spec.video.params.insert("aq-mode".into(), "2".into());
    spec.video.params.insert("sao".into(), "0".into());
    spec.video.extra = "-g 10".into();
    let same = parse("aq-mode=3", spec.clone());
    assert_eq!(same.spec.video.params["aq-mode"], "3");
    assert_eq!(same.spec.video.params["sao"], "0");
    assert_eq!(
        (same.spec.container.as_str(), same.spec.video.extra.as_str()),
        ("mp4", "-g 10")
    );
    let moved = parse("SvtAv1EncApp --preset 5", spec);
    assert_eq!(moved.spec.video.params.len(), 1);
    assert_eq!(moved.spec.video.extra, "");
    assert_eq!(
        moved.spec.video.rate.crf, 35.0,
        "เลขคุณภาพคนละมาตรา ใช้ค่าตั้งต้นของตัวใหม่"
    );
}

/// ที่อยู่ไฟล์ ตัวกรอง และตัวเลือกที่อ่านเขียนไฟล์ ห้ามลงช่องไหนเลย
#[test]
fn nothing_dangerous_reaches_the_command() {
    let text = "ffmpeg -i a.mkv -c:v libx264 -crf 20 -attach C:\\x.exe -dump_attachment:t s.txt -report -filter_script f.txt \
                -passlogfile C:\\log -x264-params dump-yuv=D\\:\\หนัง\\a.mkv:stats=x:qpfile=q:cqmfile=c.txt:bframes=3 \
                -g ../../x -bf -y -f null -vstats_file v.txt -init_hw_device cuda -metadata title=x -protocol_whitelist file D:\\หนัง\\a.mkv -crf 1";
    let p = check("x264", text, &[("crf", "20"), ("bframes", "3")]);
    assert_eq!(p.spec.video.params.len(), 1, "{:?}", p.spec.video.params);
    assert_eq!(p.spec.video.extra, "");
    for bad in [
        "-attach",
        "dump-yuv",
        "stats=x",
        "qpfile",
        "cqmfile",
        "-g ../../x",
        "-vstats_file",
        "-crf 1",
    ] {
        why(&p, bad);
    }
    // ค่าที่ห้ามใช้ตามรายงานข้อ 10.3
    assert!(why(&with("x265", "ctu-info=1"), "ctu-info").contains("ห้ามใช้"));
    assert!(!why(&with("aom", "sframe-mode=1"), "sframe-mode").is_empty());
    let vp9 = with(
        "vp9",
        "ffmpeg -i a -c:v libvpx-vp9 -crf 30 -b:v 0 -row-mt 1 -tile-columns 2 -report -auto-alt-ref 1;rm o.webm",
    );
    assert_eq!(vp9.spec.video.params["row-mt"], "1");
    assert!(!vp9.spec.video.params.contains_key("auto-alt-ref"));
}

#[test]
fn values_out_of_range_say_why() {
    let p = with(
        "x265",
        "ffmpeg -i a -c:v libx265 -crf 99 -pix_fmt yuv422p16le -x265-params bframes=99:aq-mode=x:colorprim=nope o.mkv",
    );
    assert_eq!(why(&p, "-crf 99"), "ค่าคุณภาพของ x265 ต้องอยู่ระหว่าง 0 ถึง 51");
    assert_eq!(why(&p, "bframes=99"), "รับตั้งแต่ 0 ถึง 16");
    assert_eq!(why(&p, "aq-mode=x"), "ใส่ได้เฉพาะตัวเลข");
    assert!(why(&p, "-pix_fmt").contains("16 บิตไม่ได้"));
    assert!(why(&p, "colorprim=nope").contains("nope"));
    assert_eq!(p.spec.video.rate.crf, 28.0);
    let gone = with("x265", "ffmpeg -i a -c:v libkvazaar -crf 20 o.mkv");
    assert_eq!(gone.encoder, "x265");
    assert!(why(&gone, "-crf 20").contains("libkvazaar"));
    assert_eq!(gone.taken, []);
}

/// ตัวที่ตัดเศษทิ้งต้องบอก ไม่ปัดให้เงียบ ๆ (BUGS ข้อ 1100)
#[test]
fn a_fraction_the_encoder_drops_is_told() {
    let whole = with("x265", "-c:v libaom-av1 -crf 30.5");
    assert_eq!(
        why(&whole, "-crf 30.5"),
        "ค่าคุณภาพของ aom ใส่ได้เฉพาะเลขจำนวนเต็ม"
    );
    let fine = with("x265", "-c:v libsvtav1 -crf 30.25");
    assert_eq!(
        (got(&fine, "crf").as_str(), fine.spec.video.rate.crf),
        ("30.25", 30.25)
    );
}

/// ชื่อเดียวกันที่ใส่ขีดไม่เหมือนกัน และ lossless ของการ์ดจอที่บอกทาง tune
#[test]
fn choices_are_found_by_their_other_spelling() {
    check(
        "x265",
        "x265 --tune zerolatency --preset SLOW",
        &[("tune", "zero-latency"), ("preset", "slow")],
    );
    let b_ref = with(
        "hevc_nvenc",
        "ffmpeg -i a -c:v hevc_nvenc -b_ref_mode 1 -lookahead_level -1 o.mkv",
    );
    assert!(!why(&b_ref, "-b_ref_mode 1").is_empty());
    assert_eq!(got(&b_ref, "lookahead_level"), "-1");
    let exact = check(
        "hevc_nvenc",
        "ffmpeg -i a -c:v hevc_nvenc -tune lossless o.mkv",
        &[],
    );
    assert_eq!(exact.spec.video.rate.mode, "lossless");
    let near = check(
        "hevc_nvenc",
        "ffmpeg -i a -c:v hevc_nvenc -cq 20 -tune lossless o.mkv",
        &[("tune", "lossless")],
    );
    assert_eq!(near.spec.video.rate.mode, "crf");
}

#[test]
fn colors_come_in_names_and_numbers() {
    for text in [
        "ffmpeg -i a -c:v libsvtav1 -color_primaries bt2020 -color_trc smpte2084 -colorspace bt2020nc -color_range tv o.mkv",
        "SvtAv1EncApp --color-primaries 9 --transfer-characteristics 16 --matrix-coefficients 9 --color-range 0",
        "SvtAv1EncApp --color-primaries bt2020 --transfer-characteristics smpte2084 --matrix-coefficients bt2020-ncl --color-range studio",
    ] {
        let c = check("svt-av1", text, &[]).spec.video.color;
        assert_eq!(
            [c.primaries, c.transfer, c.matrix, c.range],
            ["bt2020", "smpte2084", "bt2020nc", "tv"],
            "{text}"
        );
    }
}
