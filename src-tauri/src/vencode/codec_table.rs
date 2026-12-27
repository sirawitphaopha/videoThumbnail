//! แถวของตารางตัวเข้ารหัส ความหมายของแต่ละช่องอยู่ codecs.rs (BUGS ข้อ 1068)
//! กล่องที่ใส่ได้ บิต สี จำนวนรอบ และ lossless มาจากการลองจริงกับ ffmpeg 9.1 ที่แนบ 23 ธ.ค. 2569
//! · rav1e ทำสองรอบไม่ได้ ไฟล์สถิติว่าง · aom ไม่ขึ้นว่าทำ lossless ได้ เพราะ 4:4:4 10 บิตถอดกลับมาไม่ตรง · vvenc กับเฟรมเรตแปรผันได้เวลาเฟรมผิด
use super::codec_gpu;
use super::codecs::{Codec, CrfRange, Lossless, Pixels, Quality, Ways};
use crate::vencode::choice::RateMode;

pub(super) const fn crf(min: f64, max: f64, default: f64) -> CrfRange {
    CrfRange {
        min,
        max,
        default,
        step: 1.0,
        higher_is_better: false,
    }
}

pub(super) const LOSSY: &[RateMode] = &[RateMode::Crf, RateMode::Bitrate, RateMode::Size];
pub(super) const BY_BITRATE: &[RateMode] = &[RateMode::Bitrate, RateMode::Size];
pub(super) const LOSSY_AND_EXACT: &[RateMode] = &[
    RateMode::Crf,
    RateMode::Bitrate,
    RateMode::Size,
    RateMode::Lossless,
];
const ALL_CHROMA: &[&str] = &["420", "422", "444"];

const IN_BOX: &str = "ชนิดภาพนี้ไม่มีไฟล์แบบวิดีโอล้วน ต้องอยู่ในกล่องไฟล์ เช่น MKV หรือ MOV";

/// ตัวที่ยังไม่ได้วัดแรม คิดเท่าตัวที่ใช้มากสุด
const PLAIN: Ways = Ways {
    lossless: Lossless::Silent,
    fine: "",
    stats: "",
    keeps_dolby: false,
    deep_qp: false,
    divides: false,
    lane_threads: 0,
    pixel_bytes: 956,
};
/// ลองแบ่งท่อนแล้ว นอกนั้นเหมือนตัวทั่วไป
const DIVIDES: Ways = Ways {
    divides: true,
    ..PLAIN
};
pub(super) const BASE: Codec = Codec {
    id: "",
    label: "",
    format: "",
    codec: "",
    lib: "",
    hardware: "",
    params_flag: None,
    containers: &["mkv"],
    raw_ext: "",
    raw_why: IN_BOX,
    bits: &[8],
    chroma: &["420"],
    rates: LOSSY,
    crf: crf(0.0, 51.0, 23.0),
    caps: &[],
    passes: 1,
    speed_param: "",
    presets: &[],
    tunes: &[],
    profiles: &[],
    hdr: false,
    colors: false,
    vfr: true,
    quality: Quality::Crf,
    pixels: Pixels::Planar,
    raw_muxer: "",
    ways: PLAIN,
};

