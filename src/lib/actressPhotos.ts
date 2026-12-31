/* ดึงรูปนักแสดงจากลิงก์ที่ข้อมูลเรื่องบอก (ช่อง thumb จาก DMM) ใช้ทั้งปุ่มในแผงนักแสดงและปุ่มดึงรูปทุกคนในหน้านักแสดง
   (BUGS ข้อ 584.50 พี่กันสั่ง "ให้หน้านักแสดง มีปุ่มดึงรูปนักแสดงเหมือนดึงข้อมูล" · "รูปนั้นจะไม่โดนดึงรูปมาทับ")
   รูปที่ดึงมาเก็บเพิ่มเป็นรูปหนึ่งของคนนั้น เลือกใช้ให้เฉพาะคนที่ยังไม่มีรูป รูปที่ผู้ใช้เลือกไว้ไม่เปลี่ยน */
import { javApi, type Actress, type JavMeta, type SiteBook } from "./api";
import { aliasKey, aliasTable, filmsByPerson } from "./actressAlias";
import { getActressPhoto, withActressPhoto } from "./javMeta";

/** รูปนี้ดึงจากเว็บไหม · ชื่อไฟล์รูปจากเว็บมี --web- (actress_photos.rs web_file_name) รูปครอปหรือใส่เองไม่มี (BUGS ข้อ 584.71) */
export function isWebPhoto(path: string | null | undefined): boolean {
  return !!path && /--web-[0-9a-f]+\.[a-z]+$/i.test(path);
}

/** ลายนิ้วมือของลิงก์แบบเดียวกับ web_file_name ใน actress_photos.rs (FNV-1a 64 บิต) ชื่อไฟล์เก็บแค่ค่านี้ ไม่ได้เก็บชื่อเว็บ */
export function webHash(url: string): string {
  let h = 0xcbf29ce484222325n;
  for (const b of new TextEncoder().encode(url.trim())) {
    h ^= BigInt(b);
    h = (h * 0x100000001b3n) & 0xffffffffffffffffn;
  }
  return h.toString(16).padStart(16, "0");
}

