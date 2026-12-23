/* ขนาดกับส่วนของภาพในไฟล์ใหม่ ไว้บอกบนจอและวางภาพก่อนกับหลังให้ตรงจุดกัน (BUGS ข้อ 1069 1074 · รายงานข้อ 18.6.5)
   🔴 สูตรเดียวกับ src-tauri/src/vencode/filters/shape.rs แก้ที่นั่นต้องแก้ที่นี่ กรณีเทสใน picture.test.ts ยกมาจากเทสของ Rust
   ลำดับ ตัดขอบ → หมุน → ทำสัดส่วนกับย่อ → เติมขอบ · เลขที่เลือกคือด้านสั้น วิดีโอแนวตั้งจึงใช้เลขเดียวกับแนวนอน */
import type { Edges, PictureSpec, SourceVideo, VideoEncodeSpec } from "../api";
import { filtersOf, NO_EDGES } from "./filtersOff";

export type Size = { w: number; h: number };
export type Box = Size & { x: number; y: number };
export type Shape = Pick<SourceVideo, "width" | "height" | "sar" | "rotation">;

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

/** ขนาดหลังหมุนตามป้ายในไฟล์ กับอัตราส่วนจุดภาพ · ขอบที่ตัดนับบนภาพนี้ */
export function frameOf(v: Shape): Size & { sar: number } {
  const [a = NaN, b = NaN] = v.sar.split(":").map(Number);
  const raw = a / b,
    sar = Number.isFinite(raw) && raw > 0 ? raw : 1;
  return Math.abs(v.rotation) % 180 === 90
    ? { w: v.height, h: v.width, sar: 1 / sar }
    : { w: v.width, h: v.height, sar };
}

/** สีของไฟล์ใหม่ แบบไม่เสียคุณภาพกับชุดที่ไม่กำหนดใช้ของต้นฉบับ */
export const chromaOf = ({ video }: VideoEncodeSpec, v: Pick<SourceVideo, "chroma">) =>
  video.rate.mode === "lossless" || !video.chroma ? v.chroma : video.chroma;

export type Layout = {
  /** ภาพเต็มของต้นฉบับ */
  full: Size & { sar: number };
  /** ส่วนที่เหลือหลังตัดขอบ */
  cut: Box;
  /** ส่วนที่เอาหลังหมุน เมื่อตัดให้ได้สัดส่วน */
  view: Box;
  /** ตัดให้ได้สัดส่วนแล้วเลือกส่วนที่เก็บได้ตามแนวไหน x ซ้ายขวา y บนล่าง */
  along: "x" | "y";
  /** ที่วางภาพในผืนใหม่ เมื่อเติมขอบให้ได้สัดส่วน */
  inner: Size | null;
  /** ขนาดก่อนเติมขอบเอง */
  size: Size;
  pad: Edges;
  /** sar ไม่เป็น 1 คือยังไม่ย่อขยาย จุดภาพจึงไม่เป็นจัตุรัสแบบเดิม */
  out: Size & { sar: number };
};

