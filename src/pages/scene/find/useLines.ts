/* ค้นบทพูด ถามหลังหยุดพิมพ์ครู่เดียว คำตอบของคำก่อนหรือของคลังอื่นไม่ถูกใช้ (BUGS ข้อ 1112 แผน encode ชั้น 2.6)
   พิมพ์แล้วไม่เจอลองแปลงเป็นอีกแป้นให้ · ซับเรื่องที่ค้นอยู่เปลี่ยนหรือเพิ่งอ่านเสร็จ ถามคำเดิมซ้ำเอง */
import { useEffect, useReducer, useState } from "react";
import { sceneApi, type LineFound } from "../../../lib/api";
import { keepSame } from "../../../lib/keepSame";
import { otherKeys } from "../../../lib/scene/lineCalc";
import { onLineNews } from "../../../lib/scene/lineIndex";
import type { Side } from "../useSide";

const LIMIT = 200,
  REST_MS = 80,
  /** อ่านซับหลายเรื่องติดกัน ถามซ้ำไม่ถี่กว่านี้ */
  AGAIN_MS = 500,
  /** ช้ากว่านี้ขึ้นโครงจาง เร็วกว่านี้คงของเดิมไว้ จอไม่กะพริบทุกตัวอักษร */
  LATE_MS = 350;

/** movie เรื่องที่เปิดอยู่ · all ทุกเรื่องของคลังเดียวกัน */
export type LineScope = "movie" | "all";
type Form = { typed: string; scope: LineScope; snap: boolean };
/** ไปแท็บอื่นหรือเรื่องอื่นแล้วกลับมา ค้นต่อจากเดิม */
let last: Form = { typed: "", scope: "movie", snap: false };

/** key คลังกับขอบเขตที่ถาม · used คำที่ใช้ค้นจริง */
type Answer = { key: string; q: string; used: string; found: LineFound | null; error: string | null };

async function ask(q: string, scope: string | null, adult: boolean): Promise<Omit<Answer, "key" | "q">> {
  const find = (q: string) => sceneApi.findLines({ q, scope, adult, limit: LIMIT });
  try {
    const first = await find(q),
      searched = first.state === "ready" || first.state === "waiting",
      alt = searched && !first.total ? otherKeys(q) : null,
      second = alt && (await find(alt));
    return second && second.total ? { found: second, used: alt, error: null } : { found: first, used: q, error: null };
  } catch (e) {
    return { found: null, used: q, error: String(e) };
  }
}

/** on นานเกิน ms แล้ว */
function useLate(on: boolean, ms: number) {
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (!on) return;
    const id = setTimeout(() => setLate(true), ms);
    return () => {
      clearTimeout(id);
      setLate(false);
    };
  }, [on, ms]);
  return on && late;
}

/** path เรื่องที่เปิดอยู่ */
export function useLines(path: string | null, { adult, sure }: Side) {
  const [form, setForm] = useState(last),
    [got, setGot] = useState<Answer | null>(null),
    [nth, again] = useReducer((n: number) => n + 1, 0),
    q = form.typed.trim(),
    scope = form.scope === "movie" ? path : null,
    key = `${adult}|${scope ?? "*"}`,
    on = !!q && sure && (form.scope === "all" || !!path);

  useEffect(() => {
    if (!on) return;
    let live = true,
      busy = true,
      stale = false;
    const run = async () => {
      busy = true;
      stale = false;
      const answer = await ask(q, scope, adult);
      if (!live) return;
      setGot((old) => keepSame(old, { key, q, ...answer }));
      if (stale) timer = window.setTimeout(run, AGAIN_MS);
      else busy = false;
    };
    let timer = window.setTimeout(run, REST_MS);
    const off = onLineNews((n) => {
      if (n.adult !== adult || (scope && n.path && n.path.toLowerCase() !== scope.toLowerCase())) return;
      stale = true;
      if (!busy) void run();
    });
    return () => {
      live = false;
      clearTimeout(timer);
      off();
    };
  }, [on, q, scope, adult, key, nth]);

  // คำตอบของคลังหรือขอบเขตอื่นห้ามขึ้นแม้เฟรมเดียว จึงคัดตอนวาด ไม่รอล้างทีหลัง
  const mine = on && got?.key === key ? got : null,
    waiting = on && mine?.q !== q,
    late = useLate(waiting, LATE_MS);
  const put = (patch: Partial<Form>) => {
    last = { ...form, ...patch };
    setForm(last);
  };
  return {
    ...form,
    q,
    put,
    again,
    answer: late ? null : mine,
    /** คำตอบเป็นของคำที่เห็นในช่องแล้ว ระหว่างรอยังเป็นแถวของคำก่อน ห้ามบอกว่าไม่พบ */
    fresh: !waiting,
    /** รอนานแล้ว ขึ้นโครงจาง */
    late,
  };
}
export type Lines = ReturnType<typeof useLines>;
