/* คำนวณของหน้าผังไฟล์ ฟังก์ชันล้วน สร้างต้นไม้จากรายชื่อไฟล์ รวมยอดโฟลเดอร์ เรียง ค้น และคลี่เป็นแถว (BUGS ข้อ 1181) */
import type { RoleId } from "../files/fileKinds";
import type { Tree, TreeFile } from "./treeData";

export type Sort = "name" | "lines" | "born";
export type Preset = "all" | "code" | "live";
export type Node = {
  /** ที่อยู่เต็ม โฟลเดอร์ที่มีลูกเดียวรวมเป็นแถวเดียว ใช้ที่อยู่ชั้นในสุด */ path: string;
  name: string;
  kids?: Node[];
  f?: TreeFile;
  files: number;
  lines: number;
  /** ไฟล์ วันที่สร้าง · โฟลเดอร์ วันที่ของไฟล์ใหม่สุดข้างใน ใช้เรียงลำดับ */ day: string;
  /** วันที่ขึ้นในแถว · โฟลเดอร์ วันที่ไฟล์แรกข้างในเกิด */ first: string;
  desc: string;
  hit?: boolean;
};
export type Row = {
  node: Node;
  depth: number;
  last: boolean;
  open: boolean;
  /** ระดับบน ๆ ยังมีพี่น้องต่ออีกไหม ใช้ขีดเส้นตั้ง */ rails: boolean[];
};

const LIVE = new Set<RoleId>(["ui", "style", "rust", "data", "appimg"]);
const CODE = new Set<RoleId>(["ui", "style", "rust", "test", "check", "tool", "care", "gen", "media", "trial"]);
/** ไฟล์ที่เกิดไม่เกินเจ็ดวันติดป้ายใหม่ */
const FRESH_DAYS = 7;

/** บรรทัดของไฟล์ ณ วันที่เลือก −1 คือวันนั้นไม่มีไฟล์นี้ */
export function linesOn(run: number[], day: number): number {
  let n = -1;
  for (let i = 0; i < run.length && run[i] <= day; i += 2) n = run[i + 1];
  return n;
}

export const isFresh = (day: string, today: string) =>
  (Date.parse(today) - Date.parse(day)) / 86_400_000 < FRESH_DAYS && day <= today;

type Opts = { day: number; preset: Preset; sort: Sort; q: string };

const order: Record<Sort, (a: Node, b: Node) => number> = {
  name: (a, b) => a.name.localeCompare(b.name, "th", { numeric: true }),
  lines: (a, b) => b.lines - a.lines,
  born: (a, b) => b.day.localeCompare(a.day),
};

/** โฟลเดอร์ที่มีลูกเป็นโฟลเดอร์เดียว รวมเป็นแถวเดียวแบบ src-tauri/src */
function squeeze(n: Node): Node {
  let at = n;
  while (at.kids?.length === 1 && at.kids[0].kids)
    at = { ...at.kids[0], name: `${at.name}/${at.kids[0].name}`, desc: at.kids[0].desc || at.desc };
  return at;
}

export function buildTree(t: Tree, o: Opts): Node {
  const q = o.q.trim().toLowerCase();
  const root: Node = { path: "", name: "Medikammer", kids: [], files: 0, lines: 0, day: "", first: "", desc: "" };
  const dirs = new Map<string, Node>([["", root]]);
  const dirOf = (path: string): Node => {
    const got = dirs.get(path);
    if (got) return got;
    const cut = path.lastIndexOf("/"),
      name = path.slice(cut + 1);
    const made: Node = {
      path,
      name,
      kids: [],
      files: 0,
      lines: 0,
      day: "",
      first: "",
      desc: t.folders[path] ?? "",
      hit: !!q && name.toLowerCase().includes(q),
    };
    dirs.set(path, made);
    dirOf(cut < 0 ? "" : path.slice(0, cut)).kids!.push(made);
    return made;
  };
  for (const f of t.files) {
    if (o.preset === "code" ? !CODE.has(f.role) : o.preset === "live" && !LIVE.has(f.role)) continue;
    const lines = linesOn(f.run, o.day);
    if (lines < 0) continue;
    if (q && !f.p.toLowerCase().includes(q) && !f.short.toLowerCase().includes(q)) continue;
    const cut = f.p.lastIndexOf("/");
    dirOf(cut < 0 ? "" : f.p.slice(0, cut)).kids!.push({
      path: f.p,
      name: f.name,
      f,
      files: 1,
      lines,
      day: f.day,
      first: f.day,
      desc: f.short,
      hit: !!q && (f.name.toLowerCase().includes(q) || f.short.toLowerCase().includes(q)),
    });
  }
  const cmp = order[o.sort];
  const finish = (n: Node): Node => {
    if (!n.kids) return n;
    n.kids = n.kids.map(finish).map(squeeze);
    for (const k of n.kids) {
      n.files += k.files;
      n.lines += k.lines;
      if (k.day > n.day) n.day = k.day;
      if (!n.first || k.first < n.first) n.first = k.first;
    }
    // โฟลเดอร์มาก่อนไฟล์เสมอ ค่าเท่ากันเรียงตามชื่อ
    n.kids.sort((a, b) => Number(!!b.kids) - Number(!!a.kids) || cmp(a, b) || order.name(a, b));
    return n;
  };
  return finish(root);
}

/** คลี่เฉพาะกิ่งที่เปิดอยู่ · all เปิดหมด ใช้ตอนค้นหา */
export function flatten(root: Node, open: ReadonlySet<string>, all = false): Row[] {
  const rows: Row[] = [];
  const walk = (node: Node, depth: number, last: boolean, rails: boolean[]) => {
    const isOpen = !!node.kids && (depth === 0 || all || open.has(node.path));
    rows.push({ node, depth, last, open: isOpen, rails });
    if (!isOpen) return;
    const next = depth ? [...rails, !last] : [];
    node.kids!.forEach((k, i) => walk(k, depth + 1, i === node.kids!.length - 1, next));
  };
  walk(root, 0, true, []);
  return rows;
}

export function allDirs(root: Node): string[] {
  const out: string[] = [];
  const walk = (n: Node) => {
    if (n.kids && n.path) out.push(n.path);
    n.kids?.forEach(walk);
  };
  walk(root);
  return out;
}
