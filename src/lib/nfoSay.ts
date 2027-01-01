/* ข้อความบอกผลนำเข้า .nfo · นำเข้าเติมเฉพาะช่องที่ว่าง จึงต้องบอกว่าเติมจริงกี่เรื่อง ไม่ใช่เจอกี่ไฟล์ (BUGS ข้อ 1518) */
import type { NfoAll, NfoImport } from "./api";

type Say = { kind: "ok" | "info" | "warn"; title: string; detail: string };
const BAD_SHOWN = 3;

/** เรื่องเดียว */
export function oneNfo(got: NfoImport): Say {
  const detail = got.meta.code;
  if (got.fresh) return { kind: "ok", title: "อ่าน .nfo แล้ว", detail };
  return got.filled
    ? { kind: "ok", title: `เติมช่องที่ว่างจาก .nfo แล้ว ${got.filled} ช่อง`, detail: `${detail} ช่องที่มีข้อมูลอยู่แล้วไม่เปลี่ยน` }
    : { kind: "info", title: "ไม่มีช่องว่างให้เติมจาก .nfo", detail: `${detail} ช่องที่มีข้อมูลอยู่แล้วไม่เปลี่ยน` };
}

/** ทั้งคลัง */
export function allNfo(r: NfoAll): Say {
  const done = r.fresh + r.filled,
    found = done + r.same + r.bad.length;
  if (!found) return { kind: "info", title: "ไม่พบไฟล์ .nfo ข้างไฟล์หนัง", detail: "" };
  const detail = [
    r.fresh ? `เรื่องใหม่ ${r.fresh}` : "",
    r.filled ? `เติมช่องที่ว่าง ${r.filled}` : "",
    r.same ? `ครบอยู่แล้ว ไม่เปลี่ยน ${r.same}` : "",
    r.bad.length ? `อ่านไม่ได้ ${r.bad.length} เช่น ${r.bad.slice(0, BAD_SHOWN).join(" · ")}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
  const title = done ? `นำเข้า .nfo แล้ว ${done} เรื่อง` : "ไม่มีเรื่องที่ต้องเติมจาก .nfo";
  return { kind: r.bad.length ? "warn" : done ? "ok" : "info", title, detail };
}
