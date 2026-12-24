use super::*;

fn side(beat: f64, zero: f64) -> Side {
    Side {
        input: ["-i", "a.mkv"].map(Into::into).to_vec(),
        stream: "V:0".into(),
        graph: String::new(),
        size: Size {
            width: 1920,
            height: 1080,
        },
        sar: 1.0,
        paint: Paint::of(&track("bt709", "bt709")),
        named: true,
        deep: false,
        beat,
        zero,
    }
}

fn track(matrix: &str, transfer: &str) -> VideoTrack {
    VideoTrack {
        matrix: matrix.into(),
        transfer: transfer.into(),
        width: 1920,
        height: 1080,
        chroma: "420".into(),
        ..VideoTrack::default()
    }
}

/// เฟรมเรตเท่ากันและวัดทุกเฟรม แค่เลื่อนเวลา ไม่คัดเฟรมออก
#[test]
fn an_equal_pace_only_moves_the_clock() {
    let (a, b) = (side(0.04, 0.0), side(0.04, 3.5));
    assert_eq!(
        a.clock(&b, 0.0, Take::ALL),
        "settb=1/90000,setpts=PTS+90000"
    );
    assert_eq!(
        b.clock(&a, 0.0, Take::ALL),
        "settb=1/90000,setpts=PTS+405000"
    );
    assert_eq!(b.lag(&a), 0.0);
    assert_eq!(time_of("405000"), Some(3.5));
    assert_eq!(time_of("N/A"), None);
}

/// ท้ายหนังยาวเวลายังละเอียดพอจะแยกเฟรมติดกัน
#[test]
fn late_frames_keep_their_exact_time() {
    let frame = 9000.0 + 1.0 / 24.0;
    let pts = ((frame + 1.0) * TICKS).round().to_string();
    assert!((time_of(&pts).unwrap() - frame).abs() < 0.0001);
}

/// ไฟล์ที่เฟรมถี่กว่าเล็งกลางช่วงที่ภาพนั้นขึ้นจอ ที่ช้ากว่าไม่ต้อง
#[test]
fn a_faster_film_waits_for_the_middle_of_the_picture() {
    let (slow, fast) = (side(1.0 / 24.0, 0.0), side(1.0 / 60.0, 0.0));
    assert!((fast.lag(&slow) - 0.0125).abs() < 1e-9);
    assert_eq!(slow.lag(&fast), 0.0);
    assert!((fast.reach(&slow) - 1.0 / 120.0).abs() < 1e-9);
    assert!(
        fast.clock(&slow, 0.0, Take::ALL)
            .starts_with("select='lte(abs(mod(t+")
    );
}

/// ป้ายที่ไม่มีหรือแปลก เดาแบบตัวเล่น · แม่สีเดาจากตารางสี
#[test]
fn missing_tags_are_guessed_like_a_player() {
    let small = VideoTrack {
        width: 720,
        height: 480,
        ..track("", "reserved")
    };
    let guessed = Paint::of(&small);
    assert_eq!(
        (guessed.matrix.as_str(), guessed.primaries.as_str()),
        ("smpte170m", "smpte170m")
    );
    assert_eq!(
        (guessed.transfer.as_str(), guessed.range()),
        ("bt709", "tv")
    );
    assert_eq!(Paint::of(&track("", "")).matrix, "bt709");
    let wide = Paint::of(&track("bt2020nc", "smpte2084"));
    assert_eq!(
        (wide.primaries.as_str(), wide.light()),
        ("bt2020", Light::Pq)
    );
    let rgb = VideoTrack {
        chroma: "rgb".into(),
        ..track("", "")
    };
    assert_eq!(
        (Paint::of(&rgb).matrix.as_str(), Paint::of(&rgb).range()),
        ("gbr", "pc")
    );
}

/// สายในกราฟต่อหลังตัวกรองของข้างนั้น เลขไฟล์นับต่อจากอีกข้าง
#[test]
fn chains_name_the_right_input() {
    let mut a = side(0.04, 0.0);
    assert_eq!(a.chain(2, "null[out]"), "[2:V:0]null[out]");
    a.graph = "crop=10:10".into();
    a.input.extend(["-i", "sub.sup"].map(Into::into));
    assert_eq!(a.chain(0, "null[out]"), "[0:V:0]crop=10:10,null[out]");
    assert_eq!(a.files(), 2);
}
