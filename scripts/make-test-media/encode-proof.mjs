// อ่านไฟล์เทสระบบ encode กลับมาพิสูจน์ว่าเป็นอย่างที่ตั้งใจ (BUGS ข้อ 1068 1074) · ตัวสร้างเรียกทุกไฟล์ที่เพิ่งทำเสร็จ
// ใช้: node scripts/make-test-media/encode-proof.mjs [ชื่อใน ENCODE_MEDIA …] ตรวจไฟล์ที่มีอยู่แล้ว ไม่สร้างใหม่
import { existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { checkRun, describeRun, readFrames, STRIP } from "../lib/frame-code.mjs";
import { ENCODE_MEDIA, encodeMedia } from "./encode-files.mjs";
import { TMP, ffmpeg, probe, tmp } from "./encode-tools.mjs";
import { FILM_FRAMES } from "./encode-tv.mjs";

const SIDES = { top: "บน", bottom: "ล่าง", left: "ซ้าย", right: "ขวา" };

/**
 * ความหนาของขอบดำสี่ด้านเป็นจุดภาพ วัดจากเฟรมจริงทุก step เฟรม
 * แถวไหนสว่างเฉลี่ยเกินดำในเฟรมใดเฟรมหนึ่งคือภาพ · ดูจุดที่สว่างสุดไม่ได้ การบีบทำให้แสงของภาพล้นเข้าขอบสองสามจุด
 */
export function readBorders(file, step = 97) {
  const { width: w, height: h } = probe(file, "-show_entries", "stream=width,height").streams[0],
    raw = ffmpeg(
      ["-i", file, "-map", "0:V:0", "-vf", `select='not(mod(n,${step}))',extractplanes=y`],
      ["-fps_mode", "passthrough", "-f", "rawvideo", "-"],
    ),
    // ดำคือ 16
    LIT = 24,
    rows = Array(h).fill(false),
    cols = Array(w).fill(false);
  for (let at = 0; at < raw.length; at += w * h) {
    const row = new Uint32Array(h),
      col = new Uint32Array(w);
    for (let i = 0; i < w * h; i++) {
      row[Math.floor(i / w)] += raw[at + i];
      col[i % w] += raw[at + i];
    }
    row.forEach((sum, y) => (rows[y] ||= sum > LIT * w));
    col.forEach((sum, x) => (cols[x] ||= sum > LIT * h));
  }
  return {
    top: rows.indexOf(true),
    bottom: h - 1 - rows.lastIndexOf(true),
    left: cols.indexOf(true),
    right: w - 1 - cols.lastIndexOf(true),
  };
}

/** เอาครึ่งไหนมาอ่าน · ตัวแก้สลับเส้นเติมเส้นที่ขาดเองแต่เก็บเส้นของครึ่งเดิมไว้ครบ อ่านเฉพาะเส้นเดิมเลขจึงไม่ปน */
const KEEP = {
  /** ไฟล์สลับเส้น ทุกครึ่ง */
  all: "",
  /** แก้สลับเส้นแบบสองเท่าแล้ว เฟรมคู่มาจากครึ่งบน เฟรมคี่มาจากครึ่งล่าง */
  bob: "select='eq(mod(n,4),0)+eq(mod(n,4),3)',",
  /** แก้สลับเส้นแบบเฟรมเท่าเดิม เหลือครึ่งบน */
  top: "select='not(mod(n,2))',",
};

/** เลขเฟรมของทุกครึ่งภาพตามลำดับเวลา · แยกครึ่งก่อนแล้วขยายแนวตั้งเฉพาะแถบเลข ไม่มีการเฉลี่ยข้ามครึ่ง */
export function readFields(file, keep = "all") {
  const strip = tmp(`ครึ่งภาพ-${process.pid}.mkv`),
    { x, y, cell, bits, height } = STRIP,
    w = cell * (bits + 1);
  mkdirSync(TMP, { recursive: true });
  try {
    ffmpeg(
      ["-i", file, "-map", "0:V:0", "-fps_mode", "passthrough", "-vf"],
      `setfield=tff,separatefields,${KEEP[keep]}crop=${w}:${cell / 2}:${x}:${y / 2},scale=${w}:${cell}:flags=neighbor,pad=1920:${height}:${x}:${y}:gray`,
      ["-c:v", "libx264", "-preset", "ultrafast", "-qp", 0, strip],
    );
    return readFrames(strip);
  } finally {
    rmSync(strip, { force: true });
    // ตัวสร้างไฟล์มีของค้างในนี้ระหว่างทำ เรียกเดี่ยว ๆ ไม่มี ไม่ทิ้งโฟลเดอร์ว่างไว้
    if (!readdirSync(TMP).length) rmSync(TMP, { recursive: true });
  }
}

const range = (from, to) => Array.from({ length: to - from }, (_, i) => from + i);
/** ฟิล์มแบบ 3:2 เฟรมคู่กินสองครึ่งภาพ เฟรมคี่กินสาม */
const pulldown = (from, to) => range(from, to).flatMap((n) => Array(n % 2 ? 3 : 2).fill(n));
/** เลขเฟรมที่ทุกครึ่งภาพต้องเป็น */
export const FIELDS = {
  video: () => range(0, 1440),
  film: () => pulldown(0, 1440),
  mixed: () => [...pulldown(0, FILM_FRAMES), ...range(FILM_FRAMES, 1440)],
};

function proveFields(file, kind) {
  const got = readFields(file),
    want = FIELDS[kind](),
    wrong = want.flatMap((n, i) => (got[i] === n ? [] : [`${i} ได้ ${got[i]} ต้องเป็น ${n}`])),
    { field_order: order } = probe(file, "-show_entries", "stream=field_order").streams[0],
    top = ["tt", "tb"].includes(order);
  return {
    ok: got.length === want.length && !wrong.length && top,
    text: `${got.length} ครึ่งภาพ จาก ${want.length} ${wrong.length ? `ผิด ${wrong.length} (${wrong.slice(0, 4).join(" · ")})` : "เลขเฟรมตรงทุกครึ่ง"} · ป้ายลำดับ ${order}`,
  };
}

/** ผลของไฟล์หนึ่ง key คือชื่อใน ENCODE_MEDIA */
export function prove(key, file = encodeMedia(key)) {
  const { broken, fields, border, crop, ...frames } = ENCODE_MEDIA[key];
  if (fields) return proveFields(file, fields);
  const result = checkRun(readFrames(file, { crop }), frames);
  // ไฟล์เสียโดยตั้งใจต้องอ่านได้ไม่ครบ อ่านครบแปลว่าทับไม่โดนภาพ
  if (!border) return { ok: result.ok !== Boolean(broken), text: describeRun(result) };
  const got = readBorders(file),
    same = Object.keys(SIDES).every((side) => got[side] === border[side]);
  return {
    ok: result.ok && same,
    text: `${describeRun(result)} · ขอบ ${Object.entries(SIDES)
      .map(([side, name]) => `${name} ${got[side]}`)
      .join(" ")}${same ? "" : ` ต้องเป็น ${JSON.stringify(border)}`}`,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const asked = process.argv.slice(2),
    keys = asked.length ? asked : Object.keys(ENCODE_MEDIA);
  for (const key of keys) {
    const has = existsSync(encodeMedia(key)),
      { ok, text } = has ? prove(key) : { ok: false, text: "ไม่มีไฟล์" };
    if (!ok) process.exitCode = 1;
    console.log(`${ok ? "✓" : "✗"} ${ENCODE_MEDIA[key].name} ${text}`);
  }
}
