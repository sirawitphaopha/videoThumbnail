// อ่านภาพจากไฟล์ที่โปรแกรมจริงทำ แล้วเทียบกันทีละจุด (BUGS ข้อ 1074) · ใช้โดย check-encode-picture-live.mjs
import { ffmpeg } from "../make-test-media/encode-tools.mjs";

/** ภาพเป็นจุดล้วน คืน Buffer ต่อเฟรม · at คือเลขเฟรมที่ต้องการเฟรมเดียวของไฟล์ 24 เฟรมต่อวินาที */
export function pixels(file, { filter = "", format = "rgb24", bytes, at }) {
  // เผื่อครึ่งเฟรมก่อนหน้า กระโดดไปแล้วเฟรมแรกที่ได้คือเฟรมที่ต้องการพอดี
  const seek = at === undefined ? [] : ["-ss", Math.max(0, (at - 0.5) / 24).toFixed(4)],
    one = at === undefined ? [] : ["-frames:v", 1];
  const raw = ffmpeg(
    [...seek, "-i", file, "-map", "0:v:0", ...one, "-vf", `${filter ? `${filter},` : ""}format=${format}`],
    ["-fps_mode", "passthrough", "-f", "rawvideo", "-"],
  );
  return Array.from({ length: Math.floor(raw.length / bytes) }, (_, i) => raw.subarray(i * bytes, (i + 1) * bytes));
}

/** ต่างกันมากสุดกี่ระดับ กับเฉลี่ยต่อจุด */
export function differ(a, b) {
  if (a?.length !== b?.length) return { max: 255, mean: 255, why: `ขนาดไม่เท่ากัน ${a?.length} กับ ${b?.length}` };
  let max = 0,
    sum = 0;
  for (let i = 0; i < a.length; i++) {
    const d = Math.abs(a[i] - b[i]);
    if (d > max) max = d;
    sum += d;
  }
  return { max, mean: sum / a.length };
}

/**
 * ภาพที่ตัดแล้วตรงกับส่วนของต้นฉบับที่ควรเหลือไหม · เทียบที่ตำแหน่งพอดีกับเลื่อนไปหนึ่งจุดสี่ทาง ตำแหน่งพอดีต้องใกล้กว่าชัดเจน
 * ใช้เฟรมที่มีลายละเอียด (ฉากที่สี่) เลื่อนไปจุดเดียวค่าต่างกระโดดเจ็ดเท่า
 */
export function sitsExactly(source, made, { left, top, w, h, frame, full = { w: 1920, h: 1080 } }) {
  const [was] = pixels(source, { format: "gray", bytes: full.w * full.h, at: frame }),
    [now] = pixels(made, { format: "gray", bytes: w * h, at: frame });
  if (!was || !now) return { ok: false, why: "อ่านเฟรมไม่ได้" };
  const off = (dx, dy) => {
    let sum = 0;
    // เว้นริมหนึ่งจุด ส่วนที่เลื่อนออกไปโดนขอบดำ
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++) sum += Math.abs(was[(y + top + dy) * full.w + x + left + dx] - now[y * w + x]);
    return sum / ((w - 2) * (h - 2));
  };
  const here = off(0, 0),
    near = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ].map(([x, y]) => off(x, y));
  return { ok: near.every((d) => d > here * 3), here: +here.toFixed(2), near: near.map((d) => +d.toFixed(2)) };
}

/** วิธีแปลงเป็น RGB ที่ ffmpeg ทำได้ต่างกันหนึ่งถึงเจ็ดระดับ ภาพบนจอใช้วิธีไหนไม่สำคัญ ขอให้มีวิธีหนึ่งที่ตรงทุกจุด */
const TO_RGB = [
  "bicubic",
  "bicubic+accurate_rnd",
  "bicubic+accurate_rnd+full_chroma_int",
  "bicubic+accurate_rnd+full_chroma_int+full_chroma_inp",
  "lanczos+accurate_rnd+full_chroma_int",
];
/** เฟรมไหนของไฟล์เหมือนภาพ PNG ที่สุด ต่างเท่าไหร่ และเฟรมอื่นใกล้สุดต่างเท่าไหร่ */
export function closestFrame(png, file, { w, h }) {
  const bytes = w * h * 3,
    [screen] = pixels(png, { bytes });
  let best = null;
  for (const flags of TO_RGB) {
    const far = pixels(file, {
        filter: `scale=in_color_matrix=bt709:in_range=tv:out_range=pc:flags=${flags}`,
        bytes,
      }).map((f) => differ(screen, f)),
      n = far.reduce((a, d, i) => (d.mean < far[a].mean ? i : a), 0),
      others = Math.min(...far.filter((_, i) => i !== n).map((d) => d.mean));
    if (!best || far[n]?.mean < best.mean) best = { ...far[n], frame: n, count: far.length, others, flags };
    if (best.max <= 1) break;
  }
  return best;
}

/** ที่อยู่บนดิสก์จาก src ของ img ที่ Tauri แปลงแล้ว */
export const diskPath = (src) => decodeURIComponent(new URL(src).pathname.slice(1));
