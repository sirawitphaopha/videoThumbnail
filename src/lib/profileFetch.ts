/* ขั้นตอนดึงประวัติหนึ่งคนจาก minnano-av ใช้ร่วมกันทั้งดึงรวม (JavProfileBulk.tsx) และปุ่มดึงของคนเดียว (JavActressProfile.tsx)
   แก้ที่นี่ที่เดียว สองทางได้เหมือนกัน (BUGS ข้อ 584.210 พี่กัน "ก็ทำให้มันเหมือนกันสิวะ" · ข้อ 584.210.2 ดึงคนเดียวไม่เปิดหน้าต่างรวม)
   เปิดหน้าในหน้าต่างเว็บ รอโหลด เส้นสแกนบนหน้าเว็บ อ่าน · ผลค้นหามีคนตรงคนเดียวพาไปหน้านั้นแล้วอ่านอีกรอบ · ส่งสถานะให้แถวสแกนในแถบบน */
import { emit } from "@tauri-apps/api/event";
import { javApi } from "./api";
import type { ProfileStep } from "./api/jav";
import { EV_BULK_SCAN, type BulkScan } from "./profileReview";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** ส่งสถานะแถวสแกนไปแถบบนของหน้าต่างเว็บ · null คือจบ */
export const sendScan = (s: BulkScan) => { void emit(EV_BULK_SCAN, s).catch(() => {}); };

/** ดึงประวัติหนึ่งคน · want คือคำค้น (ชื่อญี่ปุ่นก่อน) name คือชื่อที่แสดง at คือลำดับในชุด · ติดด่านโยนข้อผิดพลาด */
export async function readProfile(want: string, name: string, at: { i: number; n: number }, scan: (s: BulkScan) => void = sendScan): Promise<ProfileStep> {
  scan({ name, ...at, step: "open" });
  await javApi.webOpen("minnano", want, "");
  await sleep(4500);
  scan({ name, ...at, step: "read" });
  // เส้นสแกนวิ่งบนหน้าเว็บก่อนอ่าน ใช้เวลารอเดิม (ข้อ 584.205 พี่กัน "เรานึกว่ามันจะแสกนที่เพจ")
  const fx = async () => { await javApi.webScanFx(true, `กำลังอ่านประวัติ ${name}`).catch(() => {}); await sleep(1500); };
  try {
    await fx();
    let s = await javApi.actressProfileStep(want);
    if (s.kind === "hop") { await sleep(3500); await fx(); s = await javApi.actressProfileStep(want); }
    return s;
  } finally {
    await javApi.webScanFx(false).catch(() => {});
  }
}
