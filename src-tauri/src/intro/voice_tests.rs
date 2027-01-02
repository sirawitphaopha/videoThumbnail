use super::*;
use crate::app::testkit::{TempDir, tools};
use crate::scene::testkit::ffmpeg;

/// สองตอนยาวเท่ากัน เพลงเปิดเดียวกัน ต่างกันแค่เนื้อเรื่อง ต้องแยกออก · ฝังปก แก้ป้าย และห่อใหม่ต้องยังเป็นตอนเดิม
#[test]
fn the_middle_of_the_sound_tells_episodes_apart() {
    let dir = TempDir::new("intro-voice");
    let episode = |name: &str, seed: u32| {
        let file = dir.path().join(name);
        ffmpeg(
            &format!(
                "-f lavfi -i sine=f=440:d=10 -f lavfi -i anoisesrc=d=20:seed={seed}:a=0.3 -filter_complex [0][1]concat=n=2:v=0:a=1 -c:a aac"
            ),
            &file,
        );
        file
    };
    let (one, two) = (episode("01.mkv", 1), episode("02.mkv", 2));
    let edited = dir.path().join("01 แก้ป้าย.mp4");
    let from = one.display();
    ffmpeg(&format!("-i {from} -c copy -metadata title=ใหม่"), &edited);
    let voice = |file: &Path| of(&tools(), file, 30.0, Duration::from_secs(60)).unwrap();
    let (a, b) = (voice(&one), voice(&two));
    assert!(told(&a) && told(&b), "{} {}", a.len(), b.len());
    assert!(!same(&a, &b), "คนละตอน");
    assert!(same(&a, &voice(&edited)), "ตอนเดิมที่ห่อใหม่");
    assert!(
        of(
            &tools(),
            &dir.path().join("ไม่มี.mkv"),
            30.0,
            Duration::from_secs(60)
        )
        .is_none()
    );
}

/// กลางเรื่องเงียบ ทุกตอนเหมือนกัน ต้องรู้ว่าใช้ตัดสินไม่ได้
#[test]
fn silence_tells_nothing() {
    let dir = TempDir::new("intro-silent");
    let file = dir.path().join("เงียบ.mkv");
    ffmpeg("-f lavfi -i anullsrc=d=20 -c:a aac", &file);
    let voice = of(&tools(), &file, 20.0, Duration::from_secs(60)).unwrap();
    assert!(!told(&voice), "{voice:?}");
}
