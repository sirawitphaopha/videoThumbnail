/* ตัวคิดของหน้าดูหนังกับหน้าเฟรม ฟังก์ชันล้วน ไม่เกี่ยวหน้าจอ (BUGS ข้อ 170 · ROADMAP ข้อ 28)
   ช่วงเวลา ① ตั้งต้น 5 วินาที ยาวสุด 10 วินาที (28.11) ② กดเส้นเวลาแล้วย้อน 1 วินาที ไปข้างหน้า 4 วินาที ตัดที่ขอบไฟล์ (28.24.3)
   ตาราง ③ แสดงทุกเฟรมหรือหาร 2 4 8 (28.12) · แคช ④ ภาพเต็ม ±1 วินาทีรอบเฟรมที่ดู โหลดเพิ่มทีละครึ่งวินาที ลบที่หลุดช่วง (28.21 28.22.4 28.24.5)
   ชื่อไฟล์ ⑤ เวลาเติมศูนย์ครบทุกช่องแบบ grab/calc.rs (28.24.2) · ช่วงเวลาเป็นเลขเฟรม a ถึง b รวมสองปลาย เวลาเป็นมิลลิวินาทีนับจากเฟรมแรก */
import type { Framerate } from "../../lib/vidFrames";

export const MAX_SPAN_MS = 10_000;
export const DEFAULT_SPAN_MS = 5_000;
export const BEFORE_MS = 1_000;
export const AFTER_MS = 4_000;

export type Range = { a: number; b: number };
export type Div = 1 | 2 | 4 | 8;
export const DIVS: Div[] = [1, 2, 4, 8];

/** ความยาวที่ช่วงครอบ จากเวลาเริ่มของเฟรมแรกถึงเวลาเริ่มของเฟรมถัดจากเฟรมสุดท้าย */
export const spanMs = (fr: Framerate, r: Range) => fr.timeAt(r.b + 1) - fr.timeAt(r.a);
export const countOf = (r: Range) => r.b - r.a + 1;

/** ช่วงจากเวลาเริ่มถึงเวลาจบ ตัดที่ขอบไฟล์ และยาวไม่เกิน 10 วินาที (ตัดท้าย) · count จำนวนเฟรมทั้งเรื่อง */
export function rangeOf(fr: Framerate, count: number, aMs: number, bMs: number): Range {
  const last = Math.max(0, count - 1);
  if (bMs < aMs) [aMs, bMs] = [bMs, aMs];
  const a = Math.max(0, Math.min(last, fr.frameAt(Math.max(0, aMs))));
  // ความยาวนับจากเวลาเริ่มของเฟรมแรก ช่วง 5 วินาทีของหนัง 24 เฟรมจึงได้ 120 เฟรมพอดี ไม่เกินมาหนึ่งเฟรมตามจุดที่กด
  const b = Math.max(a, Math.min(last, fr.frameAt(fr.timeAt(a) + Math.max(1, bMs - Math.max(0, aMs))) - 1));
  return capRange(fr, count, { a, b });
}

/** ตัดท้ายช่วงให้ยาวไม่เกิน 10 วินาที */
export function capRange(fr: Framerate, count: number, r: Range): Range {
  const last = Math.max(0, count - 1);
  let b = Math.min(r.b, last);
  const a = Math.max(0, Math.min(r.a, b));
  while (b > a && spanMs(fr, { a, b }) > MAX_SPAN_MS) b--;
  return { a, b };
}

/** ช่วงรอบจุดที่กด ย้อน 1 วินาที ไปข้างหน้า 4 วินาที (28.24.3) */
export const rangeAround = (fr: Framerate, count: number, ms: number) =>
  rangeOf(fr, count, ms - BEFORE_MS, ms + AFTER_MS);

/** เส้นหลักของช่วง คือจุดที่กดเลือก · กดแล้วช่วงเริ่มก่อนจุดที่กด 1 วินาที เส้นหลักจึงอยู่ห่างหัวช่วง 1 วินาที ไม่เลยปลายช่วง
    ลากทั้งแถบแล้วเส้นตามไปด้วย (BUGS ข้อ 175.45 "เเล้วจะเอาเส้นหลักมาไว้ซ้ายสุดทำซากอะไร") */
