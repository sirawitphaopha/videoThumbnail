/* ข้อมูลของกล่องรายละเอียดไฟล์ รวมผังกับเส้นทาง ครอบครัว และพจนานุกรมชื่อ (BUGS ข้อ 1225.7 · docs/wiki/กล่องรายละเอียดไฟล์.md)
   ตัวนับ scripts/lib/tree-cards.mjs เขียนลง src/generated/fileCards.json · วัน ข้อความ และรุ่นของ commit อ่านจากจุดของกราฟ ไม่เก็บซ้ำ */
import { useEffect, useState } from "react";
import { STATS } from "../lineData";
import { buildTree, linesOn, type Node } from "../tree/treeCalc";
import type { Tree, TreeFile } from "../tree/treeData";

/** กรองให้เหลือเฉพาะโค้ดหรือเฉพาะความเห็น ว่างคือดูทั้งไฟล์ */
export type Only = "" | "code" | "note";
/** ตัววัดกล่องคืนความสูงของเนื้อหา ไม่รวมเส้นขอบบนล่าง ไม่บวกแล้วแถบเลื่อนโผล่ทั้งที่ของไม่ล้น */
export const EDGE = 2;
export type LogKind = "born" | "grow" | "edit" | "split" | "tidy" | "move";
export const KIND: Record<LogKind, string> = {
  born: "เกิด",
  grow: "เขียนเพิ่ม",
  edit: "แก้",
  split: "แบ่งออกไป",
  tidy: "จัดบรรทัด",
  move: "ย้ายที่",
};

type RawCard = {
  /** [ลำดับ commit, ป้าย, เพิ่ม, ลบ] */ log: [number, LogKind, number, number][];
  use: number[];
  from: number;
  test: number;
  /** อยู่ในก้อนโค้ดที่เท่าไหร่ รูปเป็น −1 ไม่มีคือไม่ได้แนบมากับโปรแกรม */ pack?: number;
  /** โค้ด ความเห็น บรรทัดว่าง */ in?: [number, number, number];
  /** คำในชื่อ มีเฉพาะไฟล์โค้ด */ words?: string[];
  say?: string[];
};
type Meaning = [full: string, thai: string];
type Raw = {
  paths: string[];
  cards: RawCard[];
  dict: { words: Record<string, Meaning>; files: Record<string, Record<string, Meaning>> };
};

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
  p: string;
  name: string;
  dir: string;
  f: TreeFile;
  lines: number;
  code: boolean;
  /** แนบมากับโปรแกรม เปิดอ่านได้ */ open: boolean;
  /** เลขก้อนโค้ดที่ไฟล์นี้อยู่ */ pack: number;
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
};
export type Cards = {
  cards: Card[];
  at: Map<string, number>;
  /** ลำดับตามที่เห็นในผัง ใช้กับปุ่มก่อนหน้าและถัดไป */ order: number[];
  words: (Word & { files: number[] })[];
  /** จำนวนไฟล์โค้ดทั้งหมด */ codeCount: number;
};

function steps(log: RawCard["log"]): Step[] {
  let lines = 0;
  return log.flatMap(([c, kind, add, del]) => {
    lines += add - del;
    const p = STATS?.points[c];
    return p ? [{ kind, add, del, lines, hash: p.h, at: p.d, subject: p.s, ver: p.v ?? "" }] : [];
  });
}

const flat = (n: Node): Node[] => (n.kids ? n.kids.flatMap(flat) : [n]);
const DAY = 86_400_000;

