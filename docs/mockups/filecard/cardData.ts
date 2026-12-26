/* ข้อมูลของหน้ามอคกล่องรายละเอียดไฟล์ รวมผังจริงกับเส้นทาง ครอบครัว และพจนานุกรมชื่อ (BUGS ข้อ 1214.2)
   เก็บใหม่ด้วย node docs/mockups/file-card-data.mjs */
import dict from "../../../scripts/lib/name-words.json";
import { linesOn } from "../../../src/pages/settings/lines/tree/treeCalc";
import { buildTree, type Node } from "../../../src/pages/settings/lines/tree/treeCalc";
import { loadTree, type TreeFile } from "../../../src/pages/settings/lines/tree/treeData";
import about from "./about.json";

/** กรองให้เหลือเฉพาะโค้ดหรือเฉพาะความเห็น ว่างคือดูทั้งไฟล์ */
export type Only = "" | "code" | "note";
/** ตัววัดกล่องคืนความสูงของเนื้อหา ไม่รวมเส้นขอบบนล่าง ไม่บวกแล้วแถบเลื่อนโผล่ทั้งที่ของไม่ล้น */
export const EDGE = 2;
export type LogKind = "born" | "grow" | "edit" | "split" | "tidy" | "move";
type RawCard = {
  log: [number, LogKind, number, number][];
  use: number[];
  in: Record<string, [number, number, number]> | null;
  from: number;
  test: number;
};
type Raw = { paths: string[]; commits: [string, string, string, string][]; files: RawCard[] };

export type Step = {
  kind: LogKind;
  add: number;
  del: number;
  /** ความยาวหลังแก้ครั้งนั้น */ lines: number;
  hash: string;
  at: string;
  subject: string;
  ver: string;
};
export type Word = { word: string; full: string; thai: string };
export type Card = {
  i: number;
  /** ลำดับในรายชื่อเดิม ใช้ขอเนื้อไฟล์จากเซิร์ฟเวอร์ */ raw: number;
  p: string;
  name: string;
  dir: string;
  f: TreeFile;
  lines: number;
  log: Step[];
  uses: number[];
  usedBy: number[];
  parent: number;
  kids: number[];
  tests: number[];
  /** เกิดใน commit เดียวกัน */ twins: number[];
  inside: [number, number, number] | null;
  words: Word[];
  about: string[];
  notes: string[];
  age: number;
  /** ยาวอันดับที่เท่าไหร่ในไฟล์โค้ด 0 คือไม่ใช่โค้ด */ rank: number;
  codeCount: number;
};
export type Cards = {
  cards: Card[];
  at: Map<string, number>;
  /** ลำดับตามที่เห็นในผัง ใช้กับปุ่มก่อนหน้าและถัดไป */ order: number[];
  words: (Word & { files: number[] })[];
};

export const KIND: Record<LogKind, string> = {
  born: "เกิด",
  grow: "เขียนเพิ่ม",
  edit: "แก้",
  split: "แบ่งออกไป",
  tidy: "จัดบรรทัด",
  move: "ย้ายที่",
};
export const isCode = (p: string) => /\.(rs|tsx?|mjs|js|css|ps1)$/.test(p);
export const isImage = (p: string) => /\.(png|jpe?g|webp|gif|ico|svg)$/i.test(p);

const WORDS = dict.words as unknown as Record<string, [string, string]>;
const OWN = dict.files as unknown as Record<string, Record<string, [string, string]>>;
/** ตัวเดียวกับ scripts/lib/name-words.mjs ซึ่งอ่านไฟล์จากดิสก์ ใช้ในหน้าจอไม่ได้ */
function wordsOf(name: string): string[] {
  const parts = name
    .replace(/\.[^.]+$/, "")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .toLowerCase()
    .split(/[^a-z0-9]+/);
  return parts.flatMap((w) => (Object.hasOwn(WORDS, w) ? [w] : w.split(/\d+/))).filter(Boolean);
}

