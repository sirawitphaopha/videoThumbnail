//! ตัวเข้ารหัสแต่ละตัวเรียกเรื่องเดียวกันว่าอะไร ตารางเดียวของทั้งโปรแกรม (BUGS ข้อ 1154)
//! ชื่อกับหน่วยลองกับ exe จริงทุกตัวใน vendor/README.md 24 ธ.ค. 2569 ไม่ได้ยกมาจากเอกสาร · ค่าละเอียดชื่อตรงกับข้อมูลช่องอยู่แล้ว ที่ไม่ตรงอยู่ท้ายแถว
//! เครื่องหมาย @ ในข้อความคือที่ใส่ค่า ว่างทั้งช่องคือตัวนั้นไม่มีเรื่องนี้
//!
//! H.266 ไม่มีในตาราง ไฟล์ที่ vvencapp เขียนไม่มีเวลาของเฟรม mkvmerge ไม่รู้จัก ffmpeg ห่อแล้วเหลือ 49 จาก 72 เฟรม (ลองแล้วหกวิธี)

/// ข้อมูลจอ HDR10 ในหน่วยไหน
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Units {
    /// 0.00002 กับ 0.0001 nit แบบที่ x265 เขียน
    Steps,
    /// พิกัดสีกับ nit ตรง ๆ
    Real,
}

/// ชื่อสีแบบไหน
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ColorNames {
    /// ชื่อเดียวกับ ffmpeg
    Words,
    /// เลขในตาราง H.273
    Codes,
    Rav1e,
}

/// สวิตช์เปิดปิดเขียนยังไง
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Switches {
    /// --sao กับ --no-sao
    Pair,
    /// ชื่อเปล่าคือเปิด ไม่เขียนคือปิด
    Bare,
    /// ส่งค่าเหมือนช่องอื่น
    Value,
}

/// วิธีพูดกับตัวเข้ารหัสหนึ่งตัว
#[derive(Debug)]
pub struct Tongue {
    pub codec: &'static str,
    /// อ่านภาพจากท่อ
    pub input: &'static str,
    /// เขียนไฟล์ดิบ
    pub output: &'static str,
    /// นามสกุลของไฟล์ดิบ
    pub ext: &'static str,
    pub bits: &'static str,
    /// x264 ลดภาพทุกแบบเหลือ 4:2:0 เงียบ ๆ ถ้าไม่บอก ตัวอื่นอ่านจากหัวท่อ
    pub chroma: &'static str,
    pub crf: &'static str,
    /// ล็อกคุณภาพแบบมีเพดาน ว่างคือเขียนเหมือนไม่มีเพดาน
    pub crf_capped: &'static str,
    pub kbps: &'static str,
    /// เพดานในโหมดล็อกคุณภาพ กับในโหมดบิตเรต
    pub ceiling: [&'static str; 2],
    pub buffer: &'static str,
    pub lossless: &'static str,
    pub one_pass: &'static str,
    pub pass: &'static str,
    /// ความเร็วสุด ใช้ตอนลองก่อนรับ · aomenc ตั้งต้นที่ช้าสุด ภาพเล็กหนึ่งวินาทีใช้เกินนาที
    pub quick: &'static str,
    /// ไฟล์ที่การทำหลายรอบเขียนเพิ่มจาก STATS
    pub stats_more: &'static str,
    /// primaries transfer matrix range
    pub color: [&'static str; 4],
    pub names: ColorNames,
    /// คำของช่วงทีวีกับช่วงเต็ม
    pub ranges: [&'static str; 2],
    pub mastering: &'static str,
    pub max_cll: &'static str,
    pub units: Units,
    /// เฟรมหลักตามเวลาที่บอก
    pub keys: Keys,
    pub switches: Switches,
    /// คั่นชื่อค่ากับค่าด้วย = แทนเว้นวรรค
    pub glued: bool,
    /// สวิตช์ที่เปิดได้อย่างเดียว ไม่มีคำสั่งปิด
    pub only_on: &'static [&'static str],
    /// สวิตช์ที่ปิดได้อย่างเดียว
    pub only_off: &'static [&'static str],
    /// สวิตช์ในข้อมูลช่องที่ตัวนี้รับเป็นค่า
    pub valued: &'static [&'static str],
    /// ค่าที่ข้อมูลช่องเก็บเป็นสิบเท่า ตัวนี้รับแบบมีจุด เช่น 5.1
    pub tenths: &'static [&'static str],
    /// ค่าในข้อมูลช่องที่โปรแกรมของตัวเข้ารหัสไม่มี มีแต่ในห้องสมุด
    pub missing: &'static [&'static str],
    /// ขอ help แบบครบทุกค่า
    pub help: &'static str,
    /// ชื่อใน help ของต้นฉบับที่ข้อมูลช่องไม่ได้เก็บ ไม่ใช่ค่าที่ mod เพิ่ม
    pub usual: &'static [&'static str],
}

