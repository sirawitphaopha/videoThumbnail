/* พาไปถึงช่อง จากช่องค้นหา จากคำสั่งด้านล่าง หรือจากเหตุที่กดใช้ไม่ได้ (BUGS ข้อ 1075 · รายงานข้อ 15.2.1 15.2.2)
   พิมพ์แล้วไปแถวแรกที่ตรงทันที แป้นยังอยู่ในช่องค้นหา Enter ไปแถวถัดไป · ช่องอยู่แท็บที่ซ่อนอยู่ เปิด Show Advanced Settings ให้ */
import { useMemo, useState } from "react";
import type { AdvField, AdvRow } from "../../../lib/encode/advFields";
import { findFields } from "../../../lib/encode/advFind";
import type { FieldTab } from "../../../lib/encode/fields";

export const TABS: FieldTab[] = ["main", "frame", "rate", "analysis", "misc"];
/** ชื่อกลางที่คำสั่งใช้เรียกช่อง ตรงกับ bind ของช่องนั้น */
const COMMON: Record<string, string> = {
  crf: "rate.crf",
  bitrate: "rate.kbps",
  passes: "rate.passes",
  bits: "bits",
  chroma: "chroma",
};
/** n เปลี่ยนทุกครั้งที่สั่ง กดชิ้นเดิมซ้ำจึงพาไปอีก · focus วางแป้นในช่องนั้นด้วย */
export type Lit = { name: string; n: number; focus: boolean };

const KEY = "ms.encodeAdvFull";
const savedFull = () => {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
};

export function useAdvFind(rows: AdvRow[]) {
  const [tab, setTabNow] = useState<FieldTab>("main"),
    [full, setFullNow] = useState(savedFull),
    [only, setOnly] = useState(false),
    [query, setQuery] = useState(""),
    [at, setAt] = useState(0),
    [lit, setLit] = useState<Lit | null>(null);
  const { fields, found } = useMemo(() => {
    const fields = rows.map((r) => r.field);
    return { fields, found: findFields(fields, query) };
  }, [rows, query]);

  /** ชื่อค่า หรือชื่อกลางที่คำสั่งใช้ */
  const fieldOf = (name: string) => {
    const bind = COMMON[name];
    return fields.find((x) => (bind ? x.bind === bind : x.name === name));
  };
  const setFull = (on: boolean) => {
    setFullNow(on);
    if (!on) setTabNow("main");
    try {
      localStorage.setItem(KEY, on ? "1" : "0");
    } catch {
      /* จำไม่ได้ก็ใช้ค่านี้ไปก่อนจนปิดโปรแกรม */
    }
  };
  const go = (f: AdvField, focus: boolean) => {
    if (f.tab !== "main" && !full) setFull(true);
    setTabNow(f.tab);
    setOnly(false);
    setLit((l) => ({ name: f.name, n: (l?.n ?? 0) + 1, focus }));
  };
  return {
    tab,
    full,
    only,
    setOnly,
    query,
    lit,
    /** คำที่ใช้ค้นจริงเมื่อลืมสลับแป้น */
    swapped: found.used !== query.trim() ? found.used : "",
    hits: found.hits.length,
    at: Math.min(at, Math.max(0, found.hits.length - 1)),
    setFull,
    setTab: (t: FieldTab) => {
      setTabNow(t);
      setLit(null);
    },
    search: (text: string) => {
      setQuery(text);
      setAt(0);
      const first = findFields(fields, text).hits[0];
      if (first) go(first, false);
      else setLit(null);
    },
    step: (by: number) => {
      const n = found.hits.length;
      if (!n) return;
      const next = (at + by + n) % n;
      setAt(next);
      go(found.hits[next]!, false);
    },
    fieldOf,
    goto: (name: string) => {
      const f = fieldOf(name);
      if (f) go(f, true);
    },
  };
}
export type AdvFind = ReturnType<typeof useAdvFind>;
