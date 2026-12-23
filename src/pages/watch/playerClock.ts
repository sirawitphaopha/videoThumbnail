/* เวลาที่ตัวเล่นตอบกลับมา กับการสั่งเลื่อนเวลา (BUGS ข้อ 1126)
   หน้าจอถามเวลาทุก 80 มิลลิวินาที คำตอบที่ถามไว้ก่อนสั่งเลื่อนเป็นเวลาเดิม เอามาใช้แล้วหัวอ่านเด้งกลับไปแวบหนึ่ง
   และกดเริ่มฉากหรือจบฉากในจังหวะนั้นได้เฟรมเดิม · ระหว่างเลื่อนใช้เวลาที่สั่งไป รอตัวเล่นไปถึงก่อนค่อยเชื่อคำตอบ */
import { vidApi } from "../../lib/api";
import { firstMs, getWatch, setWatch } from "../../lib/watchJob";

/** ตัวเล่นรับคำสั่งแล้ว ยังตอบเวลาเดิมได้อีกไม่เกินเท่านี้ */
const SETTLE_MS = 40;
/** สั่งเลื่อนครั้งที่เท่าไหร่ กับเวลาที่เริ่มเชื่อคำตอบได้ */
let turn = 0,
  free = 0;

export async function seekPlayer(t: number, exact: boolean) {
  const my = ++turn;
  free = Infinity;
  try {
    await vidApi.watchSeek(t, exact);
  } catch {
    // ตัวเล่นปิดไปแล้ว เปิดใหม่ใช้เวลาที่จำไว้
  } finally {
    if (my === turn) free = performance.now() + SETTLE_MS;
  }
}

/** ถามตัวเล่นว่าถึงไหน หยุดอยู่ไหม ตกไปกี่เฟรม แล้วลงในสถานะ · same บอกว่ายังเป็นเรื่องที่ถามอยู่ */
export async function readClock(same: () => boolean) {
  const my = turn,
    early = performance.now() < free,
    s = await vidApi.mpvState();
  if (!same()) return;
  const was = getWatch(),
    playing = !s.paused && !s.eof,
    drop = s.drop ?? 0,
    sure = s.t !== null && !early && !s.seeking && my === turn,
    posMs = sure ? Math.max(0, firstMs(was.table, s.t ?? 0)) : was.posMs;
  if (posMs !== was.posMs || playing !== was.playing || drop !== was.drop) setWatch({ posMs, playing, drop });
}
