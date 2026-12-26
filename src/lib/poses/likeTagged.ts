/* กดหัวใจให้ช่วงท่าหรือหมุดจากหน้าอื่น โดยไม่ต้องเปิดเรื่องนั้นในหน้าติดแท็ก (BUGS ข้อ 1232) */
import { filmTagApi, type SavedScene } from "../api";
import { taggedFilm } from "../filmTags";
import { tagIdOf } from "./asScene";

/** หน้าอื่นแก้ไปก่อนแล้ว Rust ไม่ยอมให้ทับ รายการชุดใหม่มาเองทางเหตุการณ์ filmtags กดซ้ำได้ */
export async function likeTagged(scene: SavedScene, liked: boolean): Promise<void> {
  const of = tagIdOf(scene),
    film = of && taggedFilm(of.key);
  if (!of || !film) throw new Error("หาแท็กของเรื่องนี้ไม่เจอ ลองเปิดหน้านี้ใหม่");
  const flip = <T extends { id: string; liked: boolean }>(x: T): T => (x.id === of.id ? { ...x, liked } : x);
  try {
    await filmTagApi.save(film.file.path, film.movie, film.rev, {
      spans: film.spans.map(flip),
      pins: film.pins.map(flip),
      cuts: film.cuts,
      done: film.done,
    });
  } catch (e) {
    throw /^(Error: )?stale\b/.test(String(e)) ? new Error("แท็กของเรื่องนี้เพิ่งถูกแก้จากหน้าอื่น กดอีกครั้ง") : e;
  }
}
