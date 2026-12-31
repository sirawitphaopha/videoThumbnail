/* รอบดึงหลายเรื่องของหน้าต่างดึงข้อมูล เดินทีละเรื่อง หยุดชั่วคราว ดึงต่อ และยกเลิก (BUGS ข้อ 1448)
   หยุดชั่วคราวหยุดทันที ดึงต่อเริ่มที่เรื่องที่ค้างอยู่ใหม่แล้วไปต่อ ไม่ไล่จากเรื่องแรก · ยกเลิกทิ้งข้อมูลที่ดึงมาทั้งหมดที่ยังไม่บันทึก */
import { useRef, useState, type Dispatch, type SetStateAction } from "react";
import { javApi } from "../../lib/api";
import { queueOf, undoRows, type Old } from "./javBatchCalc";
import type { Prog, Row } from "./useJavBatch";

/** หยุดไว้ที่เรื่องที่ n จาก total · spent เวลาที่ดึงไปแล้ว ไม่นับช่วงที่หยุด */
export type Paused = { n: number; total: number; spent: number; took: number[]; done: Set<string>; got: Row[] };

export function useBatchRun(p: {
  rows: Row[];
  setRows: Dispatch<SetStateAction<Row[]>>;
  /** ดึงหนึ่งเรื่อง · live เท็จคือหยุดไปแล้ว ผลที่ตามมาทีหลังไม่แตะตาราง */
  fetchRow: (i: number, live: () => boolean) => Promise<Row | null>;
  onDone: (got: Row[]) => void;
  onBad: (why: string) => void;
}) {
  const { rows, setRows } = p;
  const [prog, setProg] = useState<Prog | null>(null),
    [paused, setPaused] = useState<Paused | null>(null);
  /** รอบที่เท่าไหร่ เลขเปลี่ยนคือรอบเก่าเลิกแล้ว */
  const turn = useRef(0),
    /** งานที่ยังไม่จบจากก่อนหยุด รอบใหม่รอให้จบก่อน เรื่องเดียวกันไม่ถูกถามซ้อน */
    tail = useRef<Promise<unknown>>(Promise.resolve()),
    /** แถวก่อนถูกดึงครั้งแรกในหน้าต่างนี้ ยกเลิกแล้วกลับไปเป็นแบบนั้น */
    old = useRef(new Map<string, Old>()),
    since = useRef(0),
    held = useRef<{ i: number; was: Old; state: Paused } | null>(null);

  const keep = (r: Row) => {
    since.current ||= Date.now();
    const was = { meta: r.meta, cover: r.cover, code: r.code };
    if (!old.current.has(r.movie.id)) old.current.set(r.movie.id, was);
    return was;
  };

  /** คืน false เมื่อไม่มีเรื่องที่จะดึง */
  const start = (only?: Set<string>): boolean => {
    const from = paused,
      todo = queueOf(rows, from?.done, only);
    if (!todo.length) {
      setPaused(null);
      if (from) p.onDone(from.got);
      return !!from;
    }
    void walk(todo, from);
    return true;
  };

  const walk = async (todo: number[], from: Paused | null) => {
    const mine = ++turn.current,
      live = () => turn.current === mine;
    const done = new Set(from?.done),
      got = [...(from?.got ?? [])],
      took = [...(from?.took ?? [])],
      total = done.size + todo.length,
      t0 = Date.now() - (from?.spent ?? 0);
    setPaused(null);
    for (const i of todo) {
      const r = rows[i],
        s = Date.now(),
        n = done.size + 1;
      if (!r) continue;
      held.current = {
        i,
        was: keep(r),
        state: { n, total, spent: s - t0, took: [...took], done: new Set(done), got: [...got] },
      };
      setProg({ i, n, total, t0, since: s, took: [...took] });
      await tail.current;
      if (!live()) return;
      const job = p.fetchRow(i, live);
      tail.current = job.catch(() => null);
      const x = await job;
      if (!live()) return;
      if (x) got.push(x);
      done.add(r.movie.id);
      took.push(Date.now() - s);
    }
    held.current = null;
    setProg(null);
    p.onDone(got);
  };

  const pause = () => {
    const h = held.current;
    if (!prog || !h) return;
    turn.current++;
    held.current = null;
    setRows((prev) => undoRows(prev, new Map([[rows[h.i]!.movie.id, h.was]])));
    setPaused(h.state);
    setProg(null);
  };

  /** ทิ้งทุกอย่างที่ดึงมาและยังไม่บันทึก ทั้งในตารางและที่จำไว้ในเครื่อง */
  const cancel = () => {
    const before = old.current,
      from = since.current;
    turn.current++;
    held.current = null;
    old.current = new Map();
    since.current = 0;
    setProg(null);
    setPaused(null);
    if (!before.size) return;
    setRows((prev) => undoRows(prev, before));
    const codes = [...before.values()].map((x) => x.code),
      fresh = [...before.values()].filter((x) => !x.cover).map((x) => x.code);
    // เรื่องที่กำลังถามเว็บอยู่จดผลลงเครื่องตอนจบ รอให้จบก่อนแล้วลบทีเดียว
    tail.current = tail.current.then(() => javApi.fetchDrop(codes, fresh, from)).catch((e) => p.onBad(String(e)));
  };
  return { prog, paused, start, pause, cancel, keep };
}