function steps(raw: RawCard, commits: Raw["commits"]): Step[] {
  let lines = 0;
  return raw.log.map(([c, kind, add, del]) => {
    lines += add - del;
    const [hash, at, subject, ver] = commits[c];
    return { kind, add, del, lines, hash, at, subject, ver };
  });
}

const flat = (n: Node): Node[] => (n.kids ? n.kids.flatMap(flat) : [n]);

export async function loadCards(): Promise<Cards> {
  const [tree, raw] = await Promise.all([
    loadTree(),
    fetch("/__cards").then((r) => r.json() as Promise<Raw>),
  ]);
  if (!tree) throw new Error("ยังไม่มีข้อมูลผังไฟล์");
  const byPath = new Map(tree.files.map((f) => [f.p, f])),
    end = tree.days.length - 1,
    today = Date.parse(tree.days[end]);
  const keep = raw.paths.map((p, i) => (byPath.get(p)?.gone === "" ? i : -1)).filter((i) => i >= 0),
    to = new Map(keep.map((old, i) => [old, i]));
  const pass = (list: number[]) => list.flatMap((x) => to.get(x) ?? []);
  const cards = keep.map((old, i): Card => {
    const p = raw.paths[old],
      f = byPath.get(p)!,
      r = raw.files[old];
    const cut = p.lastIndexOf("/"),
      sum = Object.values(r.in ?? {}).reduce<[number, number, number]>(
        (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
        [0, 0, 0],
      );
    const all = f.full.replace(/ · /g, "\n").split("\n");
    return {
      i,
      raw: old,
      p,
      name: f.name,
      dir: p.slice(0, cut + 1),
      f,
      lines: Math.max(0, linesOn(f.run, end)),
      log: steps(r, raw.commits),
      uses: pass(r.use),
      usedBy: [],
      parent: to.get(r.from) ?? -1,
      kids: [],
      tests: [],
      twins: [],
      inside: r.in ? sum : null,
      words: isCode(p)
        ? wordsOf(f.name).map((word) => {
            const [full, thai] = OWN[p]?.[word] ?? WORDS[word] ?? ["", ""];
            return { word, full, thai };
          })
        : [],
      about: (about as Record<string, string[]>)[p] ?? [],
      notes: all.filter(Boolean),
      age: Math.max(0, Math.round((today - Date.parse(f.day)) / 86_400_000)),
      rank: 0,
      codeCount: 0,
    };
  });
  const births = new Map<string, number[]>();
  cards.forEach((c, i) => {
    for (const u of c.uses) cards[u].usedBy.push(i);
    if (c.parent >= 0) cards[c.parent].kids.push(i);
    const t = to.get(raw.files[keep[i]].test);
    if (t != null) cards[t].tests.push(i);
    if (t != null && c.parent < 0) c.parent = t;
    const h = c.log[0]?.hash;
    if (h) births.set(h, [...(births.get(h) ?? []), i]);
  });
  const code = cards.filter((c) => isCode(c.p)).sort((a, b) => b.lines - a.lines);
  code.forEach((c, k) => {
    c.rank = k + 1;
    c.codeCount = code.length;
  });
  for (const c of cards) c.twins = (births.get(c.log[0]?.hash ?? "") ?? []).filter((x) => x !== c.i);
  const at = new Map(cards.map((c) => [c.p, c.i]));
  const root = buildTree({ ...tree, files: cards.map((c) => c.f) }, { day: end, preset: "all", sort: "name", q: "" });
  const found = new Map<string, number[]>();
  for (const c of cards)
    for (const w of new Set(c.words.map((x) => x.word))) found.set(w, [...(found.get(w) ?? []), c.i]);
  return {
    cards,
    at,
    order: flat(root).flatMap((n) => at.get(n.path) ?? []),
    words: Object.entries(WORDS).map(([word, [full, thai]]) => ({ word, full, thai, files: found.get(word) ?? [] })),
  };
}