export const focusOf = (fr: Framerate, r: Range) =>
  Math.min(r.b, Math.max(r.a, fr.frameAt(fr.timeAt(r.a) + BEFORE_MS)));

/** ปรับความยาวช่วงจากจุดเริ่มเดิม · ms ระหว่าง 1 ถึง 10 วินาที */
export const rangeLength = (fr: Framerate, count: number, r: Range, ms: number) =>
  rangeOf(fr, count, fr.timeAt(r.a), fr.timeAt(r.a) + Math.max(1_000, Math.min(MAX_SPAN_MS, ms)));

/** ช่วงทั้งฉาก ยาวเกิน 10 วินาทีได้ 10 วินาทีแรกของฉาก พร้อมบอกว่าโดนตัด (28.25.3) · scenes เลขเฟรมแรกของแต่ละฉาก เรียงน้อยไปมาก */
export function sceneRange(
  fr: Framerate,
  count: number,
  scenes: number[],
  n: number,
): { r: Range; full: Range; cut: boolean } {
  let s = 0,
    e = count - 1;
  for (const k of scenes) {
    if (k <= n) s = k;
    else {
      e = k - 1;
      break;
    }
  }
  const full = { a: s, b: Math.max(s, e) };
  const r = capRange(fr, count, full);
  return { r, full, cut: r.b < full.b };
}

/** เลขเฟรมที่แสดงในตาราง ตามตัวหาร */
export function shownFrames(r: Range, div: Div): number[] {
  const out: number[] = [];
  for (let n = r.a; n <= r.b; n += div) out.push(n);
  return out;
}

/** เฟรมต่อวินาทีโดยประมาณของหนัง (ปัดเป็นจำนวนเต็ม) ใช้เป็นขนาดหน้าต่างแคช ±1 วินาที */
export const perSecond = (fr: Framerate) => Math.max(1, Math.round(fr.value));

/** ช่วงที่แคชภาพเต็มต้องเก็บ ±1 วินาทีรอบเฟรมที่ดู (หนัง 60 เฟรมเป็น ±60 เฟรม) */
export const keepWindow = (cur: number, w: number, count: number): Range => ({
  a: Math.max(0, cur - w),
  b: Math.min(count - 1, cur + w),
});

/** ก้อนที่ต้องโหลดเพิ่ม ให้มีภาพเต็มครบ ±1 วินาทีรอบเฟรมที่ดูตามตัวอย่างของพี่กัน (28.21.1 เปิดเฟรม 120 ได้ 96 ถึง 144 แล้วกดเฟรม 140 โหลดเพิ่ม 145 ถึง 164)
    เดินทีละเฟรม ขาดแค่ไม่กี่เฟรมยังไม่โหลด รอให้ขาดถึงครึ่งวินาทีแล้วโหลดส่วนที่ขาดทีเดียว ffmpeg ไม่ต้องเปิดไฟล์ใหม่ทุกเฟรม (28.22.4)
    เฟรมที่ดูยังไม่มี โหลดส่วนที่ขาดทั้งหมดทันที · have เฟรมที่มีแล้วหรือกำลังโหลด · คืนช่วงต่อเนื่องที่ต้องโหลด เรียงจากใกล้เฟรมที่ดูก่อน */
export function planLoad(have: Set<number>, cur: number, w: number, count: number): Range[] {
  const win = keepWindow(cur, w, count);
  const half = Math.max(1, Math.ceil(w / 2));
  const out: Range[] = [];
  let s = -1,
    miss = 0;
  for (let n = win.a; n <= win.b + 1; n++) {
    const m = n <= win.b && !have.has(n);
    if (m) miss++;
    if (m && s < 0) s = n;
    if (!m && s >= 0) {
      out.push({ a: s, b: n - 1 });
      s = -1;
    }
  }
  if (!out.length) return [];
  // ข้างหน้าหรือข้างหลังยังเหลือเกินครึ่งวินาที และเฟรมที่ดูมีแล้ว ยังไม่ต้องโหลด
  let ahead = cur;
  while (ahead + 1 <= win.b && have.has(ahead + 1)) ahead++;
  let back = cur;
  while (back - 1 >= win.a && have.has(back - 1)) back--;
  if (have.has(cur) && miss < half && ahead - cur >= half && cur - back >= half) return [];
  const d = (x: Range) => Math.min(Math.abs(x.a - cur), Math.abs(x.b - cur));
  return out.sort((x, y) => d(x) - d(y));
}

