/* ค่าละเอียดที่ขึ้นกับตัวเข้ารหัสที่เลือก (แผน encode ชั้น 3.2) · ฟังก์ชันล้วน
   ตัวต้นฉบับรับค่าที่ ffmpeg ส่งให้ไม่ได้ (later) ตัวที่คนนอกแก้เพิ่มมีค่าของตัวเอง (adds)
   ค่าที่ตัวที่เลือกไม่มียังเห็นอยู่พร้อมเหตุผลและตัวที่ใช้ได้ ที่ตั้งไว้จำไว้แต่ไม่ส่งไป */
import type { ExeItem, VideoSpec } from "../api";
import type { AdvField, AdvRow } from "./advFields";
import { defaultExe } from "./exeDefault";
import { exeTitle } from "./exeList";

const GROUP = "ค่าของตัวที่เพิ่มเอง";
/** ยังไม่มีตัวให้สลับไป · มีชื่อแต่ไม่มีเลข คือตัวที่แนบ */
const NOWHERE = { id: "", title: "" };
const names = (list: ExeItem[]) => [...new Set(list.map((x) => x.exe.name))].join(" และ ");

/** แถวของค่าที่ข้อมูลของโปรแกรมไม่รู้จัก รู้แค่ชื่อกับว่าเป็นสวิตช์หรือไม่ */
function addedField(name: string, has: ExeItem[]): AdvField {
  const on = has.some((x) => x.exe.switches?.includes(name));
  return {
    name,
    tab: "misc",
    group: GROUP,
    kind: on ? "switch" : "text",
    added: true,
    def: "ตามตัวเข้ารหัส",
    use: "yes",
    what: has.length ? `มีเฉพาะใน ${names(has)} วิธีใส่ค่าดูที่คู่มือของตัวนั้น` : "ค่าของตัวเข้ารหัสที่ไม่อยู่ในรายชื่อแล้ว",
    tip: "",
    range: on ? "เปิดหรือปิด" : "ตามที่ตัวเข้ารหัสรับ",
  };
}

/** all ทุกตัวของชนิดนี้ ตัวที่แนบอยู่แรก · id ตัวที่เลือก · params ชื่อค่าที่ตั้งไว้
    ชนิดที่เพิ่มตัวอื่นไม่ได้ เช่น H.266 กับการ์ดจอ ได้แถวเดิม */
export function exeRows(rows: AdvRow[], all: ExeItem[], id: string, params: string[]): AdvRow[] {
  const [bundled] = all;
  if (!bundled || bundled.why) return rows;
  const now = all.find((x) => x.exe.id === id),
    known = new Set(rows.map((r) => r.field.name)),
    more = [...new Set([...all.flatMap((x) => x.exe.adds), ...params])].filter((n) => !known.has(n)).sort();
  const has = ({ exe }: ExeItem, f: AdvField) => (f.added ? exe.adds.includes(f.name) : exe.id !== "");

  const fit = (f: AdvField): AdvField => {
    if (now?.lacks?.includes(f.name))
      return { ...f, use: "no", why: `${now.exe.name} ไม่มีค่านี้`, swap: { id: "", title: exeTitle(bundled.exe) } };
    if (!f.later && !f.added) return f;
    if (now && has(now, f)) return { ...f, use: "yes", why: undefined };
    const ready = all.filter((x) => has(x, f) && x.state === "ready"),
      to = ready.find((x) => x.exe.id === defaultExe(x.exe.codec)) ?? ready[0];
    return {
      ...f,
      use: "no",
      // มีตัวให้สลับไปแล้วบอกสั้น ๆ · ยังไม่มี ข้อมูลช่องบอกทางอื่นที่ใช้แทนได้
      why: !now ? "ตัวที่เลือกไว้ไม่อยู่ในรายชื่อแล้ว" : f.added || to ? `${now.exe.name} ไม่มีค่านี้` : f.why,
      swap: to ? { id: to.exe.id, title: exeTitle(to.exe) } : NOWHERE,
    };
  };
  const added = more.map((name): AdvRow => ({
    field: addedField(
      name,
      all.filter((x) => x.exe.adds.includes(name)),
    ),
    depth: 0,
  }));
  return [...rows, ...added].map((r) => {
    const field = fit(r.field);
    return field === r.field ? r : { ...r, field };
  });
}

/** ตัดชื่อค่าที่ตัวที่เลือกอยู่ไม่มีออก ไม่มีอะไรต้องตัดได้ชิ้นเดิม */
export function withoutHeld<T>(values: Record<string, T>, rows: AdvRow[]): Record<string, T> {
  const held = new Set(rows.flatMap(({ field: f }) => (f.swap !== undefined && f.name in values ? [f.name] : [])));
  return held.size ? Object.fromEntries(Object.entries(values).filter(([k]) => !held.has(k))) : values;
}
/** ค่าที่ส่งจริง */
export function sentVideo(video: VideoSpec, rows: AdvRow[]): VideoSpec {
  const params = withoutHeld(video.params, rows);
  return params === video.params ? video : { ...video, params };
}
