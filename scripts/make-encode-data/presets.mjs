// ชุดตั้งต้น 55 ชุด แปลงจากข้อความคำสั่ง ffmpeg ที่เคาะและลองแล้ว เป็นค่าที่แก้ต่อได้ (VideoEncodeSpec) (BUGS ข้อ 1068)
// ตัวเลือกทุกตัวในคำสั่งต้องถูกหยิบไปลงช่อง เหลือแม้ตัวเดียวหยุดทันที จะได้ไม่มีค่าหายไปเงียบ ๆ
import { audioRule } from "./audio.mjs";
import { CPU, defaultValue, screenText, source } from "./source.mjs";

/** ของในไฟล์ที่กล่องไฟล์นั้นเก็บได้อย่างน้อยหนึ่งแบบ · ซับที่ชนิดไม่ตรง ตัวแปลงเป็นคนเปลี่ยนชนิดหรือบอกเหตุผล */
const HOLDS = {
  mkv: { subs: true, chapters: true, fonts: true, cover: true },
  mp4: { subs: true, chapters: true, fonts: false, cover: true },
  mov: { subs: true, chapters: true, fonts: false, cover: true },
  webm: { subs: true, chapters: true, fonts: false, cover: false },
  m2ts: { subs: true, chapters: false, fonts: false, cover: false },
};
/** เว็บอ่านแค่ภาพกับเสียง ของอื่นไม่ขึ้นหน้าเว็บ แถมกินที่ในชุดที่จำกัดขนาด */
const FOR_UPLOAD = { subs: false, chapters: false, fonts: false, cover: false };

/** ชื่อที่บนจอต้องต่างจากต้นทาง · FFV1 ชื่อคล้าย AV1 ต้องบอก lossless เสมอ (รายงานข้อ 12.12) */
const SCREEN_NAME = { "preservation-ffv1": "FFV1 (lossless)", "preservation-ffv1-flac": "FFV1 (lossless) + FLAC" };
/** หมายเหตุที่ต้นทางเขียนแบบบันทึกกันเอง */
const SCREEN_NOTE = {
  "matroska-h264-10-bit-super-hq": "คุณภาพสูงแบบ 10 บิต เล่นด้วยโปรแกรมบนคอม เครื่องเล่นส่วนใหญ่เปิดไม่ได้",
  "devices-blu-ray": "ได้ไฟล์ M2TS ต้องทำโครงแผ่นต่อเอง และใช้กับหนัง 23.976 หรือ 24 เฟรม",
};

/** ค่าที่มากับวิธีคุมคุณภาพของตัวเข้ารหัสนั้นอยู่แล้ว ตัวสร้างคำสั่งใส่ให้จาก rate.mode ไม่ต้องเก็บซ้ำ */
const IMPLIED = { rc: ["vbr", "cqp"], "b:v": ["0", "คำนวณ"] };
/** AMD ตั้ง QP แยกเฟรม P กับ B ห่างจากเฟรม I เท่านี้ ตัวสร้างคำสั่งคิดจาก rate.crf ให้ · เก็บเป็นเลขตายตัวแล้วเลื่อนคุณภาพ เฟรมส่วนใหญ่ไม่ขยับตาม */
const QP_STEPS = { qp_p: 2, qp_b: 4 };
/** ชื่อช่องคุณภาพคงที่ของแต่ละตัว ลงช่อง rate.crf ช่องเดียวกัน */
const QUALITY = ["crf", "cq", "qp_i", "global_quality"];
const PIXELS = { p010le: [10, "420"], nv12: [8, "420"] };

export const presetId = (group, name) =>
  `${group} ${name}`
    .toLowerCase()
    .replace(/h\.(\d)/g, "h$1")
    .replace(/(\d):(\d)/g, "$1x$2")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** คำสั่งเป็นคู่ชื่อกับค่า · -map ซ้ำได้เพราะบอกแค่ว่าเอาแทร็กเสียงสองรอบ */
function options(text) {
  const words = text.split(" "),
    map = new Map();
  for (let i = 0; i < words.length; i += 2) {
    const name = words[i].slice(1);
    if (!words[i].startsWith("-") || (map.has(name) && name !== "map")) throw new Error(`อ่านคำสั่งไม่ออก ${words[i]}`);
    map.set(name, words[i + 1]);
  }
  return map;
}

function pixels(name) {
  if (PIXELS[name]) return PIXELS[name];
  const m = name.match(/^yuv(420|422|444)p(10le)?$/);
  if (!m) throw new Error(`ไม่รู้จักรูปแบบภาพ ${name}`);
  return [m[2] ? 10 : 8, m[1]];
}

/** ค่าในก้อน -x265-params เป็นคู่ · no-sao=1 เขียนเป็น sao 0 ให้ชื่อตรงกับช่องในแผง */
const packed = (text) =>
  (text ?? "")
    .split(":")
    .filter(Boolean)
    .map((pair) => {
      const [name, value] = pair.split("=");
      return name.startsWith("no-") ? [name.slice(3), value === "1" ? "0" : "1"] : [name, value];
    });

const PACKS = { x264: "x264-params", x265: "x265-params", "svt-av1": "svtav1-params" };
const known = Object.fromEntries(CPU.map((n) => [n, new Map(source(n).items.map((i) => [i.name, i]))]));

