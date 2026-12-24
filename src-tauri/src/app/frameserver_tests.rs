use super::*;

fn words(s: &str) -> Vec<OsString> {
    s.split(' ').map(OsString::from).collect()
}

fn told(tool: &str, s: &str) -> String {
    let out: Vec<String> = named(tool, &words(s))
        .iter()
        .map(|a| a.to_string_lossy().into())
        .collect();
    out.join(" ")
}

#[test]
fn a_script_gets_its_kind_right_before_its_name() {
    assert_eq!(
        told("ffmpeg", r"-ss 5 -i D:\ก.avs -i D:\ข.mkv -map 0:0 out.mkv"),
        r"-ss 5 -f avisynth -i D:\ก.avs -i D:\ข.mkv -map 0:0 out.mkv"
    );
    assert_eq!(
        told("ffprobe", r"-v error -show_streams D:\ก.VPY"),
        r"-v error -show_streams -f vapoursynth D:\ก.VPY"
    );
    assert_eq!(
        told("ffprobe", r"-v error -i D:\ก.avs"),
        r"-v error -f avisynth -i D:\ก.avs"
    );
}

#[test]
fn films_and_outputs_are_left_alone() {
    for (tool, s) in [
        ("ffmpeg", r"-i D:\ก.mkv -c copy D:\ข.avs"),
        ("ffprobe", r"-v error D:\ก.avs.mkv"),
        ("ffmpeg", "-version"),
    ] {
        assert_eq!(told(tool, s), s);
    }
    assert!(named("ffprobe", &[]).is_empty());
}

/// ข้อความจริงจาก ffmpeg 9.1 กับ AviSynth+ 3.7.6 และเครื่องที่ไม่มีทั้งสองตัว
#[test]
fn a_missing_engine_and_a_wrong_script_are_different_answers() {
    let avs = Path::new(r"D:\ก.avs");
    let missing = reason(avs, "a.avs: Unknown error occurred").unwrap();
    assert!(missing.contains("ยังไม่มี AviSynth+") && missing.contains("AviSynthPlus/releases"));
    let wrong = "[avisynth @ 00000227bb0b3500] Script error: syntax error\r\n(bad.avs, line 1, column 0)\r\nbad.avs: Unknown error occurred";
    assert_eq!(
        reason(avs, wrong).unwrap(),
        "สคริปต์ AviSynth+ มีที่ผิด Script error: syntax error (bad.avs, line 1, column 0)"
    );
    let vpy = Path::new(r"D:\ก.vpy");
    let said = "[vapoursynth @ 00000250eab32b40] Could not open VSScript.dll. Check VapourSynth installation.\nb.vpy: Generic error in an external library";
    assert!(reason(vpy, said).unwrap().contains("ยังไม่มี VapourSynth"));
    assert_eq!(reason(Path::new("ก.mkv"), wrong), None);
}
