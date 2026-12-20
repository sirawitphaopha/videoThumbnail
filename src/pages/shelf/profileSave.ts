/* บันทึกประวัติหนึ่งคนจากหน้าต่างตรวจ เรียงชื่อ เก็บช่องที่ติ๊ก เก็บรูป คืนค่าตั้งชุดใหม่ให้ผู้เรียกบันทึกครั้งเดียว
   แยกจาก JavProfileReview.tsx ตอนแบ่งไฟล์ (BUGS ข้อ 841) เนื้อโค้ดเดิม */
import { fixOrderStep, type PhotoFav } from "../../lib/actressOrder";
import { javApi, type ActressProfile, type Settings } from "../../lib/api";
import { getActressPhoto, withActressPhoto } from "../../lib/javMeta";
import { judgeName } from "../../lib/kana";
import { aliasRomans, mergePicked, type Key } from "./profileFields";

type SaveJob = {
  who: string;
  got: ActressProfile;
  on: Set<Key>;
  flipOn: boolean;
  photoOn: boolean;
};

export async function saveProfile(job: SaveJob, settings: Settings) {
  const { who, got, on, flipOn, photoOn } = job;
  // อ่านประวัติเดิมตอนบันทึก อ่านไม่ได้ให้ล้มตรงนี้ ช่องที่ไม่ติ๊กจะได้ไม่หาย (BUGS ข้อ 841.2)
  const saved = await javApi.actressProfiles();
  // ชื่อในคลังแค่ลำดับสลับ เรียงนามสกุลก่อนทั้งคลังตามเว็บ ไม่ใช่ชื่ออื่น (BUGS ข้อ 584.189)
  const w = who.trim().split(/\s+/);
  const flipped = w.length === 2 ? `${w[1]} ${w[0]}` : who;
  const auto = judgeName(who, got.kana, got.roman, aliasRomans(got)).verdict === "swapped";
  const key = auto ? got.roman.trim() || flipped : flipOn ? flipped : who;
  const swapped = key !== who;
  // ค่าตั้งรูปกับคนที่ชอบสะสมแล้วบันทึกครั้งเดียว เรียงชื่อกับตั้งรูปหลักไม่ทับกัน (ข้อ 584.212 584.213)
  let cur: PhotoFav = { photos: settings.javActressPhotos ?? {}, favs: settings.javFavActresses ?? [] };
  let films = 0;
  if (swapped) {
    const x = await fixOrderStep(who, key, got.kanji, cur);
    films = x.films;
    cur = { photos: x.photos, favs: x.favs };
  }
  if (on.size) await javApi.actressProfileSave(key, mergePicked(saved[who], got, on));
  let photoMsg = "";
  if (photoOn && got.photo) {
    try {
      const all = (await javApi.actressPhotoFetch(key, [got.photo])).all;
      const newest = all[all.length - 1];
      if (newest && !getActressPhoto(cur.photos, key)) {
        cur = { ...cur, photos: withActressPhoto(cur.photos, key, newest) };
        photoMsg = "เก็บรูปแล้ว ตั้งเป็นรูปหลัก";
      } else photoMsg = "เก็บรูปแล้ว";
    } catch {
      // รูปดึงไม่ได้ ประวัติกับชื่อที่เรียงแล้วยังต้องบันทึกค่าตั้งต่อ ไม่งั้นรูปหลักกับคนที่ชอบค้างอยู่ใต้ชื่อเดิม (BUGS ข้อ 841.2)
      photoMsg = "ดึงรูปไม่ได้ ดึงใหม่ได้ที่แผงของคนนี้";
    }
  }
  return { key, cur, films, swapped, photoMsg };
}
