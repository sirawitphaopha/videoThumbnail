/* ของที่ตัวเล่น mpv ใช้ร่วมกันระหว่างหน้าแก้ซับกับหน้าดูหนัง (BUGS ข้อ 170 ขั้น 2)
   ① ตำแหน่งหน้าต่างภาพของ mpv จากกล่องบนหน้าจอ (ยกจาก vidPlay.ts mpvGeom ทั้งก้อน)
   ② เจ้าของ mpv · โปรแกรมมี mpv ตัวเดียว (mpvplay.rs) หน้าที่สั่งเล่นล่าสุดเป็นเจ้าของ หน้าเดิมได้สัญญาณให้หยุดและซ่อนภาพของตัวเอง
   ③ ภาพนิ่งตอนมีของทับกรอบ · mpv วาดในหน้าต่างลูกที่อยู่เหนือหน้าจอ เมนูหรือหน้าต่างซ้อนที่ทับกรอบจึงโดนบัง
      โปรแกรมซ่อนภาพของ mpv แล้วขึ้นภาพนิ่งที่ mpv ถ่ายไว้แทน (BUGS ข้อ 134 ข้อ ②) ปิดเมนูแล้ว mpv กลับมาแสดงต่อ */
import { vidApi, type MpvRect } from "./api";

/** ตำแหน่งหน้าต่างภาพของ mpv · ส่วนของภาพที่อยู่ในกรอบวิดีโอ (จุดจริงของจอ) กับค่าซูมและเลื่อนภาพให้ภาพที่ซูมเกินกรอบตรงกับภาพนิ่ง
    กล่องไม่แสดงอยู่ (ออกจากหน้า) = null · มีของอื่นเปิดทับกรอบ = show เป็นเท็จ · กรอบคือบรรพบุรุษที่มี data-vframe */
export function mpvGeomOf(box: HTMLElement | null): MpvRect | null {
  if (!box || !box.isConnected) return null;
  const frame = (box.closest("[data-vframe]") as HTMLElement | null) ?? box;
  const r = box.getBoundingClientRect(), c = frame.getBoundingClientRect();
  if (r.width < 2 || r.height < 2 || c.width < 2 || c.height < 2) return null;
  const x0 = Math.max(r.left, c.left, 0), y0 = Math.max(r.top, c.top, 0);
  const x1 = Math.min(r.right, c.right, innerWidth), y1 = Math.min(r.bottom, c.bottom, innerHeight);
  const vw = x1 - x0, vh = y1 - y0;
  if (vw < 2 || vh < 2) return { x: 0, y: 0, w: 1, h: 1, show: false, zoom: 0, panX: 0, panY: 0 };
  // mpv วางภาพพอดีกรอบตามอัตราส่วน (keepaspect) แล้วขยายด้วย video-zoom (log2) เลื่อนด้วย video-pan (สัดส่วนของขนาดภาพที่ขยายแล้ว)
  const fitW = Math.min(vw, (vh * r.width) / r.height);
  const zoom = Math.log2(r.width / fitW);
  const panX = (r.left + r.width / 2 - (x0 + vw / 2)) / r.width;
  const panY = (r.top + r.height / 2 - (y0 + vh / 2)) / r.height;
  // มีของอื่นทับกรอบไหม · ดู 9 จุดในกรอบ ของบนสุดต้องอยู่ในกรอบวิดีโอ (ภาพนิ่งที่ขึ้นแทนตอนโดนทับมี data-mpvstill นับเป็นของในกรอบ)
  let covered = false;
  for (const fx of [0.08, 0.5, 0.92]) for (const fy of [0.08, 0.5, 0.92]) {
    const top = document.elementFromPoint(x0 + vw * fx, y0 + vh * fy);
    if (!top || !frame.contains(top)) covered = true;
  }
  const d = devicePixelRatio || 1;
  return { x: Math.round(x0 * d), y: Math.round(y0 * d), w: Math.round(vw * d), h: Math.round(vh * d), show: !covered, zoom, panX, panY };
}

export const sameGeom = (a: MpvRect | null, b: MpvRect | null) => !!a && !!b && a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h && a.show === b.show
  && Math.abs(a.zoom - b.zoom) < 1e-4 && Math.abs(a.panX - b.panX) < 1e-4 && Math.abs(a.panY - b.panY) < 1e-4;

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
export function releaseMpv(who: MpvOwner) { if (owner?.who === who) owner = null; }
export const mpvOwner = () => owner?.who ?? null;

/* ---------------------------------------------------------------- ③ ภาพนิ่งตอนมีของทับกรอบ */

/** ขอภาพนิ่งของเฟรมที่ mpv แสดงอยู่ · ได้ที่อยู่ไฟล์ (เปิดด้วย thumbUrl) หรือ null ถ้าถ่ายไม่ได้ */
export async function mpvStill(): Promise<string | null> {
  try { return await vidApi.mpvStill(); } catch { return null; }
}
