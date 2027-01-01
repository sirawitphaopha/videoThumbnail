/* แท็กบนเวลาของหนังที่เปิดอยู่ กับรายการรวมทุกเรื่อง ใช้ก้อนเดียวกันทุกหน้า (BUGS ข้อ 1229 · แผนขั้น 2 ถึง 4)
   แก้ทีละทั้งก้อน (TagBody) เห็นบนจอทันที บันทึกตามหลัง · แก้รัวระหว่างบันทึกอยู่ รวมส่งครั้งเดียวเมื่อครั้งก่อนจบ
   บันทึกไม่ลงคืนค่าที่อยู่ในไฟล์ล่าสุด และบอกเหตุผลกลับไปทุกคำสั่งที่รออยู่ */
import { listen } from "@tauri-apps/api/event";
import { useMemo, useSyncExternalStore } from "react";
import { filmTagApi, inApp, type FilmTags, type TagBody, type TaggedFilm } from "./api";
import { keepSame } from "./keepSame";
import { usePageActive } from "./pageActive";

/** ok ลงไฟล์แล้ว · same ค่าเดิม ไม่ได้บันทึก · stale หน้าอื่นแก้ไปก่อน เปิดใหม่ให้แล้ว · failed คืนค่าเดิมให้แล้ว */
export type SaveEnd = { end: "ok" | "same" | "stale" } | { end: "failed"; why: unknown };
type Step = { label: string; body: TagBody };
type History = { undo: readonly Step[]; redo: readonly Step[] };

export type TagsView = {
  /** null คือยังไม่ได้คำตอบ */
  tags: FilmTags | null;
  /** อ่านไฟล์แท็กของเรื่องนี้ไม่ได้ แก้ไม่ได้จนกว่าจะอ่านได้ */
  broken: string | null;
  /** ใช้ฉบับสำรองที่เก่ากว่าอยู่ */
  aged: string | null;
  /** ถามไม่สำเร็จ */
  failed: unknown;
  saving: boolean;
  /** สิ่งที่จะย้อนหรือทำซ้ำ ไม่มีเป็น null */
  undo: string | null;
  redo: string | null;
};
type Api = Pick<typeof filmTagApi, "open" | "save">;

const LIMIT = 80;
const FRESH: History = { undo: [], redo: [] };
const bodyOf = ({ spans, pins, cuts, done }: FilmTags): TagBody => ({ spans, pins, cuts, done });
/** Rust โยนมาเป็นข้อความ แก้จากหน้าอื่นไปแล้วขึ้นต้นด้วย stale */
const isStale = (e: unknown) => /^(Error: )?stale\b/.test(String(e));

