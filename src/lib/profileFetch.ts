/* ขั้นตอนดึงประวัติหนึ่งคนจาก minnano-av ใช้ร่วมกันทั้งดึงรวม (JavProfileBulk.tsx) และปุ่มดึงของคนเดียว (JavActressProfile.tsx)
   แก้ที่นี่ที่เดียว สองทางได้เหมือนกัน (BUGS ข้อ 584.210 พี่กัน "ก็ทำให้มันเหมือนกันสิวะ" · ข้อ 584.210.2 ดึงคนเดียวไม่เปิดหน้าต่างรวม)
   เปิดหน้าในหน้าต่างเว็บ รอโหลด เส้นสแกนบนหน้าเว็บ อ่าน · ผลค้นหามีคนตรงคนเดียวพาไปหน้านั้นแล้วอ่านอีกรอบ · ส่งสถานะให้แถวสแกนในแถบบน */
import { emit } from "@tauri-apps/api/event";
import { tidyProfile } from "./actressProfileFmt";
import { browserApi, javApi } from "./api";
import type { ProfileStep } from "./api/jav";
import { shortVowelForms } from "./webReading";
import { EV_BULK_SCAN, type BulkScan } from "./profileReview";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** ส่งสถานะแถวสแกนไปแถบบนของหน้าต่างเว็บ · null คือจบ */
export const sendScan = (s: BulkScan) => {
  void emit(EV_BULK_SCAN, s).catch(() => {});
};

/** ดึงประวัติหนึ่งคน · want คือคำค้น (ชื่อญี่ปุ่นก่อน) name คือชื่อที่แสดง at คือลำดับในชุด · ติดด่านโยนข้อผิดพลาด
 *  old คือชื่อเก่าของคนนี้ ค้นต่อเฉพาะตอนชื่อหลักไม่เจอ (BUGS ข้อ 985.1 พี่กัน "ชื่อในวงเล็บก็ยังสามารถเอามาค้นได้นะ") */
export async function readProfile(
  want: string,
  name: string,
  at: { i: number; n: number },
  scan: (s: BulkScan) => void = sendScan,
  url?: string,
  old: string[] = [],
): Promise<ProfileStep> {
  const s = await readOnce(want, name, at, scan, url);
  if (s.kind !== "none" || url) return s;
  // ค้นด้วยชื่อโรมันแล้วไม่เจอ ลองแบบเสียงสั้น Itou Miyuu เป็น Ito Miyu (BUGS ข้อ 916)
  for (const w of [...shortVowelForms(want), ...old]) {
    const x = await readOnce(w, name, at, scan);
    if (x.kind !== "none") return x;
  }
  return s;
}

async function readOnce(
  want: string,
  name: string,
  at: { i: number; n: number },
  scan: (s: BulkScan) => void = sendScan,
  url?: string,
): Promise<ProfileStep> {
  scan({ name, ...at, step: "open" });
  await javApi.webOpen("minnano", want, "");
  // ผู้ใช้เลือกคนเองจากหลายคน ไปหน้าของคนนั้นเลย ไม่อ่านหน้าผลค้นหา (BUGS ข้อ 911.1)
  if (url) await browserApi.go(url);
  await sleep(4500);
  scan({ name, ...at, step: "read" });
  // เส้นสแกนวิ่งบนหน้าเว็บก่อนอ่าน ใช้เวลารอเดิม (ข้อ 584.205 พี่กัน "เรานึกว่ามันจะแสกนที่เพจ")
  const fx = async () => {
    await javApi.webScanFx(true, `กำลังอ่านประวัติ ${name}`).catch(() => {});
    await sleep(1500);
  };
  try {
    await fx();
    let s = await javApi.actressProfileStep(want);
    if (s.kind === "hop") {
      await sleep(3500);
      await fx();
      s = await javApi.actressProfileStep(want);
    }
    return s.profile ? { ...s, profile: tidyProfile(s.profile) } : s;
  } finally {
    await javApi.webScanFx(false).catch(() => {});
  }
}