/// บังคับเฟรมหลักได้ทางไหน
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Keys {
    /// ไฟล์บอกชนิดเฟรม --qpfile
    File,
    /// เลขเฟรมต่อท้ายด้วย f
    Frames,
    No,
}

/// ชื่อใน help ที่เป็นเรื่องของบันทึก ข้อความช่วยเหลือ และไฟล์เข้า ไม่ใช่ค่าของการเข้ารหัส
pub const CHATTER: &[&str] = &[
    "binary-units",
    "fps-correction",
    "fullhelp",
    "help",
    "log-file",
    "log-file-level",
    "longhelp",
    "reader-options",
    "show-gb",
    "synth-lib",
    "version",
    "video-filter",
    "vs-requests",
];

/// ชื่อไฟล์สถิติของการทำหลายรอบ
pub const STATS: &str = "partial-pass";

/// ไม่มีเรื่องไหนเลย แถวที่ไม่ได้มาจากตระกูลเดียวกันสืบจากตัวนี้ ช่องที่ลืมเขียนจึงว่าง ไม่ใช่ได้คำของตัวอื่น
const BLANK: Tongue = Tongue {
    codec: "",
    input: "",
    output: "",
    ext: "",
    bits: "",
    chroma: "",
    crf: "",
    crf_capped: "",
    kbps: "",
    ceiling: ["", ""],
    buffer: "",
    lossless: "",
    one_pass: "",
    pass: "",
    quick: "",
    stats_more: "",
    color: ["", "", "", ""],
    names: ColorNames::Words,
    ranges: ["", ""],
    mastering: "",
    max_cll: "",
    units: Units::Real,
    keys: Keys::No,
    switches: Switches::Value,
    glued: false,
    only_on: &[],
    only_off: &[],
    valued: &[],
    tenths: &[],
    missing: &[],
    help: "",
    usual: &[],
};

const X264: Tongue = Tongue {
    codec: "x264",
    input: "--demuxer y4m",
    output: "-o @ -",
    ext: "264",
    bits: "--output-depth @",
    chroma: "--output-csp i@",
    crf: "--crf @",
    kbps: "--bitrate @",
    ceiling: ["--vbv-maxrate @", "--vbv-maxrate @"],
    buffer: "--vbv-bufsize @",
    lossless: "--qp 0",
    pass: "--pass @ --stats partial-pass",
    quick: "--preset ultrafast",
    stats_more: "partial-pass.mbtree",
    color: [
        "--colorprim @",
        "--transfer @",
        "--colormatrix @",
        "--range @",
    ],
    names: ColorNames::Words,
    ranges: ["tv", "pc"],
    mastering: "--mastering-display @",
    max_cll: "--cll @",
    units: Units::Steps,
    keys: Keys::File,
    switches: Switches::Pair,
    only_on: &[
        "aud",
        "bff",
        "bluray-compat",
        "constrained-intra",
        "cpu-independent",
        "dts-compress",
        "fake-interlaced",
        "filler",
        "intra-refresh",
        "non-deterministic",
        "opencl",
        "open-gop",
        "pic-struct",
        "psnr",
        "slow-firstpass",
        "ssim",
        "stitchable",
        "tff",
    ],
    only_off: &["chroma-me", "dct-decimate"],
    help: "--fullhelp",
    usual: &[],
    ..BLANK
};