/** preset ที่ตรงกับค่าตั้งต้นของตัวเข้ารหัสไม่ต้องเก็บ (ข้อตกลงใน spec.rs) · ค่าอื่นเก็บไว้เสมอแม้เท่าค่าตั้งต้น เพราะ preset กับ tune เปลี่ยนค่าตั้งต้นของมันได้ */
const needed = (encoder, name, value) =>
  name !== "preset" || !known[encoder] || defaultValue(known[encoder].get(name)) !== value;

function rateOf(preset, take, params) {
  const rate = { mode: "crf", crf: 20, kbps: 0, passes: 2, sizeMb: 0, maxKbps: 0, bufKbps: 0 };
  for (const name of QUALITY) {
    const value = take(name);
    if (value !== undefined) rate.crf = Number(value);
  }
  for (const [name, values] of Object.entries(IMPLIED)) {
    const value = take(name);
    if (value !== undefined && !values.includes(value)) throw new Error(`${preset.name} ไม่รู้จัก ${name} ${value}`);
  }
  for (const [name, step] of Object.entries(QP_STEPS)) {
    const value = take(name);
    if (value !== undefined && Number(value) !== rate.crf + step) throw new Error(`${preset.name} ${name} ห่างไม่ตรงแบบ`);
  }
  if (preset.lossless) {
    // x264 สั่งด้วย qp 0 x265 สั่งด้วย lossless=1 เป็นเรื่องของตัวสร้างคำสั่ง
    take("qp");
    params.delete("lossless");
    rate.mode = "lossless";
  } else if (preset.group === "Production") rate.mode = "fixed";
  else if (preset.targetMB) Object.assign(rate, { mode: "size", sizeMb: preset.targetMB });
  const cap = (name) => {
    const value = Number(params.get(name) ?? 0);
    params.delete(name);
    return value;
  };
  return { ...rate, maxKbps: cap("vbv-maxrate"), bufKbps: cap("vbv-bufsize") };
}

/** ชุดแนวตั้งบอกขนาดเป็น 1080x1920 · โปรแกรมเก็บเป็นสัดส่วนกับด้านสั้น */
function pictureOf(preset, take) {
  take("vf");
  const m = preset.resolution.match(/^(\d+)x(\d+)$/);
  if (!m) return { short: 0, aspect: "", aspectFit: "" };
  const [w, h] = [Number(m[1]), Number(m[2])],
    aspect = ["9:16", "4:5", "1:1"].find((a) => a.split(":").reduce((x, y) => x / y) === w / h);
  if (!aspect) throw new Error(`ไม่รู้จักสัดส่วน ${preset.resolution}`);
  return { short: Math.min(w, h), aspect, aspectFit: "crop" };
}

function specOf(preset) {
  const left = options(preset.ffmpeg),
    take = (name) => {
      const value = left.get(name);
      left.delete(name);
      return value;
    };
  const encoder = preset.video;
  take("c:v");
  // ป้าย hvc1 ต้องมีกับ H.265 ทุกไฟล์ใน MP4 กับ MOV ไม่ใช่แค่ชุด Apple ตัวสร้างคำสั่งจึงใส่เอง ไม่เก็บในชุด
  take("tag:v");
  const picture = pictureOf(preset, take),
    [bits, chroma] = pixels(take("pix_fmt")),
    audio = audioRule(take),
    params = new Map(packed(take(PACKS[encoder]))),
    rate = rateOf(preset, take, params);
  const direct = known[encoder] ? ["preset", "tune"] : [...left.keys()];
  const own = direct.filter((n) => left.has(n)).map((n) => [n.replace(/:v$/, ""), take(n)]);
  if (left.size) throw new Error(`${preset.group} ${preset.name} ยังไม่มีช่องให้ ${[...left.keys()].join(" ")}`);
  const same = rate.mode === "lossless";
  return {
    container: preset.container,
    video: {
      encoder,
      rate,
      // lossless ใช้บิตกับสีเท่าต้นฉบับเสมอ ไม่งั้นต้นฉบับ 10 บิตถูกลดเหลือ 8 (รายงานข้อ 12.10)
      bits: same ? 0 : bits,
      chroma: same ? "" : chroma,
      params: Object.fromEntries([...own, ...params].filter(([n, v]) => needed(encoder, n, v))),
      extra: "",
      hdr: "keep",
      keysAtChapters: false,
      color: { primaries: "", transfer: "", matrix: "", range: "" },
    },
    picture,
    audio,
    ...(preset.group === "Web" && preset.container === "mp4" ? FOR_UPLOAD : HOLDS[preset.container]),
  };
}

export const presets = () =>
  source("presets").presets.map((p) => {
    const id = presetId(p.group, p.name);
    return {
      id,
      group: p.group,
      name: SCREEN_NAME[id] ?? p.name,
      note: SCREEN_NOTE[id] ?? screenText(p.note ?? ""),
      // ข้อจำกัดของเว็บปลายทาง เตือนก่อนเริ่ม ไม่ห้ามทำ (รายงานข้อ 12.13)
      ...(p.limits && { limits: p.limits }),
      spec: specOf(p),
    };
  });
