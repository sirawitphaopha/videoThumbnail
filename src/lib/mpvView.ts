/* ของที่ตัวเล่น mpv ใช้ร่วมกันระหว่างหน้าแก้ซับกับหน้าดูหนัง (BUGS ข้อ 170 ขั้น 2)
   ① ตำแหน่งหน้าต่างภาพของ mpv จากกล่องบนหน้าจอ (ยกจาก vidPlay.ts mpvGeom ทั้งก้อน)
   ② เจ้าของ mpv · โปรแกรมมี mpv ตัวเดียว (mpvplay.rs) หน้าที่สั่งเล่นล่าสุดเป็นเจ้าของ หน้าเดิมได้สัญญาณให้หยุดและซ่อนภาพของตัวเอง
   ③ ภาพนิ่งตอนมีของทับกรอบ · mpv วาดในหน้าต่างลูกที่อยู่เหนือหน้าจอ เมนูหรือหน้าต่างซ้อนที่ทับกรอบจึงโดนบัง
      โปรแกรมซ่อนภาพของ mpv แล้วขึ้นภาพนิ่งที่ mpv ถ่ายไว้แทน (BUGS ข้อ 134 ข้อ ②) ปิดเมนูแล้ว mpv กลับมาแสดงต่อ */
import { vidApi, type MpvRect } from "./api";

/** ตำแหน่งหน้าต่างภาพของ mpv · ส่วนของภาพที่อยู่ในกรอบวิดีโอ (จุดจริงของจอ) กับค่าซูมและเลื่อนภาพให้ภาพที่ซูมเกินกรอบตรงกับภาพนิ่ง
    กล่องไม่แสดงอยู่ (ออกจากหน้า) = null · มีของอื่นเปิดทับกรอบ = show เป็นเท็จ · กรอบคือบรรพบุรุษที่มี data-vframe */
/** ของลอยที่เจาะช่องในภาพของ mpv ได้ หนังเล่นต่อรอบ ๆ ไม่ต้องขึ้นภาพนิ่ง (BUGS ข้อ 175.67) · หน้าต่างซ้อนแบบเต็มยังขึ้นภาพนิ่ง */
export const HOLE_SEL = ".mm, .menu, .infotip, [data-overmpv], [role=listbox], [role=menu], [role=tooltip]";