/** วินาทีที่คาดว่าต้องรอภาพเต็มของเฟรม n จากก้อนที่เริ่มเฟรม a · ffmpeg ถอดจาก keyframe ก่อน a ไล่มาถึง n · msPer เวลาถอดต่อเฟรมที่วัดได้ */
export function etaMs(keys: number[], a: number, n: number, msPer: number) {
  let k = 0;
  for (const x of keys) {
    if (x <= a) k = x;
    else break;
  }
  return Math.max(0, (n - k + 1) * msPer);
}

/* ---------------------------------------------------------------- เวลา */

const pad = (v: number, n = 2) => String(v).padStart(n, "0");
/** เวลาในชื่อไฟล์ 01-23-10.417 (ตรงกับ grab/calc.rs time_label) */
export function timeLabel(ms: number) {
  const t = Math.max(0, Math.round(ms));
  return `${pad(Math.floor(t / 3_600_000))}-${pad(Math.floor((t % 3_600_000) / 60_000))}-${pad(Math.floor((t % 60_000) / 1000))}.${pad(t % 1000, 3)}`;
}
/** ชื่อไฟล์ภาพของเฟรม (ตรงกับ grab/calc.rs frame_name) */
export const frameName = (stem: string, ms: number, n: number, ext: string) =>
  `${stem} ${timeLabel(ms)} frame ${n}.${ext}`;

/** เวลาบนจอ 1:23:10.417 · ไม่ถึงชั่วโมง 3:10.417 */
export function clock(ms: number, frac = true) {
  const t = Math.max(0, Math.round(ms)),
    h = Math.floor(t / 3_600_000),
    m = Math.floor((t % 3_600_000) / 60_000),
    s = Math.floor((t % 60_000) / 1000);
  const tail = frac ? `.${pad(t % 1000, 3)}` : "";
  return h ? `${h}:${pad(m)}:${pad(s)}${tail}` : `${m}:${pad(s)}${tail}`;
}

/** อ่านเวลาที่พิมพ์ 1:23:10.5 หรือ 83:10 หรือ 4990.5 (วินาที) · อ่านไม่ได้ได้ null */
export function parseClock(s: string): number | null {
  const v = s.trim().replace(/,/g, ".");
  if (!v) return null;
  if (!/^\d+(:\d{1,2}){0,2}(\.\d+)?$/.test(v)) return null;
  const parts = v.split(":");
  const sec = parseFloat(parts.pop()!);
  const mins = parts.length ? parseInt(parts.pop()!, 10) : 0;
  const hrs = parts.length ? parseInt(parts.pop()!, 10) : 0;
  if (parts.length === 0 && v.includes(":") && sec >= 60) return null;
  return Math.round((hrs * 3600 + mins * 60 + sec) * 1000);
}

/** เหตุผลที่แตกเฟรมไม่ได้เพราะที่ว่างไม่พอ ประโยคสั้นบรรทัดเดียว · พอหรือยังไม่ได้เช็กได้ null (BUGS ข้อ 170.5 ③) */
export function spaceWhy(sp: { ok: boolean; need: number; free: number; drive: string } | null): string | null {
  if (!sp || sp.ok) return null;
  const gb = (b: number) => `${(b / 1024 ** 3).toFixed(1)} GB`;
  return `ไดรฟ์ ${sp.drive} เหลือ ${gb(sp.free)} แต่ต้องใช้ ${gb(sp.need)} จึงแตกเฟรมไม่ได้`;
}

// ทางลัดให้ตัวตรวจ check-framegrab ทดสอบตัวคิด เฉพาะรุ่นทดสอบ
if (import.meta.env.DEV) {
  void import("../../lib/vidFrames").then(({ Framerate }) =>
    Object.assign(window as unknown as Record<string, unknown>, {
      __grabCalc: {
        rangeOf,
        rangeAround,
        capRange,
        rangeLength,
        sceneRange,
        shownFrames,
        planLoad,
        keepWindow,
        etaMs,
        timeLabel,
        frameName,
        clock,
        parseClock,
        spanMs,
        Framerate,
      },
    }),
  );
}
