/* ขนาดภาพของไฟล์ใหม่ไว้บอกบนจอก่อนเริ่ม (BUGS ข้อ 1069 · รายงานข้อ 18.6.5)
   🔴 สูตรเดียวกับ plan() ใน src-tauri/src/vencode/filters.rs แก้ที่นั่นต้องแก้ที่นี่ กรณีเทสใน picture.test.ts ยกมาจากเทสของ Rust
   ไม่ขยายภาพ เลขที่เลือกคือด้านสั้น วิดีโอแนวตั้งจึงใช้เลขเดียวกับแนวนอน */
import type { PictureSpec, SourceVideo } from "../api";

export type Size = { w: number; h: number };
type Shape = Pick<SourceVideo, "width" | "height" | "sar" | "rotation">;

const evenDown = (v: number) => Math.max(2, Math.floor(v / 2 + 1e-6) * 2);
const even = (v: number) => Math.max(2, Math.round(v / 2) * 2);
/** 9:16 เป็นความกว้างต่อความสูง ค่าที่ใช้ไม่ได้คืน 0 */
const ratio = (text: string) => {
  const [a = NaN, b = NaN] = text.split(":").map(Number);
  const r = a / b;
  return Number.isFinite(r) && r > 0.05 && r < 20 ? r : 0;
};
const withShort = (r: number, short: number): Size =>
  r < 1 ? { w: even(short), h: even(short / r) } : { w: even(short * r), h: even(short) };
const limit = (short: number, natural: number) => (short ? Math.min(short, natural) : natural);

/** ขนาดหลังหมุนกับอัตราส่วนจุดภาพ */
function frameOf(v: Shape) {
  const [a = NaN, b = NaN] = v.sar.split(":").map(Number);
  const raw = a / b,
    sar = Number.isFinite(raw) && raw > 0 ? raw : 1;
  return Math.abs(v.rotation) % 180 === 90
    ? { w: v.height, h: v.width, sar: 1 / sar }
    : { w: v.width, h: v.height, sar };
}

/** chroma คือสีของไฟล์ใหม่ สีครึ่งความละเอียดใช้ด้านเป็นเลขคี่ไม่ได้ */
export function outSize(p: PictureSpec, v: Shape, chroma: string): Size {
  const f = frameOf(v),
    sw = f.w * f.sar,
    sh = f.h,
    r = ratio(p.aspect);
  if (r && (p.aspectFit === "pad" || p.aspectFit === "blur")) {
    const natural = r < sw / sh ? withShort(r, sw * (r < 1 ? 1 : 1 / r)) : withShort(r, sh * (r < 1 ? r : 1));
    return withShort(r, limit(p.short, Math.min(natural.w, natural.h)));
  }
  if (r) {
    const w = Math.min(f.w, (f.h * r) / f.sar),
      h = Math.min(f.h, (f.w * f.sar) / r),
      natural = Math.min(w * f.sar, h),
      short = limit(p.short, natural);
    return Math.abs(f.sar - 1) < 1e-6 && short >= natural ? { w: evenDown(w), h: evenDown(h) } : withShort(r, short);
  }
  if (p.short && p.short < Math.min(sw, sh)) return withShort(sw / sh, p.short);
  const halved = chroma === "420" || chroma === "422";
  return halved ? { w: evenDown(f.w), h: evenDown(f.h) } : { w: f.w, h: f.h };
}

/** เหตุสั้น ๆ ที่ขนาดไม่เท่าต้นฉบับ หรือไม่เท่าที่ชุดตั้งไว้ · ว่างคือไม่มีอะไรต้องบอก */
export function sizeWhy(p: PictureSpec, v: Shape, out: Size): string {
  const f = frameOf(v),
    small = p.short > Math.min(out.w, out.h);
  if (ratio(p.aspect)) {
    const how = p.aspectFit === "pad" ? "เติมขอบ" : p.aspectFit === "blur" ? "เติมขอบเบลอ" : "ตัดขอบ";
    return `${how}ให้เป็น ${p.aspect}${small ? ` และไม่ขยายภาพให้ถึง ${p.short}` : ""}`;
  }
  if (small) return `ต้นฉบับเล็กกว่า ${p.short} จึงไม่ขยายภาพ`;
  if (p.short && Math.min(out.w, out.h) < Math.min(f.w, f.h)) return `ย่อด้านสั้นเหลือ ${p.short}`;
  return "";
}
