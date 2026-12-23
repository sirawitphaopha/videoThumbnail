// สำเนาคลังหนังกับการเทียบทุกช่อง ของตัวตรวจชั้นไฟล์ที่แปลงในโปรแกรมจริง (BUGS ข้อ 1105)
// 🔴 ไม่พิมพ์ชื่อเรื่องของพี่กัน บอกแค่เลขเรื่องกับชื่อช่อง
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DATA, sleep } from "../check-encode-live/guard.mjs";

export const LIBRARY = join(DATA, "library.json");

/** รอจนตัวอ่านโฟลเดอร์จบจริง คำสั่งที่มาระหว่างอ่านทำให้อ่านอีกรอบต่อกัน จึงต้องว่างสองครั้งติด */
export async function settled(invoke) {
  for (let quiet = 0, i = 0; quiet < 3 && i < 600; i++) {
    quiet = (await invoke("get_library")).scanning ? 0 : quiet + 1;
    await sleep(300);
  }
}
/** อ่านโฟลเดอร์ใหม่ทั้งชั้นแล้วรอจนจบ */
export async function rescan(invoke) {
  await settled(invoke);
  await invoke("scan_library");
  await settled(invoke);
}
/** คลังในโปรแกรมกับในไฟล์ */
export const snapshot = async (invoke) => ({
  movies: (await invoke("get_library")).movies,
  disk: JSON.parse(readFileSync(LIBRARY, "utf8")),
});

function differList(name, was, now) {
  const old = new Map(was.map((x) => [x.id, x])),
    out = [];
  for (const x of now) {
    const before = old.get(x.id);
    old.delete(x.id);
    if (!before) out.push(`${name} มีเรื่อง ${x.id} เพิ่ม`);
    else
      for (const key of new Set([...Object.keys(before), ...Object.keys(x)]))
        if (JSON.stringify(before[key]) !== JSON.stringify(x[key])) out.push(`${name} เรื่อง ${x.id} ช่อง ${key}`);
  }
  for (const id of old.keys()) out.push(`${name} เรื่อง ${id} หายไป`);
  if (!out.length && was.some((x, i) => x.id !== now[i].id)) out.push(`${name} ลำดับเรื่องเปลี่ยน`);
  return out;
}
/** ทุกช่องที่ต่าง ทั้งในโปรแกรม ในไฟล์ และของที่จำไว้ของเรื่องที่หาย · skip เรื่องที่ไม่นับ */
export function differ(was, now, skip = () => false) {
  const keep = (list) => list.filter((x) => !skip(x));
  return [
    ...differList("ในโปรแกรม", keep(was.movies), keep(now.movies)),
    ...differList("ในไฟล์", keep(was.disk.movies), keep(now.disk.movies)),
    ...differList("ที่จำไว้", keep(was.disk.parked ?? []), keep(now.disk.parked ?? [])),
  ];
}