const X265: Tongue = Tongue {
    codec: "x265",
    input: "--y4m --input -",
    output: "-o @",
    ext: "hevc",
    chroma: "",
    lossless: "--lossless",
    stats_more: "partial-pass.cutree",
    ranges: ["limited", "full"],
    mastering: "--master-display @",
    max_cll: "--max-cll @",
    only_on: &["intra-refresh", "lowpass-dct", "strict-cbr", "uhd-bd"],
    only_off: &[],
    valued: &["refine-ctu-distortion"],
    // มีในซอร์สต้นฉบับ บางรุ่นเปิดตอนคอมไพล์
    usual: &[
        "alpha",
        "analysis-reuse-level",
        "b-pyramid-qp-scale",
        "format",
        "fovea-delta",
        "fovea-gaze",
        "fovea-gaze-file",
        "fovea-sigma",
        "frame-packing",
        "hdr-opt",
        "intra-64x64",
        "mcstf-ref-range",
        "ml-ctu-pred",
        "ml-model-dir",
        "multiview-config",
        "num-views",
        "prepulldown-fps",
        "psfile",
        "refine-analysis-type",
        "scc",
        "sei-udu-raw",
        "selective-mcstf",
        "vfr-file",
        "zonefile-rc-init",
    ],
    ..X264
};

const SVT: Tongue = Tongue {
    codec: "svt-av1",
    input: "-i stdin",
    output: "-b @",
    ext: "ivf",
    bits: "--input-depth @",
    crf: "--crf @",
    kbps: "--rc 1 --tbr @",
    ceiling: ["--mbr @", ""],
    lossless: "--lossless 1",
    pass: "--pass @ --stats partial-pass",
    quick: "--preset 10",
    color: [
        "--color-primaries @",
        "--transfer-characteristics @",
        "--matrix-coefficients @",
        "--color-range @",
    ],
    names: ColorNames::Codes,
    ranges: ["0", "1"],
    mastering: "--mastering-display @",
    max_cll: "--content-light @",
    keys: Keys::Frames,
    tenths: &["level"],
    help: "--help",
    usual: &[
        "allow-mmap-file",
        "color-help",
        "config",
        "frames",
        "height",
        "input",
        "ivf",
        "lossless",
        "max-inter-bitrate-pct",
        "max-intra-bitrate-pct",
        "obu",
        "output",
        "recon",
        "roi-map-block-size",
        "variance-boost-curve",
        "width",
    ],
    ..BLANK
};

const AOM: Tongue = Tongue {
    codec: "aom",
    // ไม่ปิดคำถาม แล้วตัวเข้ารหัสถามว่าจะทำต่อไหม รอคำตอบจากท่อที่ส่งภาพ
    input: "--ivf --disable-warning-prompt",
    output: "-o @ -",
    bits: "--bit-depth=@",
    crf: "--end-usage=q --cq-level=@",
    crf_capped: "--end-usage=cq --cq-level=@",
    kbps: "--end-usage=vbr --target-bitrate=@",
    ceiling: ["--target-bitrate=@", ""],
    // ค่าตั้งต้นทำสองรอบเอง รอบสองอ่านท่อที่หมดแล้ว ได้ไฟล์เปล่าโดยไม่มีอะไรล้ม
    one_pass: "--passes=1",
    pass: "--passes=2 --pass=@ --fpf=partial-pass",
    quick: "--cpu-used=6",
    color: [
        "--color-primaries=@",
        "--transfer-characteristics=@",
        "--matrix-coefficients=@",
        // อ่านช่วงจากหัวท่อเอง
        "",
    ],
    glued: true,
    only_on: &["disable-kf", "use-16bit-internal"],
    missing: &["force-max-q"],
    ext: "ivf",
    names: ColorNames::Codes,
    ranges: ["0", "1"],
    help: "--help",
    ..BLANK
};

const RAV1E: Tongue = Tongue {
    codec: "rav1e",
    input: "-y",
    output: "-o @ -",
    // อ่านบิตจากหัวท่อเอง จึงไม่มีช่อง bits
    crf: "--quantizer @",
    kbps: "--bitrate @",
    quick: "--speed 10",
    color: ["--primaries @", "--transfer @", "--matrix @", "--range @"],
    names: ColorNames::Rav1e,
    ranges: ["Limited", "Full"],
    switches: Switches::Bare,
    usual: &["scene-detection"],
    ext: "ivf",
    mastering: "--mastering-display @",
    max_cll: "--content-light @",
    help: "--help",
    ..BLANK
};

pub static TONGUES: [Tongue; 5] = [X264, X265, SVT, AOM, RAV1E];

pub fn of(codec: &str) -> Option<&'static Tongue> {
    TONGUES.iter().find(|t| t.codec == codec)
}

/// แยกข้อความเป็นคำ ใส่ค่าลงที่ @ · ข้อความว่างได้รายการว่าง
pub fn say(text: &str, value: &str) -> Vec<String> {
    text.split_whitespace()
        .map(|word| word.replace('@', value))
        .collect()
}
