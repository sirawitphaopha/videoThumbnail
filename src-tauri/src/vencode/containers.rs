//! กล่องไฟล์ที่ระบบ encode เขียนได้ ใส่เสียง ซับ บท ฟอนต์ ปก อะไรได้บ้าง (BUGS ข้อ 1068 · รายงานข้อ 11.3)
//! รายการเสียงลองใส่จริงกับ ffmpeg 9.1 ที่แนบทีละชนิด แล้วอ่านกลับ (23 ธ.ค. 2569) ไม่ได้ยกมาจากเอกสาร · หน้าจออ่านตารางนี้ผ่าน venc_codecs
use serde::Serialize;

#[derive(Serialize, Clone, Copy, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Container {
    pub id: &'static str,
    pub label: &'static str,
    /// นามสกุลไฟล์ · raw ว่าง เพราะขึ้นกับชนิดภาพ (codecs.rs raw_ext)
    pub ext: &'static str,
    /// ชนิดเสียงที่ใส่ได้ ชื่อแบบ ffprobe · ว่างคือไม่มีที่ให้เสียง · any_audio เป็นจริงคือใส่ได้ทุกชนิด
    pub audio: &'static [&'static str],
    pub any_audio: bool,
    /// ซับตัวหนังสือเก็บเป็นอะไร · copy คงชนิดเดิม · ว่างคือใส่ไม่ได้
    pub text_subs: &'static str,
    /// ซับภาพที่ใส่ได้ ชื่อแบบ ffprobe
    pub image_subs: &'static [&'static str],
    pub chapters: bool,
    pub fonts: bool,
    pub cover: bool,
    /// เก็บเวลาของแต่ละเฟรมได้ · ไม่ได้คือต้องเป็นเฟรมเรตคงที่
    pub vfr: bool,
    /// มีที่จดป้ายสี · ไม่มี ป้าย HDR อยู่ได้เฉพาะชนิดภาพที่จดไว้ในตัวเอง (Codec.colors)
    /// ลองตัวเข้ารหัสซีพียูเก้าตัวกับทุกกล่องที่ใส่ได้ 39 คู่ 26 ธ.ค. 2569 หายแค่ FFV1 กับ CineForm ใน AVI และ VP9 แบบวิดีโอล้วน
    #[serde(skip)]
    pub colors: bool,
    /// ชื่อตัวเขียนใน ffmpeg
    #[serde(skip)]
    pub muxer: &'static str,
}

const RAW: Container = Container {
    id: "raw",
    label: "วิดีโอล้วน",
    ext: "",
    audio: &[],
    any_audio: false,
    text_subs: "",
    image_subs: &[],
    chapters: false,
    fonts: false,
    cover: false,
    vfr: false,
    colors: false,
    muxer: "",
};

const TS_AUDIO: &[&str] = &["aac", "mp3", "ac3", "eac3", "opus", "dts", "mp2", "truehd"];

pub const CONTAINERS: [Container; 9] = [
    Container {
        id: "mkv",
        label: "MKV",
        ext: "mkv",
        any_audio: true,
        text_subs: "copy",
        image_subs: &["hdmv_pgs_subtitle", "dvd_subtitle", "dvb_subtitle"],
        chapters: true,
        fonts: true,
        cover: true,
        vfr: true,
        colors: true,
        muxer: "matroska",
        ..RAW
    },
    Container {
        id: "mp4",
        label: "MP4",
        ext: "mp4",
        audio: &["aac", "mp3", "ac3", "eac3", "opus", "flac", "alac", "dts"],
        text_subs: "mov_text",
        chapters: true,
        cover: true,
        vfr: true,
        colors: true,
        muxer: "mp4",
        ..RAW
    },
    Container {
        id: "mov",
        label: "MOV",
        ext: "mov",
        audio: &[
            "aac",
            "mp3",
            "ac3",
            "eac3",
            "alac",
            "dts",
            "mp2",
            "pcm_s16le",
            "pcm_s16be",
            "pcm_s24le",
            "pcm_s24be",
            "pcm_s32le",
            "pcm_f32le",
        ],
        text_subs: "mov_text",
        chapters: true,
        cover: true,
        vfr: true,
        colors: true,
        muxer: "mov",
        ..RAW
    },
    Container {
        id: "webm",
        label: "WebM",
        ext: "webm",
        audio: &["opus", "vorbis"],
        text_subs: "webvtt",
        chapters: true,
        vfr: true,
        colors: true,
        muxer: "webm",
        ..RAW
    },
    Container {
        id: "ts",
        label: "TS",
        ext: "ts",
        audio: TS_AUDIO,
        image_subs: &["hdmv_pgs_subtitle", "dvb_subtitle"],
        vfr: true,
        colors: true,
        muxer: "mpegts",
        ..RAW
    },
    Container {
        id: "m2ts",
        label: "M2TS",
        ext: "m2ts",
        audio: TS_AUDIO,
        image_subs: &["hdmv_pgs_subtitle", "dvb_subtitle"],
        vfr: true,
        colors: true,
        muxer: "mpegts",
        ..RAW
    },
    Container {
        id: "avi",
        label: "AVI",
        ext: "avi",
        audio: &["mp3", "ac3", "mp2", "aac", "dts", "pcm_s16le", "pcm_s24le"],
        muxer: "avi",
        ..RAW
    },
    Container {
        id: "mxf",
        label: "MXF",
        ext: "mxf",
        audio: &["pcm_s16le", "pcm_s24le"],
        colors: true,
        muxer: "mxf",
        ..RAW
    },
    RAW,
];

pub fn find(id: &str) -> Option<&'static Container> {
    CONTAINERS.iter().find(|c| c.id == id)
}

impl Container {
    pub fn takes_audio(&self, codec: &str) -> bool {
        self.any_audio || self.audio.contains(&codec)
    }
    /// ซับชนิดนี้ใส่ได้ไหม ได้แล้วเก็บเป็นชนิดอะไร · copy คือคงเดิม
    pub fn sub_codec(&self, codec: &str, text: bool) -> Option<&'static str> {
        if text {
            (!self.text_subs.is_empty()).then_some(self.text_subs)
        } else {
            self.image_subs.contains(&codec).then_some("copy")
        }
    }
    /// กล่องที่เก็บเวลาเริ่มของภาพให้ต่างจากเสียงไม่ได้ (ลองแล้ว MXF เลื่อนภาพกลับไปเริ่มที่ 0 เงียบ ๆ)
    pub fn keeps_start(&self) -> bool {
        self.id != "mxf"
    }
}
