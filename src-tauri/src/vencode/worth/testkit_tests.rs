//! ของใช้ในเทสของเรื่องที่คุ้ม หนังบนชั้นกับรายการที่แปลงแล้วที่แต่งขึ้น (BUGS ข้อ 1160 · แผน encode ชั้น 4.3)
use super::super::history::Encoded;
use super::super::shelf::facts::Facts;
use crate::app::library::Movie;
use crate::media::probe::Track;

const GB: u64 = 1_000_000_000;

pub fn track(codec: &str, layout: &str) -> Track {
    Track {
        codec: codec.into(),
        layout: Some(layout.into()),
        ..Track::default()
    }
}

/// หนังสองชั่วโมง 1080p H.264 ขนาด 16 GB เสียง AC-3 หกช่อง · คุ้มแน่
pub fn movie(id: &str) -> Movie {
    Movie {
        id: id.into(),
        path: format!("D:\\หนัง\\{id}.mkv"),
        name: format!("เรื่อง {id}"),
        size: 16 * GB,
        duration: Some(7200.0),
        video: Some("1920 × 1080 H.264".into()),
        audio: vec![track("AC-3", "5.1")],
        status: "ok".into(),
        ..Movie::default()
    }
}

/// แปลงทั้งเรื่องเป็น H.265 ด้วย crf ได้ไฟล์ 1080p 24 เฟรม ขนาดเท่านี้
pub fn encoded(id: &str, size: u64) -> Encoded {
    let mut e = Encoded {
        id: format!("enc-{id}"),
        src: format!("D:\\หนัง\\{id}.mkv"),
        path: format!("E:\\แปลงแล้ว\\{id}.mkv"),
        movie: Some(id.into()),
        after: Some(Facts {
            width: 1920,
            height: 1080,
            audio: "AC-3 5.1 ch".into(),
            ..Facts::default()
        }),
        ..Encoded::default()
    };
    e.result.size = size;
    e.result.duration = 7200.0;
    e.result.frames = 7200 * 24;
    e
}
