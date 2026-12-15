/* เรียงชื่อนักแสดงนามสกุลก่อนตามที่ minnano-av ยืนยัน (BUGS ข้อ 584.189 พี่กัน "ไม่ใช่ชื่ออื่นสิ มันชื่อเดียวกันนน ก็ระบบชื่อเราคือ ได้ชื่อแบบไหนมา มันต้องประบเป้นนามสกุลขึ้นห่อนนั้")
   ชื่อสลับลำดับคือชื่อเดียวกัน ไม่ใส่ตารางชื่ออื่น · ฝั่ง Rust จดตารางลำดับแล้วแก้ชื่อทุกเรื่อง (names_order.rs) ดึงเรื่องใหม่ก็เรียงตามตาราง
   ประวัติ รูป รูปที่เลือกใช้ คนที่ชอบ ที่เก็บตามชื่อเดิม ย้ายไปชื่อที่เรียงแล้ว */
import { javApi } from "./api";
import { mainPatch } from "./actressMain";
import { reloadJavMeta } from "./javMeta";
import type { Settings } from "./api/types";

export type PhotoFav = { photos: Record<string, string>; favs: string[] };

/** เรียงชื่อหนึ่งคน คืนรูปที่เลือกใช้กับคนที่ชอบชุดใหม่ ไม่บันทึกค่าตั้งเอง ผู้เรียกสะสมทีละคนแล้วบันทึกครั้งเดียว
 *  เดิมบันทึกเองทุกคน ทุกคนคำนวณจากค่าตั้งชุดเดิม คนหลังทับผลของคนก่อน (แคลร์ตรวจโค้ดตัวเองเจอ BUGS ข้อ 584.212) */
export async function fixOrderStep(old: string, roman: string, kanji: string, cur: PhotoFav): Promise<{ films: number } & PhotoFav> {
  const films = await javApi.actressSetOrder(roman, kanji);
  if (!old.trim() || old.trim() === roman.trim()) return { films, ...cur };
  const moved = await javApi.actressSetMain(old, roman);
  // ใช้ตัวย้ายของชื่อหลักเฉพาะรูปกับคนที่ชอบ ไม่แตะตารางชื่ออื่น
  const p = mainPatch({ photos: cur.photos, favs: cur.favs }, old, roman, [], moved);
  return { films, photos: p.javActressPhotos, favs: p.javFavActresses };
}

/** เรียงชื่อคนเดียวแล้วบันทึกค่าตั้งเลย (หน้าต่างตรวจทีละคน) */
export async function fixOrder(old: string, roman: string, kanji: string, settings: Settings | null, update: (p: Partial<Settings>) => Promise<boolean>): Promise<number> {
  const r = await fixOrderStep(old, roman, kanji, { photos: settings?.javActressPhotos ?? {}, favs: settings?.javFavActresses ?? [] });
  // ค่าตั้งยังโหลดไม่เสร็จ ไม่เขียนรูปกับคนที่ชอบเป็นค่าว่างทับของเดิม (Gemini รอบสอง BUGS ข้อ 584.239)
  if (settings) await update({ javActressPhotos: r.photos, javFavActresses: r.favs });
  if (r.films) await reloadJavMeta();
  return r.films;
}
