/* บันทึกประวัตินักแสดงจากหน้าต่างตรวจทีละคนและหน้าต่างดึงหลายคน คืนค่าตั้งชุดใหม่ให้ผู้เรียกบันทึกครั้งเดียว
   ขั้นตอนต่อหนึ่งคนอยู่ savePerson ที่เดียว เดิมเขียนซ้ำสองไฟล์แล้วเพี้ยนกันจนช่องที่ไม่ติ๊กหาย (BUGS ข้อ 1288.1 1289) */
import { fixOrderStep, type PhotoFav } from "../../lib/actressOrder";
import { javApi, type ActressProfile, type Settings } from "../../lib/api";
import { getActressPhoto, withActressPhoto } from "../../lib/javMeta";
import { judgeName } from "../../lib/kana";
import type { Row } from "./profileBulkRows";
import { aliasRomans, mergePicked, type Key } from "./profileFields";

type Person = {
  /** ชื่อในคลังตอนนี้ */
  who: string;
  /** ชื่อที่จะบันทึก ลำดับสลับแล้วเรียงนามสกุลก่อนตามเว็บทั้งคลัง ไม่ใช่ชื่ออื่น (BUGS ข้อ 584.189) */
  key: string;
  got: ActressProfile;
  /** ช่องที่ติ๊ก ช่องที่ไม่ติ๊กคงค่าเดิม · ไม่ส่งมาคือทุกช่อง (ข้อ 584.234.2) */
  on?: Set<Key> | undefined;
  photoOn: boolean;
};
type Profiles = Record<string, ActressProfile>;

/** บันทึกหนึ่งคน เรียงชื่อ เก็บช่องที่ติ๊ก เก็บรูป · saved คือประวัติที่อ่านไว้ก่อนเรียงชื่อ cur คือค่าตั้งที่สะสมมา
 *  ค่าตั้งรูปกับคนที่ชอบสะสมทีละคน เรียงชื่อกับตั้งรูปหลักไม่ทับกัน คนหลังไม่ทับคนก่อน (ข้อ 584.212 584.213) */
async function savePerson({ who, key, got, on, photoOn }: Person, saved: Profiles, cur: PhotoFav) {
  let films = 0;
  if (key !== who) {
    const x = await fixOrderStep(who, key, got.kanji, cur);
    films = x.films;
    cur = { photos: x.photos, favs: x.favs };
  }
  // ของเดิมอยู่ใต้ชื่อเดิม เพราะอ่านก่อนเรียงชื่อ · คนที่เคยบันทึกใต้ชื่อที่เรียงแล้วหาด้วยชื่อใหม่ (ข้อ 1289)
  if (!on || on.size) await javApi.actressProfileSave(key, on ? mergePicked(saved[who] ?? saved[key], got, on) : got);
  let photo: "none" | "kept" | "main" | "failed" = "none";
  if (photoOn && got.photo) {
    try {
      const all = (await javApi.actressPhotoFetch(key, [got.photo])).all;
      const newest = all[all.length - 1];
      // ยังไม่มีรูปหลักตั้งให้ใช้เลย มีแล้วไม่เปลี่ยน (ข้อ 584.212 พี่กัน "แบบรวม ให้ดึงรูปมาด้วยสิ")
      if (newest && !getActressPhoto(cur.photos, key)) {
        cur = { ...cur, photos: withActressPhoto(cur.photos, key, newest) };
        photo = "main";
      } else photo = "kept";
    } catch {
      // รูปดึงไม่ได้ ประวัติกับชื่อที่เรียงแล้วยังต้องบันทึกค่าตั้งต่อ ไม่งั้นรูปหลักกับคนที่ชอบค้างอยู่ใต้ชื่อเดิม (ข้อ 841.2)
      photo = "failed";
    }
  }
  return { cur, films, photo };
}

const favOf = (s: Settings): PhotoFav => ({ photos: s.javActressPhotos ?? {}, favs: s.javFavActresses ?? [] });
const PHOTO_MSG = {
  none: "",
  kept: "เก็บรูปแล้ว",
  main: "เก็บรูปแล้ว ตั้งเป็นรูปหลัก",
  failed: "ดึงรูปไม่ได้ ดึงใหม่ได้ที่แผงของคนนี้",
};

type SaveJob = {
  who: string;
  got: ActressProfile;
  on: Set<Key>;
  flipOn: boolean;
  photoOn: boolean;
};
/** หนึ่งคนจากหน้าต่างตรวจ */
export async function saveProfile({ who, got, on, flipOn, photoOn }: SaveJob, settings: Settings) {
  // อ่านประวัติเดิมตอนบันทึก อ่านไม่ได้ให้ล้มตรงนี้ ช่องที่ไม่ติ๊กจะได้ไม่หาย (ข้อ 841.2)
  const saved = await javApi.actressProfiles();
  const w = who.trim().split(/\s+/);
  const flipped = w.length === 2 ? `${w[1]} ${w[0]}` : who;
  const auto = judgeName(who, got.kana, got.roman, aliasRomans(got)).verdict === "swapped";
  const key = auto ? got.roman.trim() || flipped : flipOn ? flipped : who;
  const { cur, films, photo } = await savePerson({ who, key, got, on, photoOn }, saved, favOf(settings));
  return { key, cur, films, swapped: key !== who, photoMsg: PHOTO_MSG[photo] };
}

/** ทุกคนที่ติ๊กในหน้าต่างดึงหลายคน คืนจำนวนที่ทำด้วย */
export async function saveBulk(picked: Row[], settings: Settings) {
  let cur = favOf(settings),
    fixed = 0,
    films = 0,
    got = 0,
    setMain = 0;
  // คนที่เลือกช่องในหน้าต่างดูทั้งหมดเท่านั้นที่ต้องใช้ของเดิม
  const saved = picked.some((r) => r.keys) ? await javApi.actressProfiles() : {};
  for (const r of picked) {
    if (!r.profile) continue;
    const key = r.order?.trim() || r.name;
    const on = r.keys && new Set(r.keys);
    const x = await savePerson({ who: r.name, key, got: r.profile, on, photoOn: r.photo !== false }, saved, cur);
    cur = x.cur;
    films += x.films;
    if (key !== r.name) fixed++;
    if (x.photo === "kept" || x.photo === "main") got++;
    if (x.photo === "main") setMain++;
  }
  return { cur, fixed, films, got, setMain };
}
