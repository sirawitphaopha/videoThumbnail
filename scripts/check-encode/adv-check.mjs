// ข้อที่ขัดกันของค่าละเอียด เครื่องเล่นปลายทาง และช่วงเวลา ของ Rust จำลอง ส่วนที่ชั้น 1.4 เพิ่มใน venc_check (BUGS ข้อ 1075)
// เขียนแยกจาก src/lib/encode/fields.ts โดยตั้งใจ หน้าจอกับ Rust ตัดสินไม่ตรงกันเมื่อไหร่ตัวตรวจจะเห็น
import { DEVICES, FIELDS, codecOf, fieldsOf } from "./adv-data.mjs";

const between = ({ min, max }) =>
  min === undefined ? `รับไม่เกิน ${max}` : max === undefined ? `รับตั้งแต่ ${min} ขึ้นไป` : `รับตั้งแต่ ${min} ถึง ${max}`;
const outside = (text, limit) => {
  if (!text.trim() || Number.isNaN(Number(text))) return "ใส่ได้เฉพาะตัวเลข";
  return Number(text) < limit.min || Number(text) > limit.max ? between(limit) : null;
};

/** ค่านี้ใช้กับช่องนี้ไม่ได้เพราะอะไร */
export function wrong(field, value) {
  if (field.words?.some((w) => w.value === value)) return null;
  if (!value.trim()) return "ยังไม่ได้ใส่ค่า";
  if (field.kind === "number")
    return outside(value, field) ?? (field.whole && Number(value) % 1 ? "ใส่ได้เฉพาะเลขจำนวนเต็ม" : null);
  if (field.kind === "switch") return [field.on ?? "1", field.off ?? "0"].includes(value) ? null : "เลือกได้แค่เปิดกับปิด";
  if (field.kind === "choice") {
    const known = field.choices.map((c) => c.value),
      odd = (field.many ? value.split(",") : [value]).find((v) => !known.includes(v));
    return odd === undefined ? null : `ไม่มีตัวเลือก ${odd}`;
  }
  if (field.kind === "parts") {
    const given = value.split(field.join);
    if (given.length !== field.parts.length) return `ต้องใส่ ${field.parts.length} ค่า`;
    return field.parts.map((p, i) => outside(given[i], p) && `${p.name} ${outside(given[i], p)}`).find(Boolean) ?? null;
  }
  if (field.kind === "matrix") {
    const cells = value.split(",").map(Number);
    if (cells.length !== field.size) return `ต้องใส่ครบ ${field.size} ช่อง`;
    return cells.every((c) => Number.isInteger(c) && c >= 1 && c <= 255) ? null : "แต่ละช่องรับตั้งแต่ 1 ถึง 255";
  }
  return null;
}

/** ค่าที่ตัวเข้ารหัสใช้จริงของทุกช่อง ที่ตั้งเองชนะ */
export function valuesOf(id, params) {
  const d = FIELDS[id]?.defaults;
  if (!d) return params;
  const speed = params[codecOf(id).speedParam] ?? d.base[codecOf(id).speedParam],
    tune = params.tune;
  return { ...d.base, ...d.speed[speed], ...d.tune[tune], ...d.pair[`${speed}/${tune}`], ...params };
}

/** ช่องที่ ffmpeg ส่งให้ไม่ได้ เปิดเมื่อเลือกตัวต้นฉบับ · การ์ดจอกับ vvenc ไม่มีตัวต้นฉบับให้เลือก exe จึงว่างเสมอ */
const opened = (field, exe) => field.use === "yes" || (!!exe && field.later === "encoder");

function params(job, add, exe) {
  const { encoder, params: set } = job.spec.video,
    fields = fieldsOf(encoder),
    now = valuesOf(encoder, set);
  for (const [name, value] of Object.entries(set)) {
    const field = fields.get(name),
      say = (block, text) => add(`params.${name}`, block, `${name} ${text}`);
    if (!field) {
      if (exe?.adds.includes(name)) continue;
      if (fields.size) say(true, `ใช้ไม่ได้ ${codecOf(encoder).label} ไม่มีค่าชื่อนี้`);
      continue;
    }
    const bad = wrong(field, value);
    if (!opened(field, exe)) say(true, `ใช้ไม่ได้ ${field.why}`);
    else if (bad) say(true, bad);
    else if (field.limit?.value === value && Number(now[field.limit.name]) > field.limit.max)
      say(true, `เป็น ${value} ได้เมื่อ ${field.limit.name} ไม่เกิน ${field.limit.max}`);
    else if (field.parent?.off.includes(now[field.parent.name] ?? ""))
      say(false, `ไม่มีผล เพราะ ${field.parent.name} ปิดอยู่`);
  }
}

