/* วางภาพก่อนกับหลังลงช่องภาพให้จุดเดียวกันของฉากอยู่ตรงกัน (BUGS ข้อ 1074) · ฟังก์ชันล้วน
   หน่วยของ Place คือจุดภาพของต้นฉบับที่ยืดตามอัตราส่วนจุดภาพแล้ว ภาพ DVD จึงได้สัดส่วนที่เห็นจริง */
import type { Edges } from "../../../lib/api";
import type { Box, Layout, Size } from "../../../lib/encode/picture";
import type { SplitZoom } from "../../../components/compare/useSplitView";

export type Place = {
  /** ทั้งบริเวณที่ต้องเห็นในช่อง */
  world: Box;
  before: Box;
  after: Box;
  /** same จุดเดียวกันอยู่ตรงกัน ลากเส้นแบ่งเทียบได้ · apart หมุนหรือกลับด้านแล้ว วางกลางทั้งคู่ · inset ภาพเล็กในช่องตอนลากขอบ */
  how: "same" | "apart" | "inset";
};

const union = (a: Box, b: Box): Box => {
  const x = Math.min(a.x, b.x),
    y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
};
const within = (a: Box, b: Box) =>
  a.x >= b.x - 1 && a.y >= b.y - 1 && a.x + a.w <= b.x + b.w + 1 && a.y + a.h <= b.y + b.h + 1;
/** ใหญ่สุดในกล่องโดยไม่เสียสัดส่วน อยู่กลางกล่อง */
function contain(s: Size, box: Box): Box {
  const k = Math.min(box.w / s.w, box.h / s.h),
    w = s.w * k,
    h = s.h * k;
  return { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h };
}

/** turned คือหมุนหรือกลับด้านในโปรแกรม · cropping คือหมวดตัดขอบ ต้องเห็นภาพต้นฉบับเต็มไว้ลากเส้น */
export function placeOf(l: Layout, turned: boolean, cropping: boolean): Place {
  const { full, cut, view, inner, size, pad, out } = l,
    { sar } = full,
    before = { x: 0, y: 0, w: full.w * sar, h: full.h };
  if (!turned) {
    // ส่วนของต้นฉบับที่ไปอยู่ในภาพหลัง กับที่ที่มันอยู่ในภาพหลัง
    const from = inner ? cut : { ...view, x: cut.x + view.x, y: cut.y + view.y },
      to = inner ?? size,
      kx = from.w / to.w,
      ky = from.h / to.h,
      after = {
        x: (from.x - ((size.w - to.w) / 2 + pad.left) * kx) * sar,
        y: from.y - ((size.h - to.h) / 2 + pad.top) * ky,
        w: out.w * kx * sar,
        h: out.h * ky,
      };
    if (!cropping || within(after, before))
      return { world: cropping ? before : union(before, after), before, after, how: "same" };
  }
  const shown = { w: out.w * out.sar, h: out.h };
  if (!cropping) return { world: before, before, after: contain(shown, before), how: "apart" };
  // กลางค่อนขวา ไม่บังขอบทั้งสี่ด้านที่กำลังลาก
  const room = { x: before.w * 0.56, y: before.h * 0.3, w: before.w * 0.34, h: before.h * 0.4 };
  return { world: before, before, after: contain(shown, room), how: "inset" };
}

/** ระยะรอบภาพในช่อง เส้นขอบที่ชิดขอบภาพยังจับได้ */
const RIM = 12;
export type Screen = { scale: number; of: (b: Box) => Box };
/** จากหน่วยของ Place เป็นจุดของจอในช่อง · ซูมยึดกลางช่องแบบเดียวกับ ImageCompare */
export function screenOf(world: Box, room: Size, zoom: SplitZoom): Screen {
  const fit = Math.max(0.01, Math.min((room.w - RIM * 2) / world.w, (room.h - RIM * 2) / world.h)),
    scale = fit * zoom.k,
    left = room.w / 2 + zoom.x - (world.x + world.w / 2) * scale,
    top = room.h / 2 + zoom.y - (world.y + world.h / 2) * scale;
  return { scale, of: (b) => ({ x: left + b.x * scale, y: top + b.y * scale, w: b.w * scale, h: b.h * scale }) };
}

/** ส่วนที่เหลือหลังตัด ในหน่วยของ Place */
export const cropBox = (crop: Edges, full: Layout["full"]): Box => ({
  x: crop.left * full.sar,
  y: crop.top,
  w: (full.w - crop.left - crop.right) * full.sar,
  h: full.h - crop.top - crop.bottom,
});
