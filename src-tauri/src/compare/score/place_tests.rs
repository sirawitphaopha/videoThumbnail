use super::super::testkit::{picture, remake, with_cx};
use super::*;
use crate::app::testkit::TempDir;

/// ย่อหลังตัดก็ยังหาตำแหน่งในภาพเดิมได้ · จอดำทั้งเรื่องไม่มีอะไรบอก ใช้กลางภาพ
#[test]
fn a_scaled_picture_is_still_placed() {
    let dir = TempDir::new("place");
    let inside = picture(dir.path(), "a.mkv", "640x288", 2);
    let lossless = "-c:v ffv1 -g 1";
    let barred = remake(&inside, "b.mkv", "pad=640:360:0:50", lossless);
    let small = remake(
        &inside,
        "c.mkv",
        "zscale=w=320:h=144:filter=lanczos",
        lossless,
    );
    let dark = remake(&barred, "d.mkv", "lutyuv=y=16:u=128:v=128", lossless);
    let film = super::super::super::testkit::film;
    let guess = Trim {
        of_base: true,
        tall: true,
        kept: Size {
            width: 640,
            height: 288,
        },
        skip: 36,
    };
    let place = |base: &std::path::Path| {
        with_cx(|cx| {
            let tool = Tool {
                dir: cx.tools,
                stop: cx.stop,
                hurry: false,
            };
            let pair = (&film(base), &film(&small));
            find(&tool, pair, 0.0, [0.0, 2.0], guess).unwrap().skip
        })
    };
    let skip = place(&barred);
    assert!((49..=51).contains(&skip), "{skip}");
    let middle = place(&dark);
    assert!((35..=37).contains(&middle), "{middle}");
}