/** holes ส่งอาร์เรย์มาแล้ว ของลอยตาม HOLE_SEL ไม่นับว่าทับ แต่ใส่ตำแหน่งช่อง [x, y, กว้าง, สูง] จุดจริงของจอ เทียบมุมซ้ายบนของภาพ */
export function mpvGeomOf(box: HTMLElement | null, holes?: [number, number, number, number, number][]): MpvRect | null {
  if (!box || !box.isConnected) return null;
  const frame = (box.closest("[data-vframe]") as HTMLElement | null) ?? box;
  const r = box.getBoundingClientRect(),
    c = frame.getBoundingClientRect();
  if (r.width < 2 || r.height < 2 || c.width < 2 || c.height < 2) return null;
  const x0 = Math.max(r.left, c.left, 0),
    y0 = Math.max(r.top, c.top, 0);
  const x1 = Math.min(r.right, c.right, innerWidth),
    y1 = Math.min(r.bottom, c.bottom, innerHeight);
  const vw = x1 - x0,
    vh = y1 - y0;
  if (vw < 2 || vh < 2) return { x: 0, y: 0, w: 1, h: 1, show: false, zoom: 0, panX: 0, panY: 0 };
  // mpv วางภาพพอดีกรอบตามอัตราส่วน (keepaspect) แล้วขยายด้วย video-zoom (log2) เลื่อนด้วย video-pan (สัดส่วนของขนาดภาพที่ขยายแล้ว)
  const fitW = Math.min(vw, (vh * r.width) / r.height);
  const zoom = Math.log2(r.width / fitW);
  const panX = (r.left + r.width / 2 - (x0 + vw / 2)) / r.width;
  const panY = (r.top + r.height / 2 - (y0 + vh / 2)) / r.height;
  // มีของอื่นทับกรอบไหม · ดู 9 จุดในกรอบ ของบนสุดต้องอยู่ในกรอบวิดีโอ (ภาพนิ่งที่ขึ้นแทนตอนโดนทับมี data-mpvstill นับเป็นของในกรอบ)
  // จุดที่ดูห่างกันไม่เกินราว 110 กับ 70 จุด เดิมดูแค่ 9 จุด เมนูคลิกขวาที่ไม่ทับ 9 จุดนั้นไปขึ้นใต้ภาพหนัง (BUGS ข้อ 175.34)
  const nx = Math.max(3, Math.ceil(vw / 110) + 1),
    ny = Math.max(3, Math.ceil(vh / 70) + 1);
  let covered = false;
  for (let i = 0; i < nx && !covered; i++)
    for (let j = 0; j < ny && !covered; j++) {
      const top = document.elementFromPoint(x0 + 2 + ((vw - 4) * i) / (nx - 1), y0 + 2 + ((vh - 4) * j) / (ny - 1));
      if (!top || (!frame.contains(top) && !(holes && top.closest(HOLE_SEL)))) covered = true;
    }
  const d0 = devicePixelRatio || 1;
  if (holes && !covered)
    for (const el of document.querySelectorAll(HOLE_SEL)) {
      // ของลอยที่ซ้อนในของลอยอีกชั้น ช่องของชั้นนอกคลุมแล้วข้าม · ยื่นออกนอกชั้นนอก เช่น ภาพตอนชี้เหนือแถบล่างตอนเต็มจอ เจาะเพิ่ม (BUGS ข้อ 701)
      const up = el.parentElement?.closest(HOLE_SEL)?.getBoundingClientRect(),
        e0 = el.getBoundingClientRect();
      if (
        frame.contains(el) ||
        (up && e0.left >= up.left - 1 && e0.right <= up.right + 1 && e0.top >= up.top - 1 && e0.bottom <= up.bottom + 1)
      )
        continue;
      // ช่องพอดีกรอบของของลอย ไม่เผื่อขอบเงา เผื่อแล้วเห็นสี่เหลี่ยมดำรอบมุมมนของเมนูและรอบภาพตอนชี้
      const b = el.getBoundingClientRect(),
        m = 0;
      // ใช้กรอบเต็มของของลอย ไม่ตัดตรงขอบภาพหนัง มุมมนจึงอยู่ที่มุมจริงของเมนู ส่วนที่เกินขอบอยู่นอกหน้าต่างของ mpv ไม่มีผล
      // (BUGS ข้อ 175.76 "พังหมดละ" เดิมตัดตรงขอบแล้วทำมุมมนให้ส่วนที่ตัด เมนูที่ยื่นเลยขอบภาพหนังมีรอยหยักตรงขอบ)
      const l = b.left - m,
        t = b.top - m,
        rr = b.right + m,
        bb = b.bottom + m;
      if (rr <= x0 || l >= x1 || bb <= y0 || t >= y1) continue;
      const rad = Math.round((parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0) * d0);
      if (b.width > 0 && b.height > 0)
        holes.push([
          Math.floor((l - x0) * d0),
          Math.floor((t - y0) * d0),
          Math.ceil((rr - l) * d0),
          Math.ceil((bb - t) * d0),
          rad,
        ]);
    }
  // ของลอยที่ไม่รับเมาส์ (ภาพตอนชี้เส้นเวลา กล่องคำอธิบาย) ตัวหาจุดมองไม่เห็น ดูจากกรอบของมันแทน · ของลอยใหม่ใส่ data-overmpv (BUGS ข้อ 175.35)
  if (!covered && !holes)
    for (const el of document.querySelectorAll("[data-overmpv], [role=tooltip]")) {
      if (frame.contains(el)) continue;
      const b = el.getBoundingClientRect();
      if (b.width > 0 && b.height > 0 && b.left < x1 && b.right > x0 && b.top < y1 && b.bottom > y0) {
        covered = true;
        break;
      }
    }
  const d = devicePixelRatio || 1;
  return {
    x: Math.round(x0 * d),
    y: Math.round(y0 * d),
    w: Math.round(vw * d),
    h: Math.round(vh * d),
    show: !covered,
    zoom,
    panX,
    panY,
  };
}

export const sameGeom = (a: MpvRect | null, b: MpvRect | null) =>
  !!a &&
  !!b &&
  a.x === b.x &&
  a.y === b.y &&
  a.w === b.w &&
  a.h === b.h &&
  a.show === b.show &&
  Math.abs(a.zoom - b.zoom) < 1e-4 &&
  Math.abs(a.panX - b.panX) < 1e-4 &&
  Math.abs(a.panY - b.panY) < 1e-4;

/** หน้าดูหนังวางกรอบกับช่องเจาะใหม่ทันที ไม่รอรอบ 80 ms (useMpvFollow.ts ลงทะเบียน) */
let nudge: (() => void) | null = null;
export const onNudgeMpv = (f: (() => void) | null) => {
  nudge = f;
};
export const nudgeMpv = () => nudge?.();

/* ---------------------------------------------------------------- ② เจ้าของ mpv */

export type MpvOwner = "subedit" | "watch";
let owner: { who: MpvOwner; lose: () => void } | null = null;
/** หน้าที่จะสั่ง mpv เล่น เรียกก่อนทุกครั้ง · เจ้าของเดิมที่เป็นหน้าอื่นได้สัญญาณ lose ให้หยุดและซ่อนภาพของตัวเอง */
export function claimMpv(who: MpvOwner, lose: () => void) {
  const prev = owner;
  owner = { who, lose };
  if (prev && prev.who !== who) prev.lose();
}
/** เลิกเป็นเจ้าของ (หยุดเล่นแล้ว) */
export function releaseMpv(who: MpvOwner) {
  if (owner?.who === who) owner = null;
}

/* ---------------------------------------------------------------- ③ ภาพนิ่งตอนมีของทับกรอบ */

/** ขอภาพนิ่งของเฟรมที่ mpv แสดงอยู่ · ได้ที่อยู่ไฟล์ (เปิดด้วย thumbUrl) หรือ null ถ้าถ่ายไม่ได้ */
export async function mpvStill(): Promise<string | null> {
  try {
    return await vidApi.mpvStill();
  } catch {
    return null;
  }
}
