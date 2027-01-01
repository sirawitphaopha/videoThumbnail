/* สถานะกลางของข้อมูลหนังผู้ใหญ่ (AppData/jav_meta.json) ใช้ร่วมกันระหว่างชั้นวาง แผงรายละเอียด และหน้าต่างแก้ข้อมูล */
import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { javApi, pickSave, type Actress, type JavMeta } from "./api";
import { aliasTable, aliasKey, canonActress, romajiOf, setAliasMeta, setAliasProfiles } from "./actressAlias";
import { PROFILES_CHANGED } from "./actressProfiles";
import { knownStudio, loadStudios } from "./studioNames";
// ส่งต่อให้ตัวตรวจตั้งตัวสะกดผ่านไฟล์เดียวกับที่ actressLabel ใช้ (ระบบจำลองโหลดไฟล์ที่เพิ่งแก้เป็นสองชุดได้)
export { setRomajiStyle } from "./actressAlias";

type State = Record<string, JavMeta>;
let state: State = {};
let loaded = false;
const subs = new Set<() => void>();
// ตัวรวมชื่อนักแสดงอ่านข้อมูลทุกเรื่องชุดเดียวกัน (BUGS ข้อ 395)
const notify = () => {
  setAliasMeta(state);
  subs.forEach((f) => f());
};

/** โหลดข้อมูลเรื่องทั้งคลังใหม่ ใช้หลังฝั่ง Rust แก้หลายเรื่องทีเดียว เช่น เรียงชื่อนักแสดงนามสกุลก่อน (BUGS ข้อ 584.189) */
export async function reloadJavMeta() {
  loaded = false;
  await ensureLoaded();
}

/** ประวัติที่ดึงไว้ ตัวรวมชื่อใช้รายชื่ออื่นรวมคนที่เปลี่ยนชื่อ อ่านไม่ได้ก็ใช้ชุดเดิม (BUGS ข้อ 985.1) */
const readProfiles = () =>
  javApi
    .actressProfiles()
    .then(setAliasProfiles)
    .catch(() => {});
/** อ่านทะเบียนข้อมูลหนังไม่ได้ · library.tsx ขึ้นแถบแดงบอกเหตุผล */
export const META_UNREAD = "jav-meta-unread";
let listening = false;
function listenProfiles() {
  if (listening) return;
  listening = true;
  window.addEventListener(PROFILES_CHANGED, () => void readProfiles().then(notify));
  // ห่อไฟล์ใหม่หรือย้ายไดรฟ์ ข้อมูลไปอยู่กับเลขใหม่แล้ว (javmeta/follow.rs · BUGS ข้อ 1518)
  void listen("jav-meta-moved", () => void reloadJavMeta()).catch(() => {});
}

async function ensureLoaded() {
  if (loaded) return;
  loaded = true;
  listenProfiles();
  try {
    const [list] = await Promise.all([javApi.list(), readProfiles()]);
    const next: State = {};
    for (const m of list) next[m.movieId] = m;
    state = next;
    notify();
    refreshStudios();
  } catch (e) {
    loaded = false;
    // ไม่บอกแล้วจอเหมือนยังไม่เคยดึงสักเรื่อง คนกดดึงใหม่ทั้งหมดแล้วบันทึกไม่ได้ (BUGS ข้อ 1526)
    window.dispatchEvent(new CustomEvent(META_UNREAD, { detail: String(e) }));
  }
}
/** ตารางชื่อค่ายอ่านหลังข้อมูลเรื่องขึ้นจอแล้ว ไม่ถ่วงการเปิดหน้า · ได้มาแล้วเปลี่ยนก้อนข้อมูล ทุกหน้าที่นับค่ายคิดใหม่ */
function refreshStudios() {
  void loadStudios().then(
    () => {
      state = { ...state };
      notify();
    },
    () => {},
  );
}

/** ชื่อนักแสดงบนจอ คนเดียวหลายชื่อขึ้นชื่อหลักของกลุ่ม (BUGS ข้อ 395 · lib/actressAlias.ts) */
export function actressLabel(a0: Actress, mode: "romaji" | "kanji" | "both" = "romaji"): string {
  const a = canonActress(a0);
  const rom = romajiOf(a);
  if (mode === "kanji") return a.kanji || a.name || rom;
  if (mode === "both") {
    const r = rom || a.name;
    return a.kanji && r && a.kanji !== r ? `${r} · ${a.kanji}` : r || a.kanji;
  }
  return rom || a.name || a.kanji;
}

