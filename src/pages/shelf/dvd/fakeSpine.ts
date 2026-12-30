/* สันปลอมของเรื่องที่รูปปกไม่มีสัน พื้นสีประจำเรื่อง รหัสกับชื่อเรื่องแนวตั้ง (BUGS ข้อ 1382 · ROADMAP ข้อ 75.6)
   วางของเหมือนสันจริง แถบบนเป็นค่าย ชื่อเรื่องต่อลงมา รหัสอยู่ล่าง ปนกับสันจริงบนชั้นแล้วไม่สะดุดตา */
import { ratio } from "../../../lib/tones/color";
import { CELL } from "./dvdSheet";

export type SpineText = { code: string; title: string; studio: string };

/** ผสมสีกับดำหรือขาว t 0 ถึง 1 · รับและคืน #rrggbb */
export function shade(hex: string, to: 0 | 255, t: number): string {
  const n = parseInt(hex.slice(1), 16);
  return (
    "#" +
    [16, 8, 0]
      .map((s) => Math.round(((n >> s) & 255) * (1 - t) + to * t))
      .map((v) => v.toString(16).padStart(2, "0"))
      .join("")
  );
}

/** สีตัวหนังสือที่อ่านออกบนพื้นนี้ เป็นโทนเดียวกับพื้น · ต่างจากพื้นอย่างน้อย 4.5 เท่า */
export function inkOn(fill: string): string {
  const to = ratio(fill, "#ffffff") >= ratio(fill, "#000000") ? 255 : 0;
  for (let t = 0.6; t < 1; t += 0.05) {
    const c = shade(fill, to, t);
    if (ratio(fill, c) >= 4.5) return c;
  }
  return to ? "#ffffff" : "#000000";
}

/** ตัดข้อความให้พอดีที่ ตัดระหว่างตัวอักษรที่คนเห็น ไม่ผ่าสระกับวรรณยุกต์ */
export function fitText(text: string, room: number, wide: (t: string) => number): string {
  if (wide(text) <= room) return text;
  const parts = [...new Intl.Segmenter("th", { granularity: "grapheme" }).segment(text)].map((s) => s.segment);
  let lo = 0,
    hi = parts.length;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (wide(parts.slice(0, mid).join("").trimEnd()) <= room) lo = mid;
    else hi = mid - 1;
  }
  return parts.slice(0, lo).join("").trimEnd();
}

/** วาดสันขนาดหนึ่งช่องของรูปใหญ่ · font คือชุดฟอนต์ของโปรแกรม (canvasFamily) · size ขนาดที่ใช้จริง ไม่ต้องย่อทีหลัง */
export function fakeSpine(
  s: SpineText,
  fill: string,
  font: string,
  size: { w: number; h: number } = CELL,
): HTMLCanvasElement {
  const cv = document.createElement("canvas"),
    // วาดในแรม ผืนเล็กเก้าร้อยผืนบนการ์ดจอส่งต่อช้ากว่า (BUGS ข้อ 1427)
    c = cv.getContext("2d", { willReadFrequently: true }),
    { w, h } = CELL,
    ink = inkOn(fill),
    band = Math.round(h * 0.075);
  [cv.width, cv.height] = [size.w, size.h];
  if (!c) throw new Error("เปิดผืนวาดสันไม่ได้");
  c.scale(size.w / w, size.h / h);
  const wide = (t: string) => c.measureText(t).width;
  c.fillStyle = fill;
  c.fillRect(0, 0, w, h);
  c.fillStyle = ink;
  c.fillRect(0, 0, w, band);
  c.textBaseline = "middle";
  // ค่ายที่แถบบน คำแรกพอ ชื่อยาวกว่าช่องบีบเข้า
  c.fillStyle = fill;
  c.textAlign = "center";
  c.font = `700 ${Math.round(w * 0.3)}px ${font}`;
  c.fillText(s.studio.split(" ")[0] ?? "", w / 2, band / 2 + 1, w * 0.88);
  // รหัสกับชื่อเรื่องอ่านจากบนลงล่างแบบสันดีวีดี
  c.fillStyle = ink;
  c.textAlign = "left";
  c.translate(w / 2, 0);
  c.rotate(Math.PI / 2);
  const pad = h * 0.022,
    codeAt = h - pad;
  c.font = `600 ${Math.round(w * 0.36)}px ${font}`;
  const code = Math.min(wide(s.code), h * 0.3);
  c.fillText(s.code, codeAt - code, 0, code);
  const from = band + pad;
  c.font = `700 ${Math.round(w * 0.5)}px ${font}`;
  c.fillText(fitText(s.title, codeAt - code - pad * 1.6 - from, wide), from, 0);
  return cv;
}