/** ชื่อเว็บของลิงก์รูป DMM minnano-av หรือชื่อโดเมน */
export function siteOfUrl(url: string): string {
  let host = "";
  try {
    host = new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
  // ต้องเป็นโดเมนนั้นหรือโดเมนย่อย libredmm.com ไม่ใช่ DMM (Gemini รอบสอง BUGS ข้อ 584.239)
  if (/(^|\.)dmm\.(co\.jp|com)$/.test(host)) return "DMM";
  if (/(^|\.)minnano-av\.com$/.test(host)) return "minnano-av";
  return host;
}

/** รูปที่ดึงจากเว็บนี้มาจากเว็บไหน จับคู่ลายนิ้วมือในชื่อไฟล์กับลิงก์ที่รู้จัก ไม่เจอคืนค่าว่าง (BUGS ข้อ 584.223 พี่กัน "เอาเมาส์ไปชี้ด้วย ว่าเว็บอะไร") */
export function siteOfPhoto(path: string, urls: string[]): string {
  const m = /--web-([0-9a-f]{16})\.[a-z]+$/i.exec(path);
  if (!m) return "";
  const u = urls.find((x) => webHash(x) === m[1].toLowerCase());
  return u ? siteOfUrl(u) : "";
}

/** ลิงก์รูปของทุกคนในข้อมูลเรื่องชุดหนึ่ง จำไว้จนกว่าข้อมูลหรือกลุ่มชื่อเปลี่ยน · หน้านักแสดงถามทุกคน เดิมไล่ทั้งคลังทีละคน (BUGS ข้อ 1329) */
const urlIndex = new WeakMap<object, { table: object; byKey: Map<string, string[]> }>();
/** ลิงก์รูปทุกลิงก์ของคนนี้จากทุกเรื่อง ทั้งกลุ่มชื่อ (คนเดียวหลายชื่อ) ไม่ซ้ำ */
export function photoUrlsOf(name: string, javMap: Record<string, JavMeta>): string[] {
  const table = aliasTable();
  let kept = urlIndex.get(javMap);
  if (kept?.table !== table) {
    const casts = Object.values(javMap).flatMap((m) => (m.actresses ?? []).filter((a) => a.thumb?.trim()));
    const byKey = new Map<string, string[]>();
    for (const [key, list] of filmsByPerson(casts, (a) => [a]))
      byKey.set(key, [...new Set(list.map((a) => (a.thumb ?? "").trim()))]);
    kept = { table, byKey };
    urlIndex.set(javMap, kept);
  }
  return [...(kept.byKey.get(aliasKey(name)) ?? [])];
}

/** ชื่อไฟล์ท้ายลิงก์ natume_iroha.jpg · FANZA เก็บรูปคนละที่กับเว็บอื่นแต่ชื่อไฟล์เดียวกัน */
const fileOf = (url: string) => url.split(/[?#]/)[0]?.split("/").pop()?.toLowerCase() ?? "";

/** ลิงก์รูปของคนนี้จากทุกเว็บที่เก็บแยกไว้ของเรื่องเดียวกัน · คนเดียวกันดูจากเลข DMM คันจิ หรือชื่อไฟล์รูป (BUGS ข้อ 1417.5) */
export function photoUrlsInBook(a: Actress, book: SiteBook | null): string[] {
  const own = a.thumb?.trim() ?? "";
  const same = (w: Actress) =>
    (!!a.dmmId && a.dmmId === w.dmmId) ||
    (!!a.kanji.trim() && a.kanji.trim() === w.kanji.trim()) ||
    (!!own && fileOf(own) === fileOf(w.thumb ?? ""));
  const all = Object.values(book?.sites ?? {}).flatMap((s) => s.meta.actresses.filter(same).map((w) => w.thumb ?? ""));
  return [...new Set([own, ...all].map((u) => u.trim()).filter((u) => /^https?:/.test(u)))];
}

/** เก็บรูปนักแสดงทุกคนของเรื่องที่เพิ่งดึง ไฟล์เดียวกันฝั่ง Rust เก็บใบเดียว · คืนจำนวนลิงก์ที่โหลดไม่ได้ ไม่ทำให้การดึงล้ม */
export async function keepCastPhotos(m: JavMeta, book: SiteBook | null): Promise<number> {
  let failed = 0;
  for (const a of m.actresses) {
    const urls = photoUrlsInBook(a, book);
    const name = a.name.trim();
    if (!name || !urls.length) continue;
    failed += await javApi.actressPhotoFetch(name, urls).then(
      (r) => r.failed.length,
      () => urls.length,
    );
  }
  return failed;
}

/** เลือกรูปให้คนที่ยังไม่มีรูป จากรูปที่เก็บไว้ตอนดึง รูปที่ผู้ใช้เลือกไว้ไม่เปลี่ยน · null คือไม่มีอะไรเปลี่ยน */
export async function pickCastPhotos(
  casts: Actress[],
  photos: Record<string, string> | undefined,
): Promise<Record<string, string> | null> {
  let next = photos;
  const names = [...new Set(casts.map((a) => a.name.trim()).filter(Boolean))].filter(
    (n) => !getActressPhoto(photos, n),
  );
  const lists = await Promise.all(names.map((n) => javApi.actressPhotoList(n).catch(() => [] as string[])));
  for (const [i, name] of names.entries()) {
    const first = lists[i]?.[0];
    // ชื่ออื่นของคนเดียวกันได้รูปไปแล้วในรอบนี้ ไม่ตั้งซ้ำ
    if (first && !getActressPhoto(next, name)) next = withActressPhoto(next, name, first);
  }
  return next && next !== photos ? next : null;
}

/** ดึงรูปของคนนี้ คืนรูปทั้งหมดหลังดึง และค่าตั้งรูปที่เลือกใช้ชุดใหม่ (null = ไม่ต้องเปลี่ยน คนนี้มีรูปที่เลือกแล้ว) */
export async function fetchActressPhotos(
  name: string,
  javMap: Record<string, JavMeta>,
  photos: Record<string, string> | undefined,
): Promise<{ all: string[]; added: number; failed: string[]; nextPhotos: Record<string, string> | null }> {
  const urls = photoUrlsOf(name, javMap);
  if (!urls.length) throw new Error("ข้อมูลเรื่องของนักแสดงคนนี้ไม่มีลิงก์รูป ดึงข้อมูลเรื่องจากรหัสก่อน");
  const before = await javApi.actressPhotoList(name).catch(() => [] as string[]);
  const { all, failed } = await javApi.actressPhotoFetch(name, urls);
  const added = all.filter((p) => !before.includes(p));
  const chosen = getActressPhoto(photos, name);
  const pick = added[0] ?? all[0];
  return {
    all,
    added: added.length,
    failed,
    nextPhotos: !chosen && pick ? withActressPhoto(photos, name, pick) : null,
  };
}