// เทียบด้วยกลุ่มชื่อ ชื่อเก่าที่กดหัวใจหรือใส่รูปไว้ยังเป็นคนเดียวกับชื่อหลัก (BUGS ข้อ 395)
const normAct = (s: string) => aliasKey(s);

export function isFavActress(favs: string[] | undefined, name: string): boolean {
  const k = normAct(name);
  return !!k && (favs ?? []).some((x) => normAct(x) === k);
}

export function toggleFavActress(favs: string[] | undefined, name: string): string[] {
  const clean = name.trim();
  if (!clean) return favs ?? [];
  const k = normAct(clean);
  const cur = favs ?? [];
  return cur.some((x) => normAct(x) === k) ? cur.filter((x) => normAct(x) !== k) : [...cur, clean];
}

/** รูปของแต่ละคนตามกลุ่มชื่อ จำต่อชุดค่าตั้ง การ์ดหลายร้อยใบถามพร้อมกันไม่ไล่ใหม่ทุกใบ (BUGS ข้อ 1329) */
const photoIndex = new WeakMap<object, { table: object; byKey: Map<string, string> }>();
export function getActressPhoto(photos: Record<string, string> | undefined, name: string): string | undefined {
  if (!photos) return undefined;
  const k = normAct(name),
    table = aliasTable();
  let kept = photoIndex.get(photos);
  if (kept?.table !== table) {
    const byKey = new Map<string, string>();
    for (const [key, val] of Object.entries(photos)) if (val && !byKey.has(normAct(key))) byKey.set(normAct(key), val);
    kept = { table, byKey };
    photoIndex.set(photos, kept);
  }
  return k ? kept.byKey.get(k) : undefined;
}

export function withActressPhoto(
  photos: Record<string, string> | undefined,
  name: string,
  path: string | null,
): Record<string, string> {
  const next: Record<string, string> = {};
  const k = normAct(name);
  for (const [key, val] of Object.entries(photos ?? {})) {
    if (normAct(key) !== k && val) next[key] = val;
  }
  if (path && name.trim()) next[name.trim()] = path;
  return next;
}

export function isNetOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

export async function saveCoverAs(url: string, code: string): Promise<string | null> {
  if (isNetOffline()) throw new Error("คอมพิวเตอร์ไม่ได้เชื่อมต่ออินเทอร์เน็ต");
  const dest = await pickSave((code || "cover").replace(/[\\/:*?"<>|]/g, "_"), "jpg", "บันทึกรูปปก");
  if (!dest) return null;
  return javApi.downloadCoverTo(url, dest);
}

export function useJavMeta() {
  const [, setTick] = useState(0);
  useEffect(() => {
    const f = () => setTick((t) => t + 1);
    subs.add(f);
    void ensureLoaded();
    return () => {
      subs.delete(f);
    };
  }, []);

  const save = async (meta: JavMeta) => {
    const saved = await javApi.save(meta);
    state = { ...state, [saved.movieId]: saved };
    notify();
    // ค่ายที่ไม่เคยเห็น เพิ่งดึงมาพร้อมหลักฐานจากหลายเว็บ อาจจับคู่ได้แล้ว
    if (!knownStudio(saved.studio)) refreshStudios();
    return saved;
  };

  /** ใส่ข้อมูลหลายเรื่องที่บันทึกแล้ว หน้าจอคิดใหม่รอบเดียว */
  const putMany = (list: JavMeta[]) => {
    state = { ...state, ...Object.fromEntries(list.map((m) => [m.movieId, m])) };
    notify();
    if (list.some((m) => !knownStudio(m.studio))) refreshStudios();
  };

  const remove = async (movieId: string) => {
    const ok = await javApi.remove(movieId);
    if (ok) {
      const next = { ...state };
      delete next[movieId];
      state = next;
      notify();
    }
    return ok;
  };

  const importNfo = async (movieId: string, moviePath: string) => {
    const got = await javApi.nfoImport(movieId, moviePath);
    if (got) {
      state = { ...state, [got.meta.movieId]: got.meta };
      notify();
    }
    return got;
  };

  const importAllNfo = async (movies: { id: string; path: string }[]) => {
    const got = await javApi.nfoImportAll(movies.map((m) => ({ movieId: m.id, path: m.path })));
    if (got.metas.length) putMany(got.metas);
    return got;
  };

  const exportNfo = (movieId: string, moviePath: string) => javApi.nfoExport(movieId, moviePath);

  const put = (meta: JavMeta) => {
    state = { ...state, [meta.movieId]: meta };
    notify();
  };

  return { map: state, save, putMany, remove, importNfo, importAllNfo, exportNfo, put };
}