/** chroma คือสีของไฟล์ใหม่ สีครึ่งความละเอียดใช้ด้านเป็นเลขคี่ไม่ได้ */
export function layoutOf(p: PictureSpec, v: Shape, chroma: string, crop: Edges | null = null): Layout {
  const { enlarge, rotate, aspectX, pad } = filtersOf(p),
    { top, bottom, left, right } = crop ?? NO_EDGES,
    full = frameOf(v),
    cut = { x: left, y: top, w: full.w - left - right, h: full.h - top - bottom },
    side = rotate % 180 === 90,
    w = side ? cut.h : cut.w,
    h = side ? cut.w : cut.h,
    sar = side ? 1 / full.sar : full.sar,
    // ขนาดที่เห็นบนจอ
    sw = w * sar,
    r = ratio(p.aspect);
  const limit = (natural: number) => (!p.short ? natural : enlarge ? p.short : Math.min(p.short, natural));
  const done = (size: Size, view: Box = { x: 0, y: 0, w, h }, inner: Size | null = null, square = true): Layout => ({
    full,
    cut,
    view,
    along: view.h < h - 1 ? "y" : "x",
    inner,
    size,
    pad,
    out: { w: size.w + pad.left + pad.right, h: size.h + pad.top + pad.bottom, sar: square ? 1 : sar },
  });

  if (r && (p.aspectFit === "pad" || p.aspectFit === "blur")) {
    const natural = r < sw / h ? withShort(r, sw * (r < 1 ? 1 : 1 / r)) : withShort(r, h * (r < 1 ? r : 1)),
      size = withShort(r, limit(Math.min(natural.w, natural.h))),
      zoom = Math.min(size.w / sw, size.h / h);
    return done(size, undefined, { w: Math.min(size.w, even(sw * zoom)), h: Math.min(size.h, even(h * zoom)) });
  }
  if (r) {
    const cw = Math.min(w, (h * r) / sar),
      ch = Math.min(h, (w * sar) / r),
      kept = { w: evenDown(cw), h: evenDown(ch) },
      natural = Math.min(cw * sar, ch),
      short = limit(natural),
      square = Math.abs(sar - 1) < 1e-6;
    /** กลางภาพ ffmpeg หาเอง ที่อื่น Rust ปัดเป็นเลขคู่ */
    const from = (free: number) => (aspectX === 0.5 ? free / 2 : Math.min(Math.round((free * aspectX) / 2) * 2, free));
    return done(square && short === natural ? kept : withShort(r, short), {
      ...kept,
      x: from(Math.max(0, w - kept.w)),
      y: from(Math.max(0, h - kept.h)),
    });
  }
  const natural = Math.min(sw, h);
  if (p.short && (enlarge ? p.short !== natural : p.short < natural)) return done(withShort(sw / h, p.short));
  const halved = chroma === "420" || chroma === "422";
  return done(halved ? { w: evenDown(w), h: evenDown(h) } : { w, h }, undefined, null, false);
}
export function outSize(p: PictureSpec, v: Shape, chroma: string, crop: Edges | null = null): Size {
  const { w, h } = layoutOf(p, v, chroma, crop).out;
  return { w, h };
}

/** เหตุสั้น ๆ ที่ขนาดไม่เท่าต้นฉบับ หรือไม่เท่าที่ตั้งไว้ · ว่างคือไม่มีอะไรต้องบอก */
export function sizeWhy(p: PictureSpec, v: Shape, chroma: string, crop: Edges | null = null): string {
  const { cut, size, out } = layoutOf(p, v, chroma, crop),
    { rotate } = filtersOf(p),
    got = Math.min(size.w, size.h),
    had = Math.min(cut.w, cut.h),
    small = p.short > got;
  const why: (string | false | 0 | null)[] = [crop && "ตัดขอบ", rotate && `หมุน ${rotate}°`];
  if (ratio(p.aspect)) {
    const how = p.aspectFit === "pad" ? "เติมขอบ" : p.aspectFit === "blur" ? "เติมขอบเบลอ" : "ตัดภาพ";
    why.push(`${how}ให้เป็น ${p.aspect}`, small && `ไม่ขยายภาพให้ถึง ${p.short}`);
  } else if (small) why.push(`ต้นฉบับเล็กกว่า ${p.short} จึงไม่ขยายภาพ`);
  else if (p.short && got < had) why.push(`ย่อด้านสั้นเหลือ ${p.short}`);
  else if (p.short && got > had) why.push(`ขยายด้านสั้นเป็น ${p.short}`);
  if (out.w !== size.w || out.h !== size.h) why.push("เติมขอบ");
  const said = why.filter((x) => !!x);
  return said.length > 1 ? `${said.slice(0, -1).join(" ")} และ${said.at(-1)}` : said.join("");
}
