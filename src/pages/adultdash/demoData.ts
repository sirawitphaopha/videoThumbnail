/* ข้อมูลตัวอย่างของหน้าแดชบอร์ดนักแสดง ประวัติ minnano-av ราว 400 คนที่ดึงไว้ใน test-media (ไม่ขึ้น git)
   ใช้เฉพาะโหมดพัฒนา ไม่เขียนลงที่เก็บประวัติของโปรแกรม (BUGS ข้อ 946 พี่กัน "เราไม่ได้เอาเข้าคลัง เเต่มันต้องเเสดงเป้นเดโม่อ่ะ")
   จำนวนเรื่องในคลังจากผลตัวแปลงชื่อรุ่น 3 · หน้ามอคอัปใช้ตัวอ่านตัวเดียวกัน */
import type { DashActress } from "../../lib/actressStats";

const BASE = "/test-media/ผลลอง-720/ทั้งคลัง/ตัวแปลง/";
// ปกหนังเต็มใบจาก r18.dev ที่ดึงไว้ ชื่อไฟล์คือรหัสหนัง
const COVERS = "/test-media/ผลลอง-720/ทั้งคลัง/รูป/r18.dev/";
// ข้อมูลรายเรื่องจาก r18.dev ค่ายกับวันวางขาย
const META = "/test-media/ผลลอง-720/ทั้งคลัง/ข้อมูล/r18.dev.jsonl";

type Person = { kanji: string; codes: string[]; romajis?: string[] };

/** อ่านประวัติตัวอย่าง · เครื่องที่ไม่มีไฟล์คืนรายการว่าง */
export async function loadDemo(): Promise<DashActress[]> {
  const raw = await fetch(encodeURI(BASE + "v4/minnano.jsonl"))
    .then((r) => (r.ok ? r.text() : ""))
    .catch(() => "");
  if (!raw) return [];
  const v3 = (await fetch(encodeURI(BASE + "v3/ชื่อนักแสดง.json"))
    .then((r) => (r.ok ? r.json() : { persons: [] }))
    .catch(() => ({ persons: [] }))) as { persons: Person[] };
  const movies = new Map(v3.persons.map((q) => [q.kanji, q.codes.length]));
  const codes = new Map(v3.persons.map((q) => [q.kanji, q.codes]));
  const meta = new Map<string, { studio?: string; date?: string }>();
  const mraw = await fetch(encodeURI(META))
    .then((r) => (r.ok ? r.text() : ""))
    .catch(() => "");
  for (const line of mraw.split("\n").filter(Boolean)) {
    const m = JSON.parse(line) as { code?: string; studio?: string; studioEn?: string; releaseDate?: string };
    if (m.code) meta.set(m.code, { studio: m.studioEn || m.studio || undefined, date: m.releaseDate || undefined });
  }
  // ประวัติที่ไม่มีโรมันจิ ใช้ชื่อจากตัวแปลงชื่อรุ่น 3 ที่แบ่งนามสกุลไว้แล้ว (BUGS ข้อ 944.6)
  const roman = new Map(v3.persons.map((q) => [q.kanji, q.romajis?.[0] ?? ""]));
  const seen = new Map<string, DashActress>();
  for (const line of raw.split("\n").filter(Boolean)) {
    const row = JSON.parse(line) as { want?: string; result?: { profile?: DashActress } };
    const p = row.result?.profile;
    if (!p?.kanji) continue;
    const want = row.want ?? "";
    seen.set(p.kanji, {
      ...p,
      roman: p.roman || roman.get(p.kanji) || roman.get(want) || "",
      // รูปที่ดึงไว้ในเครื่อง ชื่อไฟล์อยู่ในประวัติ ไฟล์อยู่โฟลเดอร์ v4/รูป
      photo: p.photo && !/^https?:/.test(p.photo) ? encodeURI(BASE + "v4/รูป/" + p.photo) : p.photo,
      movies: movies.get(p.kanji) ?? movies.get(want) ?? 0,
      // เรียงจากเรื่องออกใหม่ลงไปเก่า ไม่มีวันวางขายไว้ท้าย (BUGS ข้อ 946 พี่กัน "เรียงจากใหม่ลงมาเก่า")
      covers: (codes.get(p.kanji) ?? codes.get(want) ?? [])
        .map((code) => ({ code, src: encodeURI(COVERS + code + ".jpg"), ...meta.get(code) }))
        .sort((x, y) => (y.date ?? "").localeCompare(x.date ?? "")),
    });
  }
  return [...seen.values()];
}
