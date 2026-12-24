/* ชุดที่กำลังเทียบ ไฟล์ ต้นฉบับ เฟรม และเฟรมที่ดูอยู่ (แผน encode ชั้น 4.1)
   ทุกอย่างที่ขึ้นกับต้นฉบับอยู่ก้อนเดียว (Doc) เปลี่ยนต้นฉบับแล้วเวลากับ offset เปลี่ยนพร้อมกัน ไม่มีจังหวะที่ขัดกันเอง
   เปิดชุดใหม่ระหว่างรอคำตอบของชุดเก่าได้ คำตอบเก่าทิ้งตามเลขรอบ (turn) */
import { useEffect, useRef, useState } from "react";
import { useToast } from "../../components/Toasts";
import { compareApi, type CompareFile, type ComparePick, type CompareSet } from "../../lib/api/compare";
import { bestOf, indexAt, MOST_FILES, rebased, setText, withFrames, type Frame } from "../../lib/compare/timing";
import { useLibrary } from "../../lib/library";
import { problemOf } from "../encode/problem";
import type { CompareReq } from "./ComparePage";
import { likesOf, withMade } from "./findFiles";

/** มืด 4 สว่าง 3 เคลื่อนไหวเร็ว 3 กับหัวใจทุกเฟรม (รายงานข้อ 18.7.1) */
const PICKS = { dark: 4, bright: 3, fast: 3 };

/** at เวลาในต้นฉบับของเฟรมที่ดูอยู่ · on ไฟล์ที่ดูอยู่ · fixed ต้นฉบับมีคนเลือกแล้ว ไม่เดาใหม่ตอนเพิ่มไฟล์ */
export type Doc = Omit<CompareSet, "frames"> & { frames: Frame[]; at: number | null; on: string; fixed: boolean };
const BLANK: Doc = { id: "", name: "", made: 0, base: "", files: [], frames: [], at: null, on: "", fixed: false };

export const setOf = ({ id, name, made, base, files, frames }: Doc): CompareSet => ({
  id,
  name,
  made,
  base,
  files,
  frames: frames.map((f) => f.at),
});
const baseOf = (d: Doc) => d.files.find((f) => f.path === d.base);
const fpsOf = (d: Doc) => baseOf(d)?.facts.fps ?? 0;

/** เวลาทุกค่าของชุดย้ายไปนับจากต้นฉบับใหม่ */
function moved(d: Doc, to: string): Doc {
  const { files, by } = rebased(d.files, d.base, to);
  return {
    ...d,
    base: to,
    files,
    frames: d.frames.map((f) => ({ ...f, at: f.at - by })).filter((f) => f.at >= 0),
    at: d.at === null ? null : Math.max(0, d.at - by),
  };
}