/** ค่าที่ห้ามใช้ทุกทาง (รายงานข้อ 10.3) */
const NEVER = { aom: ["sframe-mode"], x265: ["ctu-info"] };
const TAKEN = "-i -map -y -n -f -t -to -ss -vf -filter:v -c -c:v -vcodec -pass -pix_fmt -crf -b:v -r".split(" ");
function extra(job, add) {
  const { encoder, extra: text } = job.spec.video,
    words = text.trim().split(/\s+/).filter(Boolean),
    banned = (NEVER[encoder] ?? []).find((n) => new RegExp(`(^|[\\s:])${n}=`).test(text)),
    own = words.find((w) => TAKEN.includes(w)),
    loose = words.find((w, i) => !w.startsWith("-") && !words[i - 1]?.startsWith("-"));
  if (((text.match(/"/g) ?? []).length + (text.match(/'/g) ?? []).length) % 2)
    add("video.extra", true, "เครื่องหมายคำพูดเปิดไว้แล้วไม่ได้ปิด");
  else if (banned) add("video.extra", true, `${banned} ห้ามใช้ ตั้งแล้วตัวเข้ารหัสล้มหรือค้าง`);
  else if (own) add("video.extra", true, `${own} โปรแกรมตั้งให้เองจากช่องอื่น`);
  else if (loose) add("video.extra", true, `${loose} ไม่ได้อยู่หลังตัวเลือก ค่าทุกตัวต้องขึ้นต้นด้วยขีด เช่น -g 240`);
}

const level = (text) => Number(/^\d+(\.\d+)?$/.test(text) ? text : NaN);
function device(job, src, size, add) {
  const { video, container } = job.spec,
    to = DEVICES.find((d) => d.id === video.device);
  if (!to) return;
  const codec = codecOf(video.encoder),
    can = to.codecs[codec.codec],
    say = (text) => add("device", false, `${to.name} ${text}`);
  if (!can) return say(`เล่น ${codec.format} ไม่ได้`);
  if (to.containers && container !== "raw" && !to.containers.includes(container))
    say(`ไม่เล่นไฟล์ ${container.toUpperCase()} รับ ${to.containers.join(" ").toUpperCase()}`);
  const now = valuesOf(video.encoder, video.params),
    bits = video.bits || src.video.bits,
    kbps = Math.max(video.rate.maxKbps, video.rate.mode === "bitrate" ? video.rate.kbps : 0),
    top = can.levelIn?.[container] ?? can.level,
    over = (value, most, what) => most != null && value > most && say(`รับ${what}ไม่เกิน ${most} ที่ตั้งไว้ ${value}`);
  if (bits > can.bits) say(`รับไม่เกิน ${can.bits} บิต ที่ตั้งไว้ ${bits} บิต`);
  if (can.maxW && (Math.max(size.w, size.h) > can.maxW || Math.min(size.w, size.h) > can.maxH))
    say(`รับภาพไม่เกิน ${can.maxW} × ${can.maxH} ไฟล์ใหม่ ${size.w} × ${size.h}`);
  over(src.video.fps, can.maxFps, "เฟรมต่อวินาที");
  over(kbps, can.maxKbps, "บิตเรต kbps ");
  over(video.rate.bufKbps, can.bufKbps, "บัฟเฟอร์ kbps ");
  over(Number(now.ref), can.refs, "เฟรมอ้างอิง");
  over(Number(now.bframes), can.bframes, " B-frame ");
  if (top && level(now.level) > level(top)) say(`รับ level ไม่เกิน ${top} ที่ตั้งไว้ ${now.level}`);
  if (src.video.hdr && video.hdr === "keep" && can.hdr && !can.hdr.includes(src.video.hdr)) say("เล่นภาพ HDR ไม่ได้");
}

const clock = (s) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${(s % 60).toFixed(3).padStart(6, "0")}`;
function zones(job, src, add) {
  const list = job.zones ?? [],
    end = src.duration,
    order = list.toSorted((a, b) => a.from - b.from);
  if (!list.length) return;
  const say = (text) => add("zones", true, text),
    clash = order.find((z, i) => i && z.from < order[i - 1].to),
    late = list.find((z) => z.to > end + 0.001),
    empty = list.find((z) => !(z.to > z.from) || z.from < 0),
    odd = list.find((z) => !(z.value > 0) || (z.mode === "qp" && (z.value > 51 || z.value % 1)));
  if (!["x264", "x265"].includes(job.spec.video.encoder))
    return say(`${codecOf(job.spec.video.encoder).label} ตั้งคุณภาพแยกช่วงเวลาไม่ได้ ใช้ได้กับ x264 และ x265`);
  if (empty) say(`ช่วงที่เริ่ม ${clock(empty.from)} เวลาจบต้องอยู่หลังเวลาเริ่ม`);
  if (clash) say(`ช่วงที่เริ่ม ${clock(clash.from)} ซ้อนกับช่วงก่อนหน้า`);
  if (late) say(`ช่วงที่จบ ${clock(late.to)} เกินความยาวเรื่อง ${clock(end)}`);
  if (odd) say(`ช่วงที่เริ่ม ${clock(odd.from)} ${odd.mode === "qp" ? "QP รับจำนวนเต็มตั้งแต่ 0 ถึง 51" : "ตัวคูณต้องมากกว่า 0"}`);
}

/** size คือขนาดภาพของไฟล์ใหม่ · exe ตัวต้นฉบับที่งานเลือก ไม่มีคือตัวที่แนบ */
export function advProblems(job, src, size, exe = null) {
  const found = [],
    add = (field, block, text) => found.push({ field, block, text });
  if (!codecOf(job.spec.video.encoder)) return found;
  params(job, add, exe);
  extra(job, add);
  device(job, src, size, add);
  zones(job, src, add);
  return found;
}