/** ใครใช้ใคร ใครแยกจากใคร และใครเกิดพร้อมกัน เติมสองทางให้ครบทุกใบ · to ลำดับในไฟล์ข้อมูล → ลำดับใบ */
function join(cards: Card[], raws: RawCard[], to: Map<number, number>) {
  const births = new Map<string, number[]>();
  cards.forEach((c, i) => {
    for (const u of c.uses) cards[u]?.usedBy.push(i);
    cards[c.parent]?.kids.push(i);
    const t = to.get(raws[i]?.test ?? -1);
    if (t != null) {
      cards[t]?.tests.push(i);
      if (c.parent < 0) c.parent = t;
    }
    const h = c.log[0]?.hash;
    if (h) births.set(h, [...(births.get(h) ?? []), i]);
  });
  for (const c of cards) c.twins = (births.get(c.log[0]?.hash ?? "") ?? []).filter((x) => x !== c.i);
}

export function buildCards(tree: Tree, raw: Raw): Cards {
  const files = new Map(tree.files.filter((f) => !f.gone).map((f) => [f.p, f])),
    end = tree.days.length - 1,
    today = Date.parse(tree.days[end] ?? "");
  const keep = raw.paths.flatMap((p, k) => {
      const f = files.get(p),
        r = raw.cards[k];
      return f && r ? [{ f, r, k }] : [];
    }),
    to = new Map(keep.map((x, i) => [x.k, i]));
  const cards = keep.map(({ f, r }, i): Card => {
    const own = raw.dict.files[f.p];
    return {
      i,
      p: f.p,
      name: f.name,
      dir: f.p.slice(0, f.p.lastIndexOf("/") + 1),
      f,
      lines: Math.max(0, linesOn(f.run, end)),
      code: !!r.words,
      open: r.pack != null,
      pack: r.pack ?? -1,
      log: steps(r.log),
      uses: r.use.flatMap((x) => to.get(x) ?? []),
      usedBy: [],
      parent: to.get(r.from) ?? -1,
      kids: [],
      tests: [],
      twins: [],
      inside: r.in ?? null,
      words: (r.words ?? []).map((word) => {
        const [full, thai] = own?.[word] ?? raw.dict.words[word] ?? ["", ""];
        return { word, full, thai };
      }),
      about: r.say ?? [],
      notes: f.full.replace(/ · /g, "\n").split("\n").filter(Boolean),
      age: Math.max(0, Math.round((today - Date.parse(f.day)) / DAY)),
      rank: 0,
    };
  });
  join(
    cards,
    keep.map((x) => x.r),
    to,
  );
  const code = cards.filter((c) => c.code).sort((a, b) => b.lines - a.lines);
  code.forEach((c, k) => {
    c.rank = k + 1;
  });
  const at = new Map(cards.map((c) => [c.p, c.i])),
    root = buildTree({ ...tree, files: cards.map((c) => c.f) }, { day: end, preset: "all", sort: "name", q: "" });
  const found = new Map<string, number[]>();
  for (const c of cards)
    for (const w of new Set(c.words.map((x) => x.word))) found.set(w, [...(found.get(w) ?? []), c.i]);
  return {
    cards,
    at,
    order: flat(root).flatMap((n) => at.get(n.path) ?? []),
    words: Object.entries(raw.dict.words).map(([word, [full, thai]]) => ({
      word,
      full,
      thai,
      files: found.get(word) ?? [],
    })),
    codeCount: code.length,
  };
}

const load = import.meta.glob<Raw>("../../../../generated/fileCards.json", { import: "default" });
/** โหลดหลังผังขึ้นแล้ว กดไฟล์แรกจึงไม่ต้องรอ · null กำลังโหลด · none ยังไม่มีข้อมูล */
export function useCards(tree: Tree): Cards | null | "none" {
  const [got, setGot] = useState<{ tree: Tree; all: Cards | "none" } | null>(null);
  useEffect(() => {
    let live = true;
    const put = (all: Cards | "none") => live && setGot({ tree, all });
    const read = Object.values(load)[0];
    if (!read) put("none");
    else
      read().then(
        (raw) => put(buildCards(tree, raw)),
        () => put("none"),
      );
    return () => {
      live = false;
    };
  }, [tree]);
  return got?.tree === tree ? got.all : null;
}