pub(super) const H264: Codec = Codec {
    format: "H.264",
    codec: "h264",
    containers: &["mkv", "mp4", "mov", "ts", "m2ts", "avi", "mxf"],
    raw_ext: "264",
    raw_why: "",
    raw_muxer: "h264",
    colors: true,
    ..BASE
};
pub(super) const H265: Codec = Codec {
    format: "H.265",
    codec: "hevc",
    containers: &["mkv", "mp4", "mov", "ts", "m2ts"],
    raw_ext: "hevc",
    raw_why: "",
    raw_muxer: "hevc",
    hdr: true,
    colors: true,
    ..BASE
};
pub(super) const AV1: Codec = Codec {
    format: "AV1",
    codec: "av1",
    containers: &["mkv", "mp4", "webm"],
    raw_ext: "obu",
    raw_why: "",
    raw_muxer: "obu",
    hdr: true,
    colors: true,
    crf: crf(0.0, 63.0, 30.0),
    ..BASE
};
const X26X_PRESETS: &[&str] = &[
    "ultrafast",
    "superfast",
    "veryfast",
    "faster",
    "fast",
    "medium",
    "slow",
    "slower",
    "veryslow",
    "placebo",
];
pub const CODECS: [Codec; 26] = [
    Codec {
        id: "x265",
        label: "x265",
        lib: "libx265",
        caps: LOSSY,
        params_flag: Some("-x265-params"),
        bits: &[8, 10, 12],
        chroma: ALL_CHROMA,
        rates: LOSSY_AND_EXACT,
        crf: crf(0.0, 51.0, 28.0).by(0.1),
        passes: 3,
        speed_param: "preset",
        presets: X26X_PRESETS,
        tunes: &[
            "psnr",
            "ssim",
            "grain",
            "zerolatency",
            "fastdecode",
            "animation",
        ],
        profiles: &[
            "main",
            "main10",
            "main12",
            "main422-10",
            "main422-12",
            "main444-8",
            "main444-10",
            "main444-12",
        ],
        ways: Ways {
            lossless: Lossless::Joined,
            stats: "-x265-stats",
            keeps_dolby: true,
            pixel_bytes: 415,
            ..DIVIDES
        },
        ..H265
    },
    Codec {
        id: "x264",
        label: "x264",
        lib: "libx264",
        caps: LOSSY,
        params_flag: Some("-x264-params"),
        bits: &[8, 10],
        chroma: ALL_CHROMA,
        rates: LOSSY_AND_EXACT,
        crf: crf(0.0, 51.0, 23.0).by(0.1),
        passes: 3,
        speed_param: "preset",
        presets: X26X_PRESETS,
        tunes: &[
            "film",
            "animation",
            "grain",
            "stillimage",
            "psnr",
            "ssim",
            "fastdecode",
            "zerolatency",
        ],
        profiles: &["baseline", "main", "high", "high10", "high422", "high444"],
        hdr: true,
        ways: Ways {
            lossless: Lossless::Option("-qp 0"),
            deep_qp: true,
            lane_threads: 4,
            pixel_bytes: 547,
            ..DIVIDES
        },
        ..H264
    },
    Codec {
        id: "svt-av1",
        label: "SVT-AV1",
        lib: "libsvtav1",
        caps: &[RateMode::Crf],
        params_flag: Some("-svtav1-params"),
        bits: &[8, 10],
        rates: LOSSY_AND_EXACT,
        crf: crf(1.0, 63.0, 35.0).by(0.25),
        passes: 2,
        speed_param: "preset",
        presets: &[
            "0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13",
        ],
        ways: Ways {
            lossless: Lossless::Joined,
            fine: "crf",
            keeps_dolby: true,
            lane_threads: 6,
            ..DIVIDES
        },
        ..AV1
    },
    Codec {
        id: "aom",
        label: "aom",
        lib: "libaom-av1",
        caps: LOSSY,
        params_flag: Some("-aom-params"),
        bits: &[8, 10, 12],
        chroma: ALL_CHROMA,
        passes: 2,
        speed_param: "cpu-used",
        presets: &["0", "1", "2", "3", "4", "5", "6", "7", "8"],
        quality: Quality::CrfFree,
        ways: Ways {
            keeps_dolby: true,
            ..DIVIDES
        },
        ..AV1
    },
    Codec {
        id: "rav1e",
        label: "rav1e",
        lib: "librav1e",
        params_flag: Some("-rav1e-params"),
        bits: &[8, 10, 12],
        chroma: ALL_CHROMA,
        crf: crf(1.0, 255.0, 100.0),
        speed_param: "speed",
        presets: &["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10"],
        quality: Quality::Qp,
        ways: DIVIDES,
        ..AV1
    },
    Codec {
        id: "vvenc",
        label: "VVenC",
        format: "H.266",
        codec: "vvc",
        lib: "libvvenc",
        caps: BY_BITRATE,
        params_flag: Some("-vvenc-params"),
        containers: &["mkv", "mp4", "ts", "m2ts"],
        raw_ext: "266",
        raw_why: "",
        raw_muxer: "vvc",
        bits: &[10],
        crf: crf(0.0, 63.0, 32.0).by(0.1),
        passes: 2,
        speed_param: "preset",
        presets: &["faster", "fast", "medium", "slow", "slower"],
        hdr: true,
        colors: true,
        vfr: false,
        quality: Quality::Qp,
        ways: Ways {
            fine: "qp",
            ..DIVIDES
        },
        ..BASE
    },
    Codec {
        id: "vp9",
        label: "VP9",
        format: "VP9",
        codec: "vp9",
        lib: "libvpx-vp9",
        caps: LOSSY,
        containers: &["webm", "mkv", "mp4"],
        raw_ext: "ivf",
        raw_why: "",
        raw_muxer: "ivf",
        bits: &[8, 10, 12],
        chroma: ALL_CHROMA,
        rates: LOSSY_AND_EXACT,
        crf: crf(0.0, 63.0, 31.0),
        passes: 2,
        speed_param: "cpu-used",
        presets: &["0", "1", "2", "3", "4", "5", "6", "7", "8"],
        hdr: true,
        quality: Quality::CrfFree,
        ways: Ways {
            lossless: Lossless::Option("-lossless 1"),
            ..DIVIDES
        },
        ..BASE
    },
    Codec {
        id: "vp8",
        label: "VP8",
        format: "VP8",
        codec: "vp8",
        lib: "libvpx",
        caps: LOSSY,
        containers: &["webm", "mkv"],
        raw_ext: "ivf",
        raw_why: "",
        raw_muxer: "ivf",
        crf: crf(4.0, 63.0, 10.0),
        passes: 2,
        speed_param: "cpu-used",
        presets: &["0", "1", "2", "3", "4", "5"],
        quality: Quality::CrfCapped,
        ..BASE
    },
    Codec {
        id: "ffv1",
        label: "FFV1 (lossless)",
        format: "FFV1",
        codec: "ffv1",
        lib: "ffv1",
        containers: &["mkv", "avi", "mov", "mxf"],
        bits: &[8, 10, 12],
        chroma: ALL_CHROMA,
        rates: &[RateMode::Lossless],
        hdr: true,
        quality: Quality::None,
        ways: DIVIDES,
        ..BASE
    },
    Codec {
        id: "prores",
        label: "ProRes",
        format: "ProRes",
        codec: "prores",
        lib: "prores_ks",
        containers: &["mov", "mkv", "mxf"],
        bits: &[10],
        chroma: &["422", "444"],
        rates: &[RateMode::Fixed],
        profiles: &["proxy", "lt", "standard", "hq", "4444", "4444xq"],
        hdr: true,
        quality: Quality::None,
        ..BASE
    },
    Codec {
        id: "dnxhr",
        label: "DNxHR",
        format: "DNxHR",
        codec: "dnxhd",
        lib: "dnxhd",
        containers: &["mov", "mkv", "mxf"],
        bits: &[8, 10],
        chroma: &["422", "444"],
        rates: &[RateMode::Fixed],
        profiles: &["dnxhr_lb", "dnxhr_sq", "dnxhr_hq", "dnxhr_hqx", "dnxhr_444"],
        hdr: true,
        quality: Quality::None,
        ..BASE
    },
    Codec {
        id: "cineform",
        label: "CineForm",
        format: "CineForm",
        codec: "cfhd",
        lib: "cfhd",
        containers: &["mov", "mkv", "avi"],
        bits: &[10],
        chroma: &["422"],
        rates: &[RateMode::Fixed],
        hdr: true,
        quality: Quality::None,
        ..BASE
    },
    Codec {
        id: "mpeg2",
        label: "MPEG-2",
        format: "MPEG-2",
        codec: "mpeg2video",
        lib: "mpeg2video",
        caps: BY_BITRATE,
        containers: &["mkv", "mp4", "mov", "ts", "m2ts", "mxf"],
        raw_ext: "m2v",
        raw_why: "",
        raw_muxer: "mpeg2video",
        chroma: &["420", "422"],
        crf: crf(1.0, 31.0, 4.0),
        passes: 2,
        vfr: false,
        quality: Quality::QScale,
        ..BASE
    },
    Codec {
        id: "mpeg1",
        label: "MPEG-1",
        format: "MPEG-1",
        codec: "mpeg1video",
        lib: "mpeg1video",
        caps: BY_BITRATE,
        containers: &["mkv", "mp4", "ts"],
        raw_ext: "m1v",
        raw_why: "",
        raw_muxer: "mpeg1video",
        crf: crf(1.0, 31.0, 4.0),
        passes: 2,
        vfr: false,
        quality: Quality::QScale,
        ..BASE
    },
    Codec {
        id: "xvid",
        label: "Xvid",
        format: "MPEG-4",
        codec: "mpeg4",
        lib: "libxvid",
        containers: &["avi", "mkv", "mp4"],
        raw_ext: "m4v",
        raw_why: "",
        raw_muxer: "m4v",
        crf: crf(1.0, 31.0, 4.0),
        passes: 2,
        vfr: false,
        quality: Quality::QScale,
        ..BASE
    },
    Codec {
        id: "theora",
        label: "Theora",
        format: "Theora",
        codec: "theora",
        lib: "libtheora",
        chroma: ALL_CHROMA,
        crf: CrfRange {
            min: 0.0,
            max: 10.0,
            default: 7.0,
            step: 0.2,
            higher_is_better: true,
        },
        passes: 2,
        vfr: false,
        quality: Quality::QScale,
        ..BASE
    },
    codec_gpu::HEVC_NVENC,
    codec_gpu::H264_NVENC,
    codec_gpu::AV1_NVENC,
    codec_gpu::HEVC_AMF,
    codec_gpu::H264_AMF,
    codec_gpu::AV1_AMF,
    codec_gpu::HEVC_QSV,
    codec_gpu::H264_QSV,
    codec_gpu::AV1_QSV,
    Codec {
        id: "copy",
        label: "คัดลอกภาพเดิม",
        format: "เท่าต้นฉบับ",
        lib: "copy",
        raw_why: "",
        bits: &[],
        chroma: &[],
        rates: &[],
        hdr: true,
        quality: Quality::None,
        ..BASE
    },
];
