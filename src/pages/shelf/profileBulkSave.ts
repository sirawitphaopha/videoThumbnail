/* บันทึกประวัติของทุกคนที่ติ๊กในหน้าต่างดึงหลายคน คืนค่าตั้งชุดใหม่กับจำนวนที่ทำ ผู้เรียกบันทึกค่าตั้งครั้งเดียว
   แยกจาก JavProfileBulk.tsx ตอนแบ่งไฟล์ (BUGS ข้อ 841) เนื้อโค้ดเดิม */
import { fixOrderStep, type PhotoFav } from "../../lib/actressOrder";
import { javApi, type Settings } from "../../lib/api";
import { getActressPhoto, withActressPhoto } from "../../lib/javMeta";
import type { Row } from "./profileBulkRows";
import { mergePicked } from "./profileFields";

export async function saveBulk(picked: Row[], settings: Settings) {
  // ลำดับชื่อสลับ เรียงนามสกุลก่อนตามเว็บทั้งคลัง ไม่ใช่ชื่ออื่น บันทึกประวัติใต้ชื่อที่เรียงแล้ว (ข้อ 584.189)
  // ค่าตั้งรูปที่เลือกใช้กับคนที่ชอบสะสมทีละคน บันทึกครั้งเดียวตอนท้าย คนหลังไม่ทับคนก่อน (ข้อ 584.212)
  let cur: PhotoFav = { photos: settings.javActressPhotos ?? {}, favs: settings.javFavActresses ?? [] };
  let fixed = 0,
    films = 0,
    got = 0,
    setMain = 0;
  // คนที่เลือกช่องในหน้าต่างดูทั้งหมด บันทึกเฉพาะช่องที่ติ๊ก ช่องที่ไม่ติ๊กคงค่าเดิม (ข้อ 584.234.2)
  const saved = picked.some((r) => r.keys) ? await javApi.actressProfiles() : {};
  for (const r of picked) {
    if (!r.profile) continue;
    const key = r.order?.trim() || r.name;
    if (key !== r.name) {
      const x = await fixOrderStep(r.name, key, r.profile.kanji, cur);
      films += x.films;
      cur = { photos: x.photos, favs: x.favs };
      fixed++;
    }
    if (!r.keys || r.keys.length)
      await javApi.actressProfileSave(key, r.keys ? mergePicked(saved[key], r.profile, new Set(r.keys)) : r.profile);
    // รูปโปรไฟล์จาก minnano-av เก็บเป็นรูปหนึ่งของคนนี้ ยังไม่มีรูปหลักตั้งให้ใช้เลย มีแล้วไม่เปลี่ยน (ข้อ 584.212 พี่กัน "แบบรวม ให้ดึงรูปมาด้วยสิ")
    if (r.profile.photo && r.photo !== false) {
      try {
        const all = (await javApi.actressPhotoFetch(key, [r.profile.photo])).all;
        got++;
        const newest = all[all.length - 1];
        if (newest && !getActressPhoto(cur.photos, key)) {
          cur = { ...cur, photos: withActressPhoto(cur.photos, key, newest) };
          setMain++;
        }
      } catch {
        /* รูปดึงไม่ได้ ประวัติยังบันทึกแล้ว */
      }
    }
  }
  return { cur, fixed, films, got, setMain };
}