export function useCompare(req: CompareReq | null, onConsumed: () => void) {
  const toast = useToast(),
    { movies } = useLibrary(),
    [doc, setDoc] = useState(BLANK),
    [opening, setOpening] = useState(false),
    /** กำลังเลือกเฟรม หรือเลือกไม่สำเร็จเพราะอะไร */
    [picking, setPicking] = useState<"" | "busy" | { why: string }>(""),
    [savedText, setSavedText] = useState(""),
    turn = useRef(0),
    /** ค่าล่าสุด ใช้หลังรอคำตอบเท่านั้น */
    now = useRef(doc);
  useEffect(() => {
    now.current = doc;
  });
  const bad = (e: unknown, title: string) => {
    const p = problemOf(e, title);
    toast({ kind: "bad", title: p.title, detail: p.detail.join(" · "), key: title });
  };
  const tellNotes = (notes: string[]) => {
    if (notes.length) toast({ kind: "warn", title: "บางไฟล์เปิดไม่ได้", detail: notes.join(" · "), key: "cmp-notes" });
  };

  const pick = async (base: string): Promise<void> => {
    const mine = turn.current;
    setPicking("busy");
    let why = "",
      got: ComparePick[] = [];
    try {
      const likes = await likesOf(movies.find((m) => m.path === base));
      got = await compareApi.pick(base, { ...PICKS, likes });
    } catch (e) {
      const p = problemOf(e, "");
      why = p.title || p.detail.join(" ");
    }
    if (turn.current !== mine) return;
    // เปลี่ยนต้นฉบับระหว่างรอ เวลาที่ได้มาเป็นของไฟล์เดิม · เอาออกหมดแล้วไม่มีอะไรให้เลือก
    const { base: newer } = now.current;
    if (newer !== base) return newer ? pick(newer) : setPicking("");
    setPicking(why && { why });
    setDoc((d) => {
      const frames = withFrames(got, d.frames, fpsOf(d));
      return { ...d, frames, at: d.at ?? frames[0]?.at ?? 0 };
    });
  };

  const open = async ({ files: asked, at, on, frames }: CompareReq) => {
    const mine = ++turn.current;
    setOpening(true);
    setPicking("");
    setSavedText("");
    setDoc(BLANK);
    try {
      const paths = await withMade(asked.map((f) => f.path)),
        got = await compareApi.open(paths.slice(0, MOST_FILES));
      if (turn.current !== mine) return;
      tellNotes(got.notes);
      const [first] = got.files;
      if (!first) return;
      // หน้าที่ส่งคู่มารู้อยู่แล้วว่าไฟล์แรกคือต้นฉบับ
      const known = paths.length > 1 && first.path === paths[0],
        base = known ? first.path : got.base,
        seen = got.files.some((f) => f.path === on) ? on! : first.path,
        fresh: Doc = { ...BLANK, base: got.base, files: got.files, on: seen, fixed: known },
        d = moved(fresh, base),
        own: Frame[] = frames ?? (at === undefined ? [] : [{ at, why: "own" }]);
      now.current = { ...d, frames: own, at: at ?? null };
      setDoc(now.current);
      if (!frames) void pick(base);
    } catch (e) {
      if (turn.current === mine) bad(e, "เปิดไฟล์ไม่สำเร็จ");
    } finally {
      if (turn.current === mine) setOpening(false);
    }
  };
  const latest = useRef(open),
    taken = useRef<CompareReq | null>(null);
  useEffect(() => {
    latest.current = open;
  });
  useEffect(() => {
    if (!req || taken.current === req) return;
    taken.current = req;
    void latest.current(req);
    onConsumed();
  }, [req]); // eslint-disable-line react-hooks/exhaustive-deps

  const add = async (paths: string[]) => {
    const had = new Set(doc.files.map((f) => f.path)),
      fresh = [...new Set(paths)].filter((p) => !had.has(p)),
      room = MOST_FILES - had.size;
    if (!fresh.length) return;
    if (fresh.length > room)
      toast({ kind: "warn", title: `เทียบได้ครั้งละไม่เกิน ${MOST_FILES} ไฟล์`, key: "cmp-full", ms: 4000 });
    if (!room) return;
    if (!had.size) return open({ files: fresh.map((path) => ({ path })) });
    const mine = turn.current;
    try {
      const got = await compareApi.open([...had, ...fresh.slice(0, room)]);
      if (turn.current !== mine) return;
      tellNotes(got.notes);
      setDoc((d) => {
        const known = new Set(d.files.map((f) => f.path)),
          more = rebased(got.files, got.base, d.base).files.filter((f) => !known.has(f.path)),
          next = { ...d, files: [...d.files, ...more].slice(0, MOST_FILES) };
        return d.fixed ? next : moved(next, got.base);
      });
    } catch (e) {
      bad(e, "เพิ่มไฟล์ไม่สำเร็จ");
    }
  };
  const remove = (path: string) =>
    setDoc((d) => {
      const rest = d.files.filter((f) => f.path !== path),
        next = bestOf(rest);
      if (!next) return BLANK;
      const kept = d.base === path ? moved(d, next.path) : d;
      return {
        ...kept,
        files: kept.files.filter((f) => f.path !== path),
        on: kept.on === path ? kept.base : kept.on,
      };
    });
  const change = (path: string, how: (f: CompareFile) => CompareFile) =>
    setDoc((d) => ({ ...d, files: d.files.map((f) => (f.path === path ? how(f) : f)) }));

  const save = async (name: string) => {
    const mine = turn.current,
      sent = { ...setOf(doc), name, made: doc.made || Date.now() };
    try {
      const got = await compareApi.saveSet(sent);
      if (turn.current === mine) {
        setDoc((d) => ({ ...d, id: got.id, name: got.name, made: got.made }));
        setSavedText(setText(sent));
      }
      toast({ kind: "ok", title: `บันทึกชุด ${name} แล้ว` });
    } catch (e) {
      bad(e, "บันทึกชุดไม่สำเร็จ");
    }
  };
  /** เปิดชุดที่บันทึกไว้ ทุกค่ามากับชุด ไม่ต้องหาเฟรมใหม่ */
  const load = (set: CompareSet) => {
    turn.current++;
    setOpening(false);
    setPicking("");
    setSavedText(setText(set));
    setDoc({
      ...set,
      frames: set.frames.map((at) => ({ at, why: "" })),
      at: set.frames[0] ?? 0,
      on: set.files[0]?.path ?? "",
      fixed: true,
    });
  };

  const fps = fpsOf(doc);
  return {
    doc,
    fps,
    // คำสั่งจากหน้าอื่นเพิ่งมา ยังไม่ได้เริ่มเปิด หน้าว่างต้องไม่แวบขึ้นมา
    opening: opening || !!req,
    picking,
    base: baseOf(doc),
    /** ลำดับของเฟรมที่ดูอยู่ในรายการ ไม่อยู่ในรายการได้ -1 */
    index: doc.at === null ? -1 : indexAt(doc.frames, doc.at, fps),
    /** บันทึกแล้วและยังไม่ได้แก้อะไรต่อ */
    saved: !!doc.id && savedText === setText(setOf(doc)),
    bad,
    change,
    /** ผลจับคู่กับต้นฉบับ from · ระหว่างรอเปลี่ยนต้นฉบับหรือเลื่อนเองไปแล้ว ไม่ใช้ผลนี้ */
    linked: (from: string, path: string, { offset, sure }: Pick<CompareFile, "offset" | "sure">) =>
      setDoc((d) =>
        d.base !== from
          ? d
          : { ...d, files: d.files.map((f) => (f.path === path && f.sure === "none" ? { ...f, offset, sure } : f)) },
      ),
    add,
    remove,
    save,
    load,
    pickAgain: () => void pick(doc.base),
    show: (path: string) => setDoc((d) => ({ ...d, on: path })),
    go: (at: number) => setDoc((d) => ({ ...d, at: Math.max(0, at) })),
    setBase: (path: string) => setDoc((d) => ({ ...moved(d, path), fixed: true })),
    addFrame: (at: number) =>
      setDoc((d) => ({ ...d, at, frames: withFrames(d.frames, [{ at, why: "own" }], fpsOf(d)) })),
    dropFrame: (frame: Frame) => setDoc((d) => ({ ...d, frames: d.frames.filter((f) => f !== frame) })),
  };
}
export type Compare = ReturnType<typeof useCompare>;