export function filmStore(path: string, movie: string | null, ask: Api = filmTagApi) {
  let view: TagsView = {
      tags: null,
      broken: null,
      aged: null,
      failed: null,
      saving: false,
      undo: null,
      redo: null,
    },
    /** ที่อยู่ในไฟล์ล่าสุด */
    base: FilmTags | null = null,
    past = FRESH,
    /** ประวัติตอนที่ลงไฟล์ล่าสุด บันทึกไม่ลงถอยมาที่นี่ */
    pastSaved = FRESH,
    opening: Promise<void> | null = null,
    again = false,
    waiting: ((r: SaveEnd) => void)[] = [];
  const subs = new Set<() => void>();
  const put = (next: Partial<TagsView>) => {
    view = {
      ...view,
      ...next,
      undo: past.undo.at(-1)?.label ?? null,
      redo: past.redo.at(-1)?.label ?? null,
    };
    subs.forEach((f) => f());
  };
  const forget = () => {
    past = pastSaved = FRESH;
  };

  const once = async () => {
    try {
      const got = await ask.open(path, movie);
      if (!got) throw new Error("ไม่ได้คำตอบจากโปรแกรม");
      // ระหว่างรอมีการแก้ คำตอบนี้เก่ากว่าของบนจอ · แก้ชนกันจริงตัวบันทึกได้ stale เอง
      if (view.saving || (base && got.tags.rev < base.rev)) return;
      // แก้จากหน้าอื่น ย้อนแล้วจะทับของหน้านั้น
      if (base && got.tags.rev !== base.rev) forget();
      base = keepSame(base, got.tags);
      put({ tags: base, broken: got.broken, aged: got.aged ?? null, failed: null });
    } catch (e) {
      put({ failed: e });
    }
  };
  /** จบเมื่อได้ชุดล่าสุด เปลี่ยนระหว่างรอถามอีกรอบในงานเดิม */
  const load = () => {
    again = !!opening;
    opening ??= (async () => {
      do {
        again = false;
        await once();
      } while (again && subs.size);
      opening = null;
    })();
    return opening;
  };

  /** ส่งจนของในไฟล์เท่ากับบนจอ */
  const pump = async () => {
    while (view.tags && base && view.tags !== base) {
      const sent = view.tags,
        sentPast = past,
        sentFor = waiting.length;
      try {
        const got = await ask.save(path, movie, base.rev, bodyOf(sent));
        base = got;
        pastSaved = sentPast;
        // แก้เพิ่มระหว่างรอ ของบนจอใหม่กว่า
        put({ tags: view.tags === sent ? got : { ...got, ...bodyOf(view.tags) } });
        waiting.splice(0, sentFor).forEach((f) => f({ end: "ok" }));
      } catch (e) {
        past = pastSaved;
        const stale = isStale(e);
        put({ tags: base, saving: false });
        const lost = waiting;
        waiting = [];
        if (stale) await load();
        return lost.forEach((f) => f(stale ? { end: "stale" } : { end: "failed", why: e }));
      }
    }
    put({ saving: false });
  };
  const send = (tags: FilmTags): Promise<SaveEnd> => {
    const done = new Promise<SaveEnd>((go) => waiting.push(go)),
      idle = !view.saving;
    put({ tags, saving: true });
    if (idle) void pump();
    return done;
  };

  /** รับก้อนปัจจุบันคืนก้อนใหม่ คืนก้อนเดิมคือไม่แก้ */
  const edit = async (label: string, change: (now: TagBody) => TagBody): Promise<SaveEnd> => {
    const { tags, broken } = view;
    if (!tags || broken) return { end: "failed", why: broken ?? "ยังเปิดข้อมูลของเรื่องนี้ไม่เสร็จ" };
    const was = bodyOf(tags),
      next = change(was);
    if (next === was) return { end: "same" };
    past = { undo: [...past.undo, { label, body: was }].slice(-LIMIT), redo: [] };
    return send({ ...tags, ...next });
  };
  const back = async (from: "undo" | "redo"): Promise<SaveEnd> => {
    const to = from === "undo" ? "redo" : "undo",
      step = past[from].at(-1);
    if (!step || !view.tags) return { end: "same" };
    past = {
      ...past,
      [from]: past[from].slice(0, -1),
      [to]: [...past[to], { label: step.label, body: bodyOf(view.tags) }],
    } as History;
    return send({ ...view.tags, ...step.body });
  };

  return {
    now: () => view,
    sub(f: () => void) {
      subs.add(f);
      listenOnce();
      void load();
      return () => {
        subs.delete(f);
      };
    },
    refresh: () => {
      if (subs.size && !view.saving) void load();
    },
    load,
    edit,
    undo: () => back("undo"),
    redo: () => back("redo"),
  };
}
export type FilmStore = ReturnType<typeof filmStore>;

const STORES = new Map<string, FilmStore>();
function shared(path: string, movie: string | null) {
  const key = path.toLowerCase(),
    store = STORES.get(key) ?? filmStore(path, movie);
  STORES.set(key, store);
  return store;
}

/* ---------- รายการรวมทุกเรื่อง ---------- */

/** films null คือยังไม่ได้คำตอบ */
export type AllView = { films: TaggedFilm[] | null; failed: unknown; lost: string | null };
let all: AllView = { films: null, failed: null, lost: null },
  asking = false,
  askAgain = false;
const allSubs = new Set<() => void>();
async function loadAll() {
  askAgain = asking;
  if (asking) return;
  asking = true;
  do {
    askAgain = false;
    try {
      const got = (await filmTagApi.all()) ?? { films: [], lost: null },
        old = new Map(all.films?.map((f) => [f.key, f]));
      const films = got.films.map((f) => keepSame(old.get(f.key), f));
      all = { films: keepSame(all.films, films), failed: null, lost: got.lost };
    } catch (e) {
      all = { ...all, failed: e };
    }
    allSubs.forEach((f) => f());
  } while (askAgain && allSubs.size);
  asking = false;
}
const subAll = (f: () => void) => {
  allSubs.add(f);
  listenOnce();
  void loadAll();
  return () => {
    allSubs.delete(f);
  };
};

/** เรื่องนี้ในรายการล่าสุด ใช้ตอนกดปุ่ม ไม่ได้ใช้ตอนวาด */
export const taggedFilm = (key: string) => all.films?.find((f) => f.key === key) ?? null;

let listening = false;
function listenOnce() {
  if (listening || !inApp) return;
  listening = true;
  void listen("filmtags", () => {
    STORES.forEach((s) => s.refresh());
    if (allSubs.size) void loadAll();
  });
}

const quiet = () => () => {};
/** หน้าที่ซ่อนอยู่ไม่ถามใหม่ เปิดกลับมาจึงถาม */
export function useFilmTags(path: string, movie: string | null) {
  const store = useMemo(() => shared(path, movie), [path, movie]),
    view = useSyncExternalStore(usePageActive() && path ? store.sub : quiet, store.now);
  return { ...view, edit: store.edit, undoLast: store.undo, redoLast: store.redo, reload: store.load };
}
export type FilmTagSet = ReturnType<typeof useFilmTags>;

export function useTaggedFilms() {
  const view = useSyncExternalStore(usePageActive() ? subAll : quiet, () => all);
  return { ...view, reload: loadAll };
}
