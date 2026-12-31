/* เรียงคลังหนังผู้ใหญ่ตามงานที่ยังต้องทำ เรื่องที่ยังขาดของขึ้นก่อน (BUGS ข้อ 1441.6)
   พี่กัน "เรียงจากเรื่องที่ไม่มีปกก่อน เพราะจะได้เลือกปกจากอันนั้น" · ส่วนคำนวณล้วน ข้อมูลที่ต้องรออ่านอยู่ useTodoSort.ts */
import { chosenPath, type Actress, type ActressProfile, type CoverRec, type JavMeta, type Movie } from "../../lib/api";
import { nameGap } from "../../lib/nameGap";
import { wordsOf, type FilmWords } from "../../lib/poses/filmWords";
import { waiting } from "../settings/coverState";
import { isSample } from "./javSample";
import { natural } from "./studioSort";

export const TODO_SORTS = [
  { value: "todo-cover", label: "ไม่มีปกก่อน" },
  { value: "todo-pair", label: "มีปกรอจับคู่ก่อน" },
  { value: "todo-meta", label: "ไม่มีข้อมูลหนังก่อน" },
  { value: "todo-cast", label: "ไม่มีชื่อนักแสดงก่อน" },
  { value: "todo-name", label: "ชื่อนักแสดงไม่ครบก่อน" },
  { value: "todo-dup", label: "รหัสซ้ำก่อน" },
  { value: "todo-scene", label: "ยังไม่ติดแท็กฉากก่อน" },
] as const;
export type TodoKey = (typeof TODO_SORTS)[number]["value"];
export const isTodo = (sort: string): sort is TodoKey => TODO_SORTS.some((x) => x.value === sort);
/** เรียงแบบนี้แล้วไม่แบ่งชั้นเป็นช่วงวันวางขาย ไม่งั้นเรื่องที่ขึ้นก่อนกระจายไปอยู่ในแต่ละวัน */
export const breaksDays = (sort: string) => isTodo(sort) || sort === "added" || sort === "fetched";

/** ของที่ใช้ตัดสินว่าเรื่องไหนยังขาดอะไร · ว่างคือยังอ่านไม่เสร็จ */
export type TodoFacts = {
  jav: Record<string, JavMeta>;
  profiles: Record<string, ActressProfile>;
  covers: readonly CoverRec[] | null;
  words: FilmWords | null;
  codeOf: ((m: Movie) => string) | null;
};
export type Need = (m: Movie) => boolean;

const personOf = (a: Actress) => a.kanji.trim() || a.name.trim();
/** คนที่ขาดชื่อญี่ปุ่นหรือคำอ่าน ดูจากทุกเรื่องของคนนั้น เรื่องอื่นบอกคำอ่านไว้ก็นับว่าครบ */
function namesShort(all: readonly Movie[], f: TodoFacts): Need {
  const acts = new Map<string, Actress[]>();
  for (const m of all)
    for (const a of f.jav[m.id]?.actresses ?? []) {
      const had = acts.get(personOf(a));
      if (had) had.push(a);
      else acts.set(personOf(a), [a]);
    }
  const short = new Set(
    [...acts].filter(([, mine]) => nameGap(mine[0]!.romaji || mine[0]!.name, mine, f.profiles)).map(([who]) => who),
  );
  return (m) => (f.jav[m.id]?.actresses ?? []).some((a) => short.has(personOf(a)));
}

/** ชั้นยังว่าง ไม่มีทั้งปกในไฟล์และปกจับคู่ */
const bare: Need = (m) => !m.thumb && !m.linked?.length;

/** รหัสเดียวกันมีมากกว่าหนึ่งไฟล์ */
function twice(all: readonly Movie[], codeOf: (m: Movie) => string): Need {
  const n = new Map<string, number>();
  for (const m of all) n.set(codeOf(m), (n.get(codeOf(m)) ?? 0) + 1);
  return (m) => !!codeOf(m) && (n.get(codeOf(m)) ?? 0) > 1;
}

/** เรื่องไหนยังต้องทำ · all ทั้งคลัง · คืน null เมื่อของที่ต้องใช้ยังอ่านไม่เสร็จ */
export function needOf(key: TodoKey, all: readonly Movie[], f: TodoFacts): Need | null {
  switch (key) {
    case "todo-cover":
      return bare;
    case "todo-pair": {
      if (!f.covers) return null;
      const ids = new Set(
        f.covers
          .filter((r) => waiting(r) && !r.nowPrinting && chosenPath(r))
          .flatMap((r) => [r.movieId, ...(r.movieIds ?? [])]),
      );
      // เรื่องที่ชั้นมีปกอยู่แล้วไม่นับ ปกอีกใบที่ได้มาไม่ใช่งานค้าง
      return (m) => bare(m) && ids.has(m.id);
    }
    case "todo-meta":
      return (m) => !f.jav[m.id] && !isSample(m);
    case "todo-cast":
      return (m) => !!f.jav[m.id] && !f.jav[m.id]!.actresses.length;
    case "todo-name":
      return namesShort(all, f);
    case "todo-dup":
      return f.codeOf && twice(all, f.codeOf);
    case "todo-scene": {
      const { words } = f;
      return words && ((m) => !wordsOf(words, m)?.size);
    }
  }
}

/** ที่ของเรื่องหนึ่งตอนกดเรียง จำไว้จนกดเรียงใหม่ */
export type Mark = { need: boolean; code: string };
export const marksOf = (all: readonly Movie[], need: Need, codeOf: ((m: Movie) => string) | null) =>
  new Map<string, Mark>(all.map((m) => [m.id, { need: need(m), code: codeOf?.(m).toUpperCase() ?? "" }]));

/** เรื่องที่ยังต้องทำขึ้นก่อน เข้าคลังล่าสุดก่อน แล้วตามรหัส · รหัสซ้ำเรียงตามรหัสอย่างเดียว ไฟล์ของเรื่องเดียวกันจะได้อยู่ติดกัน */
export function sortTodo(list: readonly Movie[], key: TodoKey, marks: ReadonlyMap<string, Mark>): Movie[] {
  const of = (m: Movie) => marks.get(m.id) ?? { need: false, code: "" };
  const fresh = (a: Movie, b: Movie) => (key !== "todo-dup" && of(a).need ? b.added - a.added : 0);
  return list
    .slice()
    .sort(
      (a, b) => +of(b).need - +of(a).need || fresh(a, b) || natural(of(a).code, of(b).code) || natural(a.name, b.name),
    );
}

const whenOf = (at: string | undefined) => (at ? Date.parse(at) || Number(at) || 0 : 0);
/** ข้อมูลที่เพิ่งดึงหรือเพิ่งแก้ขึ้นก่อน เรื่องที่ยังไม่มีข้อมูลอยู่ท้าย */
export const sortByFetched = (list: readonly Movie[], jav: Record<string, JavMeta>): Movie[] =>
  list
    .map((m) => ({ m, at: whenOf(jav[m.id]?.updatedAt) }))
    .sort(
      (a, b) => b.at - a.at || natural(jav[a.m.id]?.code ?? "", jav[b.m.id]?.code ?? "") || natural(a.m.name, b.m.name),
    )
    .map((x) => x.m);
