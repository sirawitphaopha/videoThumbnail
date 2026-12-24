use super::*;
use crate::app::testkit::{TempDir, tools};
use crate::app::tools::run_tool;

const ALL: Polish = Polish {
    declip: true,
    denoise: 2,
    voice: 2,
    squeeze: 2,
};

#[test]
fn nothing_chosen_adds_nothing() {
    assert!(Polish::default().is_off());
    assert!(Polish::default().filters().is_empty());
}

#[test]
fn repair_comes_before_colour_and_a_wild_level_is_the_strongest() {
    let names: Vec<String> = ALL.filters();
    let names: Vec<&str> = names.iter().filter_map(|f| f.split('=').next()).collect();
    assert_eq!(names, ["adeclip", "afftdn", "speechnorm", "acompressor"]);
    let wild = |denoise| {
        Polish {
            denoise,
            ..Polish::default()
        }
        .filters()
    };
    assert_eq!(wild(200), wild(3));
}

/// ความดังเฉลี่ยกับยอดของไฟล์ที่ผ่านตัวกรองแล้ว จาก volumedetect
fn heard(dir: &TempDir, src: &str, filter: &str) -> (f64, f64) {
    let chain = format!("{filter},volumedetect");
    let input = dir.path().join(src).to_string_lossy().to_string();
    let args = [
        "-hide_banner",
        "-nostdin",
        "-i",
        &input,
        "-af",
        &chain,
        "-f",
        "null",
        "-",
    ];
    let out = run_tool(&tools(), "ffmpeg", args).unwrap();
    let said = String::from_utf8_lossy(&out.stderr).to_string();
    let read = |key: &str| -> f64 {
        let after = said.split(key).nth(1).unwrap_or_else(|| panic!("{said}"));
        after.split_whitespace().next().unwrap().parse().unwrap()
    };
    (read("mean_volume:"), read("max_volume:"))
}

fn sound(dir: &TempDir, name: &str, expr: &str) {
    let out = dir.path().join(name).to_string_lossy().to_string();
    let args = [
        "-v",
        "error",
        "-f",
        "lavfi",
        "-i",
        expr,
        "-t",
        "3",
        "-c:a",
        "pcm_s24le",
        &out,
    ];
    assert!(run_tool(&tools(), "ffmpeg", args).unwrap().status.success());
}

/// ฟังจากตัวเลข แรงขึ้นต้องเห็นผลมากขึ้น ไม่ใช่แค่คำสั่งไม่ล้ม
#[test]
fn every_level_changes_the_sound_more_than_the_one_before() {
    let dir = TempDir::new("polish");
    sound(&dir, "hiss.wav", "anoisesrc=a=0.004:c=white:r=48000:s=7");
    // ครึ่งแรกเบา ครึ่งหลังดัง
    sound(
        &dir,
        "swing.wav",
        "aevalsrc='sin(2*PI*300*t)*if(lt(t,1.5),0.03,0.8)':s=48000",
    );
    let hiss = |denoise| {
        heard(
            &dir,
            "hiss.wav",
            &only(Polish {
                denoise,
                ..Polish::default()
            }),
        )
        .0
    };
    let (h0, h1, h2, h3) = (
        heard(&dir, "hiss.wav", "anull").0,
        hiss(1),
        hiss(2),
        hiss(3),
    );
    assert!(h0 > h1 && h1 > h2 && h2 > h3, "ลดซ่า {h0} {h1} {h2} {h3}");
    let gap = |f: &str| {
        let (mean, max) = heard(&dir, "swing.wav", f);
        max - mean
    };
    let soft = |f: &str| heard(&dir, "swing.wav", &format!("{f},atrim=end=1.2")).0;
    let voice = |voice| {
        soft(&only(Polish {
            voice,
            ..Polish::default()
        }))
    };
    let (v0, v1, v3) = (soft("anull"), voice(1), voice(3));
    assert!(v1 > v0 + 1.0 && v3 > v1 + 1.0, "ดันเสียงเบา {v0} {v1} {v3}");
    let loud = |squeeze| {
        heard(
            &dir,
            "swing.wav",
            &only(Polish {
                squeeze,
                ..Polish::default()
            }),
        )
        .1
    };
    let (s0, s1, s3) = (heard(&dir, "swing.wav", "anull").1, loud(1), loud(3));
    assert!(
        s1 < s0 - 1.0 && s3 < s1 - 1.0,
        "บีบช่วงดัง {s0} {s1} {s3} {}",
        gap("anull")
    );
}

fn only(p: Polish) -> String {
    p.filters().join(",")
}
