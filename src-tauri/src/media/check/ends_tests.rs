//! หนังดีที่แค่ดูเหมือนขาดท้ายต้องเขียว หนังที่ขาดหรือเสียท้ายจริงต้องยังแดง (BUGS ข้อ 1525)
use super::*;
use crate::app::testkit::TempDir;

fn tools() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("tools")
}

/// ไม่มีซับที่ถามได้
fn unasked() -> Option<f64> {
    panic!("ไฟล์บอกความยาวเองแล้ว ไม่ต้องอ่านซับทั้งไฟล์")
}

fn run(tool: &str, line: &str, dir: &Path) {
    let args: Vec<OsString> = line.split(' ').map(Into::into).collect();
    let mut cmd = crate::app::tools::tool_command(&tools(), tool, args);
    let out = cmd.current_dir(dir).output().unwrap();
    assert!(out.status.success(), "{line} {out:?}");
}

/// ภาพเสียงยาว 12 วินาที ในกล่องหลายแบบ
fn films(dir: &Path) {
    let ff = |line: &str| run("ffmpeg", &format!("-nostdin -y -v error {line}"), dir);
    let mkv = |line: &str| run("mkvmerge", &format!("-q {line}"), dir);
    std::fs::write(
        dir.join("s.srt"),
        "1\n00:00:01,000 --> 00:00:02,000\nก\n\n2\n00:00:11,000 --> 00:00:20,000\nข\n",
    )
    .unwrap();
    ff(
        "-f lavfi -i testsrc2=s=320x180:r=25:d=12 -f lavfi -i sine=d=12 -c:v libx264 -preset ultrafast -g 25 -c:a aac base.mkv",
    );
    ff(
        "-f lavfi -i testsrc2=s=320x180:r=25:d=12 -vf setpts='if(mod(N,2),N*0.04+0.03,N*0.04)/TB' -fps_mode passthrough -enc_time_base 1/1000 -c:v libx264 -preset ultrafast uneven.mkv",
    );
    mkv("-o subs.mkv base.mkv s.srt");
    ff("-i base.mkv -i s.srt -map 0 -map 1 -c copy -c:s srt subs-ff.mkv");
    mkv(
        "-o subs-old.mkv --disable-track-statistics-tags --no-track-tags --no-global-tags base.mkv s.srt",
    );
    ff("-i base.mkv -c copy -output_ts_offset 10 late-ff.mkv");
    mkv("-o late.mkv --sync -1:10000 base.mkv");
    ff("-i base.mkv -c copy -output_ts_offset 10 late.mp4");
}

fn check(file: &Path) -> Outcome {
    let long = crate::media::probe::probe(&tools(), file)
        .ok()
        .and_then(|p| p.duration);
    deep(&tools(), file, long, &|_| {}, &|| false)
        .unwrap()
        .unwrap()
}

#[test]
fn good_films_pass_and_damaged_ones_do_not() {
    let t = TempDir::new("check-ends");
    films(t.path());
    for name in [
        "base.mkv",
        "uneven.mkv",
        "subs.mkv",
        "subs-ff.mkv",
        "subs-old.mkv",
        "late-ff.mkv",
        "late.mkv",
        "late.mp4",
    ] {
        let got = check(&t.path().join(name));
        assert_eq!(got.result, "ok", "{name} {}", got.summary);
    }
    for name in [
        "base.mkv",
        "subs.mkv",
        "subs-ff.mkv",
        "subs-old.mkv",
        "late.mkv",
        "late-ff.mkv",
    ] {
        let whole = std::fs::read(t.path().join(name)).unwrap();
        let cut = t.path().join(format!("ขาด {name}"));
        std::fs::write(&cut, &whole[..whole.len() * 6 / 10]).unwrap();
        let got = check(&cut);
        assert_eq!(got.result, "bad", "ตัดท้าย {name} {}", got.summary);
        // ตัวโหลดจองขนาดเต็มไว้ก่อน ท้ายไฟล์ยังเป็นศูนย์
        let mut hollow = whole;
        let from = hollow.len() * 6 / 10;
        hollow[from..].fill(0);
        let file = t.path().join(format!("กลวง {name}"));
        std::fs::write(&file, hollow).unwrap();
        let got = check(&file);
        assert_eq!(got.result, "bad", "ท้ายเป็นศูนย์ {name} {}", got.summary);
    }
}

fn said(app: &str, total: &str, streams: &Value) -> Ends {
    let start = streams[0]["start_time"].clone();
    Ends::read(&json!({
        "format": { "format_name": "matroska,webm", "duration": total, "start_time": start, "tags": { "encoder": app } },
        "streams": streams,
    }))
    .unwrap()
}

fn track(kind: &str, start: &str, long: &str, counted: bool) -> Value {
    let mut tags = json!({ "DURATION": long });
    if counted {
        tags["_STATISTICS_TAGS"] = json!("BPS DURATION");
    }
    json!({ "codec_type": kind, "start_time": start, "tags": tags })
}

#[test]
fn each_writer_counts_length_its_own_way() {
    let ff = said(
        "Lavf63",
        "5410.0",
        &json!([track("video", "10.0", "01:30:10.000000000", false)]),
    );
    let mk = said(
        "libebml",
        "5400.0",
        &json!([track("video", "10.0", "01:30:00.000000000", true)]),
    );
    for ends in [ff, mk] {
        assert_eq!(ends.judge(5399.5, unasked), None);
        assert_eq!(ends.judge(5000.0, unasked), Some(5400.0), "ขาดจริงต้องยังรู้");
    }
}

#[test]
fn numbers_that_do_not_add_up_are_not_believed() {
    // แท็กคัดลอกมาจากไฟล์ที่สั้นกว่า หัวไฟล์ยาวกว่าทุกแทร็ก
    let copied = said(
        "libebml",
        "7200.0",
        &json!([track("video", "0.0", "01:00:00.000", true)]),
    );
    assert_eq!(copied.judge(3600.0, unasked), Some(7200.0));
    // ไม่มีแท็ก มีซับ · ซับยาวถึงท้ายไฟล์อธิบายได้ ซับสั้นหรืออ่านไม่ได้อธิบายไม่ได้
    let bare =
        json!([{ "codec_type": "video", "start_time": "0.0" }, { "codec_type": "subtitle" }]);
    let old = said("libebml", "7200.0", &bare);
    assert_eq!(old.judge(7100.0, || Some(7199.0)), None);
    assert_eq!(old.judge(7100.0, || Some(7050.0)), Some(7200.0));
    assert_eq!(old.judge(7100.0, || None), Some(7200.0));
    // ปกที่ฝังเป็นแทร็กภาพไม่นับ
    let cover = json!([track("audio", "0.0", "00:10:00.000", true), { "codec_type": "video", "disposition": { "attached_pic": 1 } }]);
    assert_eq!(said("libebml", "600.0", &cover).judge(599.0, unasked), None);
}
