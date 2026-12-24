// คำสั่งแบบส่งภาพผ่านท่อให้ exe ของ Rust จำลอง ส่วนที่ชั้น 3.2 เพิ่มใน venc_command_parts (ข้อตกลง 3.2 หัวข้อ 0 กับ 2)
// สองโปรแกรมต่อด้วย | ในหนึ่งรอบ · แต่ละตัวเรียกค่าเดียวกันคนละชื่อ อยู่ในตาราง STYLE ที่เดียว ชื่ออ่านจาก --help ของตัวจริง
import { fieldsOf, sent } from "./adv-data.mjs";

const own = (text) => ({ text, field: "" });
const quote = (word) => (/[\s"]/.test(word) ? `"${word.replaceAll('"', '\\"')}"` : word);

/** ลำดับช่องของป้ายสี primaries transfer matrix range แล้วตามด้วยข้อมูลจอที่ใช้ทำ HDR กับความสว่างสูงสุด */
const STYLE = {
  x264: {
    input: "--demuxer y4m",
    depth: "--output-depth",
    crf: "--crf",
    kbps: "--bitrate",
    colors: ["--colorprim", "--transfer", "--colormatrix", "--range"],
    hdr: ["--mastering-display", "--cll"],
    out: "-o partial-video.264 -",
    pass: (n) => `--pass ${n} --stats partial-pass`,
  },
  x265: {
    input: "--y4m --input -",
    depth: "--output-depth",
    crf: "--crf",
    kbps: "--bitrate",
    colors: ["--colorprim", "--transfer", "--colormatrix", "--range"],
    hdr: ["--master-display", "--max-cll"],
    out: "-o partial-video.hevc",
    pass: (n) => `--pass ${n} --stats partial-pass`,
  },
  "svt-av1": {
    input: "-i stdin",
    depth: "--input-depth",
    crf: "--crf",
    kbps: "--rc 1 --tbr",
    colors: ["--color-primaries", "--transfer-characteristics", "--matrix-coefficients", "--color-range"],
    hdr: ["--mastering-display", "--content-light"],
    out: "-b partial-video.ivf",
    pass: (n) => `--pass ${n} --stats partial-pass`,
  },
  aom: {
    input: "--ivf",
    depth: "--bit-depth",
    crf: "--end-usage=q --cq-level",
    kbps: "--end-usage=vbr --target-bitrate",
    colors: ["--color-primaries", "--transfer-characteristics", "--matrix-coefficients", ""],
    hdr: ["", ""],
    out: "-o partial-video.ivf -",
    pass: (n) => `--passes=2 --pass=${n} --fpf=partial-pass`,
    // ไม่บอกว่ารอบเดียว aomenc ทำสองรอบเอง รอบสองท่อหมดแล้ว ได้ไฟล์ว่างโดยไม่ขึ้นข้อผิดพลาด
    once: "--passes=1",
    glue: "=",
  },
  rav1e: {
    input: "",
    depth: "",
    crf: "--quantizer",
    kbps: "--bitrate",
    colors: ["--primaries", "--transfer", "--matrix", "--range"],
    hdr: ["--mastering-display", "--content-light"],
    out: "-o partial-video.ivf -",
    pass: (n) => `--${n === 1 ? "first" : "second"}-pass partial-pass`,
  },
};

/** ค่าหนึ่งตัวของ exe · สวิตช์ของ x264 x265 เป็นชื่อเปล่ากับ no- ตัวอื่นส่งเลข */
function param(codec, name, value, style) {
  const field = fieldsOf(codec).get(name);
  if (field?.kind === "switch" && ["x264", "x265"].includes(codec))
    return value === (field.off ?? "0") ? `--no-${name}` : `--${name}`;
  return `--${name}${style.glue ?? " "}${quote(value)}`;
}

/**
 * หนึ่งรอบของคำสั่ง · head คือชิ้นของ ffmpeg ก่อนถึงตัวเข้ารหัส pixels ชนิดภาพที่ส่งเข้าท่อ pass 0 คือรอบเดียว
 * bound ชื่อช่องที่คุมค่ากลาง ใช้ให้ชิ้นที่ผู้ใช้ตั้งเองกดแล้วไปถูกช่อง
 */
export function pipeParts({ head, pixels, job, source, exe, pass, bound }) {
  const { video } = job.spec,
    codec = video.encoder,
    style = STYLE[codec],
    glue = style.glue ?? " ",
    deep = /p1[02]/.exec(pixels)?.[0].slice(1) ?? "8",
    sdr = video.hdr === "sdr",
    src = source.video,
    word = (flag, value, field) => (flag && value ? [[{ text: `${flag}${glue}${value}`, field }]] : []);
  const color = (part, i) => {
    const set = video.color[part];
    return word(style.colors[i], set || (sdr && src.hdr ? "bt709" : src[part]), set ? bound(`color.${part}`) : "");
  };
  const words = [
    [{ text: quote(exe.path), field: "exe" }],
    ...(style.input ? [[own(style.input)]] : []),
    ...word(style.depth, deep, "bits"),
    ...(video.rate.mode === "crf" ? word(style.crf, String(video.rate.crf), "crf") : []),
    ...(video.rate.mode === "bitrate" ? word(style.kbps, String(video.rate.kbps), "bitrate") : []),
    ...(video.rate.mode === "size"
      ? [[own(`${style.kbps}${glue}${Math.round((video.rate.sizeMb * 8000) / 60)}`)]]
      : []),
    ...Object.keys(video.params)
      .sort()
      .map((name) => [{ text: param(codec, name, sent(video.params[name]), style), field: name }]),
    ...["primaries", "transfer", "matrix", "range"].flatMap(color),
    ...(src.hdr && !sdr
      ? [...word(style.hdr[0], quote(src.mastering), ""), ...word(style.hdr[1], src.maxCll, "")]
      : []),
    ...(video.extra.trim() ? [[{ text: video.extra.trim(), field: "extra" }]] : []),
    ...(pass ? [[{ text: style.pass(pass), field: "passes" }]] : style.once ? [[own(style.once)]] : []),
    [own(style.out)],
  ];
  const join = (list) => list.flatMap((w, i) => (i ? [own(" "), ...w] : w));
  return [
    ...join([
      ...head,
      [own("-f yuv4mpegpipe -strict -1")],
      [{ text: `-pix_fmt ${pixels}`, field: "bits" }],
      [own("-")],
    ]),
    own(" | "),
    ...join(words),
  ];
}
