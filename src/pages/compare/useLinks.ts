/* จับเฟรมของแต่ละไฟล์ให้ตรงกับต้นฉบับ หาให้จากหน้าตาภาพ เลื่อนเอง และจำไว้ (แผน encode ชั้น 4.1 · รายงานข้อ 14.10.4)
   ไฟล์ที่ยังหาไม่เสร็จไม่ขอภาพ ภาพที่ได้จะเป็นคนละเฟรม · หาไม่เจอก็ยังดูได้ แต่บอกว่ายังไม่ตรง */
import { useEffect, useRef, useState } from "react";
import { compareApi, type CompareFile } from "../../lib/api/compare";
import { nudged } from "../../lib/compare/timing";
import { problemOf } from "../encode/problem";
import type { Compare } from "./useCompare";

export function useLinks(cmp: Compare) {
  const { doc, change, linked, bad } = cmp,
    { base, files, at } = doc,
    /** เหตุผลที่จับคู่ไม่ได้ กุญแจคือคู่ต้นฉบับกับไฟล์ เปลี่ยนต้นฉบับแล้วเป็นคู่ใหม่ */
    [fails, setFails] = useState<Record<string, string>>({}),
    /** offset ที่จำไว้แล้วของคู่ที่เลื่อนเองในรอบนี้ · null คือเลื่อนแล้วยังไม่เคยจำ */
    [kept, setKept] = useState<Record<string, number | null>>({}),
    [keeping, setKeeping] = useState(""),
    asked = useRef(new Set<string>()),
    keyOf = (path: string) => `${base}|${path}`,
    lost = (f: CompareFile) => f.sure === "none" && f.path !== base;

  const match = async (path: string, from: number) => {
    const key = keyOf(path),
      fail = (why: string) => setFails((all) => ({ ...all, [key]: why }));
    asked.current.add(key);
    fail("");
    try {
      const got = await compareApi.match(base, path, from);
      if (got.sure === "none") return fail(got.why || "หาเฟรมที่ตรงกันไม่เจอ");
      linked(base, path, got);
    } catch (e) {
      const p = problemOf(e, "หาเฟรมที่ตรงกันไม่สำเร็จ");
      fail([p.title, ...p.detail].join(" "));
    }
  };
  const live = useRef(match);
  useEffect(() => {
    live.current = match;
  });
  useEffect(() => {
    const lostKeys = new Set(files.filter(lost).map((f) => keyOf(f.path)));
    // จับได้แล้ว เอาออก หรือเปิดชุดใหม่ กลับมาอีกครั้งต้องหาใหม่
    for (const key of asked.current) if (!lostKeys.has(key)) asked.current.delete(key);
    if (at === null) return;
    for (const f of files) if (lost(f) && !asked.current.has(keyOf(f.path))) void live.current(f.path, at);
  }, [files, base, at]); // eslint-disable-line react-hooks/exhaustive-deps

  return {
    /** ยังไม่รู้ว่าเฟรมไหนของไฟล์นี้ตรงกัน */
    waiting: (f: CompareFile) => lost(f) && !fails[keyOf(f.path)],
    /** เหตุผลที่จับไม่ได้ ว่างคือจับได้แล้วหรือยังหาอยู่ */
    trouble: (f: CompareFile) => (lost(f) && fails[keyOf(f.path)]) || "",
    matchAgain: (path: string) => void match(path, at ?? 0),
    /** ให้ไฟล์นี้แสดงเฟรมถัดไปหรือก่อนหน้า ไฟล์อื่นอยู่ที่เดิม */
    nudge: (path: string, dir: 1 | -1) => {
      change(path, (f) => nudged(f, dir));
      setKept((all) => ({ ...all, [keyOf(path)]: all[keyOf(path)] ?? null }));
    },
    /** เลื่อนเองแล้วแต่ยังไม่ได้จำ */
    loose: (f: CompareFile) => {
      const at = kept[keyOf(f.path)];
      return at !== undefined && at !== f.offset;
    },
    keeping,
    keep: async (f: CompareFile) => {
      setKeeping(f.path);
      try {
        await compareApi.keep(base, f.path, f.offset);
        setKept((all) => ({ ...all, [keyOf(f.path)]: f.offset }));
      } catch (e) {
        bad(e, "จำการจับคู่ไม่สำเร็จ");
      } finally {
        setKeeping("");
      }
    },
  };
}
export type Links = ReturnType<typeof useLinks>;
