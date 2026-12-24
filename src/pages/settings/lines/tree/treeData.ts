/* ข้อมูลของหน้าผังไฟล์ (BUGS ข้อ 1181) ตัวนับ scripts/lib/tree-stats.mjs เขียนลง src/generated/fileTree.json
   โหลดตอนเปิดหน้านี้ครั้งแรก ไม่ติดไปกับตอนเปิดโปรแกรม · โหมดพัฒนานับใหม่แล้วไฟล์นี้ได้ค่าใหม่ทาง HMR */
import { STATS } from "../lineData";
import type { RoleId } from "../files/fileKinds";

/** ที่อยู่ หน้าที่ ช่วงบรรทัดรายวัน · ไฟล์ที่ยังอยู่มีต่อ ขนาด คำอธิบาย แยกมาจาก commit ที่เกิด commit ที่แก้ล่าสุด แก้กี่ครั้ง */
type RawFile = [string, number, number[]] | [string, number, number[], number, string, string, number, number, number];
type RawTree = { days: string[]; roles: RoleId[]; files: RawFile[]; folders: Record<string, string> };

export type TreeFile = {
  p: string;
  name: string;
  role: RoleId;
  /** [ลำดับวัน, บรรทัด, …] −1 คือไฟล์หายไปวันนั้น */ run: number[];
  size: number;
  /** ประโยคแรกของหัวไฟล์ ขึ้นในแถว */ short: string;
  full: string;
  from: string;
  /** ลำดับ commit ในกราฟ −1 คือยังไม่ commit */ born: number;
  last: number;
  edits: number;
  /** วันที่เกิด */ day: string;
  /** วันที่หายไปจากโปรเจกต์ เห็นเฉพาะตอนย้อนเวลา · ว่างคือยังอยู่ */ gone: string;
};
export type Tree = { days: string[]; files: TreeFile[]; folders: Record<string, string> };

const MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
/** 22 พ.ย. */
export const dayText = (d: string) => (d ? `${Number(d.slice(8, 10))} ${MONTHS[Number(d.slice(5, 7)) - 1]}` : "—");

/** ประโยคแรก ตัดเลขข้อกับวงเล็บอ้างอิงท้ายประโยค แถวเดียวไม่มีที่พอ ของเต็มอยู่ในรายละเอียด */
export function shortDesc(full: string): string {
  const first = full
    .split("\n")[0]
    .split(" · ")[0]
    .replace(/\s*\((BUGS|ROADMAP|AUDIT|REVIEW|แผน|BLUEPRINT|แยก|ย้าย|แบ่ง)[^)]*\)?/g, "");
  const open = first.lastIndexOf("(");
  return (open > 0 && !first.includes(")", open) ? first.slice(0, open) : first).trim();
}

const files = import.meta.glob<RawTree>("../../../../generated/fileTree.json", { import: "default" });

export async function loadTree(): Promise<Tree | null> {
  const load = Object.values(files)[0];
  if (!load) return null;
  const raw = await load(),
    points = STATS?.points ?? [],
    today = STATS?.now?.d ?? points[points.length - 1]?.d ?? "";
  const list = raw.files.map(([p, role, run, size = 0, full = "", from = "", born = -1, last = -1, edits = 0]) => {
    const gone = run[run.length - 1] < 0 ? raw.days[run[run.length - 2]] : "";
    return {
      p,
      name: p.slice(p.lastIndexOf("/") + 1),
      role: raw.roles[role],
      run,
      size,
      short: gone ? `ไฟล์นี้ไม่มีแล้ว ถูกย้ายหรือลบเมื่อ ${dayText(gone)}` : shortDesc(full),
      full,
      from,
      born,
      last,
      edits,
      // ไฟล์ที่ไม่อยู่แล้วรู้แค่วันแรกที่เห็น
      day: points[born]?.d.slice(0, 10) ?? raw.days[run[0]] ?? today.slice(0, 10),
      gone,
    };
  });
  const folders = Object.fromEntries(Object.entries(raw.folders).map(([k, v]) => [k, shortDesc(v)]));
  return { days: [...raw.days, today.slice(0, 10)], files: list, folders };
}
