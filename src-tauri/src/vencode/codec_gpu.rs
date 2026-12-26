//! แถวของตัวเข้ารหัสที่ใช้การ์ดจอ NVIDIA AMD Intel (BUGS ข้อ 1068) ความหมายของแต่ละช่องอยู่ codecs.rs
//! ตารางบอกว่ารุ่นการ์ดทั่วไปทำอะไรได้ เครื่องที่เปิดอยู่ทำได้จริงไหมต้องลองที่เครื่องนั้น (รายงานข้อ 4.1)
//! ลองจริงแล้วเฉพาะ GTX 1650 กับการ์ดในตัวของ Ryzen 5 4600H · Intel กับ AV1 ของทุกยี่ห้อยังไม่ได้ลอง เครื่องบ้านไม่มี
use super::codec_table::{AV1, BASE, BY_BITRATE, H264, H265, LOSSY, LOSSY_AND_EXACT, crf};
use super::codecs::{Codec, Pixels, Quality};

const NVENC: Codec = Codec {
    hardware: "NVIDIA",
    crf: crf(0.0, 51.0, 23.0).by(0.1),
    caps: LOSSY,
    chroma: &["420", "444"],
    rates: LOSSY_AND_EXACT,
    speed_param: "preset",
    presets: &["p1", "p2", "p3", "p4", "p5", "p6", "p7"],
    tunes: &["hq", "uhq", "ll", "ull"],
    quality: Quality::Nvenc,
    pixels: Pixels::Nvenc,
    ..BASE
};
const AMF: Codec = Codec {
    hardware: "AMD",
    caps: BY_BITRATE,
    speed_param: "quality",
    presets: &["speed", "balanced", "quality"],
    quality: Quality::Amf,
    pixels: Pixels::SemiPlanar,
    ..BASE
};
const QSV: Codec = Codec {
    hardware: "Intel",
    caps: BY_BITRATE,
    speed_param: "preset",
    presets: &[
        "veryfast", "faster", "fast", "medium", "slow", "slower", "veryslow",
    ],
    crf: crf(1.0, 51.0, 23.0),
    quality: Quality::Qsv,
    pixels: Pixels::SemiPlanar,
    ..BASE
};

/// ตัวเข้ารหัสของการ์ดจอยี่ห้อหนึ่ง ทำภาพชนิดหนึ่ง
const fn on(card: Codec, kind: Codec) -> Codec {
    Codec {
        format: kind.format,
        codec: kind.codec,
        containers: kind.containers,
        raw_ext: kind.raw_ext,
        raw_why: kind.raw_why,
        raw_muxer: kind.raw_muxer,
        hdr: kind.hdr,
        colors: kind.colors,
        ..card
    }
}

pub const HEVC_NVENC: Codec = Codec {
    id: "hevc_nvenc",
    label: "NVENC H.265",
    lib: "hevc_nvenc",
    bits: &[8, 10],
    ..on(NVENC, H265)
};
pub const H264_NVENC: Codec = Codec {
    id: "h264_nvenc",
    label: "NVENC H.264",
    lib: "h264_nvenc",
    ..on(NVENC, H264)
};
pub const AV1_NVENC: Codec = Codec {
    id: "av1_nvenc",
    label: "NVENC AV1",
    lib: "av1_nvenc",
    bits: &[8, 10],
    chroma: &["420"],
    rates: LOSSY,
    crf: crf(0.0, 63.0, 30.0).by(0.1),
    ..on(NVENC, AV1)
};
pub const HEVC_AMF: Codec = Codec {
    id: "hevc_amf",
    label: "AMF H.265",
    lib: "hevc_amf",
    bits: &[8, 10],
    ..on(AMF, H265)
};
pub const H264_AMF: Codec = Codec {
    id: "h264_amf",
    label: "AMF H.264",
    lib: "h264_amf",
    ..on(AMF, H264)
};
pub const AV1_AMF: Codec = Codec {
    id: "av1_amf",
    label: "AMF AV1",
    lib: "av1_amf",
    bits: &[8, 10],
    crf: crf(1.0, 255.0, 100.0),
    ..on(AMF, AV1)
};
pub const HEVC_QSV: Codec = Codec {
    id: "hevc_qsv",
    label: "QSV H.265",
    lib: "hevc_qsv",
    bits: &[8, 10],
    ..on(QSV, H265)
};
pub const H264_QSV: Codec = Codec {
    id: "h264_qsv",
    label: "QSV H.264",
    lib: "h264_qsv",
    ..on(QSV, H264)
};
pub const AV1_QSV: Codec = Codec {
    id: "av1_qsv",
    label: "QSV AV1",
    lib: "av1_qsv",
    bits: &[8, 10],
    ..on(QSV, AV1)
};
