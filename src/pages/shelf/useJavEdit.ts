/* ค่าที่กรอกกับคำสั่งของหน้าต่างแก้ข้อมูลหนังผู้ใหญ่ (แยกจาก JavParts.tsx BUGS ข้อ 856) */
import { useEffect, useRef, useState } from "react";
import { useToast } from "../../components/Toasts";
import { javApi, type JavMeta, type Movie } from "../../lib/api";
import { useJavMeta } from "../../lib/javMeta";
import { isRoman } from "../../lib/roman";
import type { RefetchField } from "./JavRefetchFields";

/** ค่าที่พิมพ์อยู่ในช่อง ทุกช่องเป็นข้อความ นักแสดงกับแท็กคั่นด้วยจุลภาค */
const EMPTY = {
  code: "",
  date: "",
  titleOrig: "",
  titleEn: "",
  studio: "",
  series: "",
  director: "",
  acts: "",
  tags: "",
  runtime: "",
  rating: "",
  plot: "",
  cover: "",
};
export type Form = typeof EMPTY;
const formOf = (x: JavMeta): Form => ({
  code: x.code ?? "",
  date: x.releaseDate ?? "",
  titleOrig: x.titleOrig ?? "",
  titleEn: x.titleEn ?? "",
  studio: x.studio ?? "",
  series: x.series ?? "",
  director: x.director ?? "",
  acts: (x.actresses ?? []).map((a) => a.romaji || a.name || a.kanji).join(", "),
  tags: (x.tags ?? []).join(", "),
  runtime: x.runtime ?? "",
  rating: x.rating ?? "",
  plot: x.plot ?? "",
  cover: x.coverUrl ?? "",
});

/** ช่องที่ลบทีละช่องได้ · form คือช่องกรอกที่ต้องล้างตาม ป้ายไม่มีช่องกรอก */
export const DEL_FIELDS = [
  { k: "code", label: "รหัสหนัง", form: "code" },
  { k: "titleOrig", label: "ชื่อเรื่องต้นฉบับ", form: "titleOrig" },
  { k: "titleEn", label: "ชื่อเรื่องภาษาอังกฤษ", form: "titleEn" },
  { k: "releaseDate", label: "วันวางขาย", form: "date" },
  { k: "studio", label: "ค่าย", form: "studio" },
  { k: "label", label: "ป้าย", form: null },
  { k: "series", label: "ซีรีส์", form: "series" },
  { k: "director", label: "ผู้กำกับ", form: "director" },
  { k: "actresses", label: "นักแสดง", form: "acts" },
  { k: "tags", label: "แท็ก", form: "tags" },
  { k: "coverUrl", label: "ลิงก์ปก", form: "cover" },
  { k: "runtime", label: "ความยาว", form: "runtime" },
  { k: "rating", label: "คะแนน", form: "rating" },
  { k: "plot", label: "เรื่องย่อ", form: "plot" },
] as const;
type DelField = (typeof DEL_FIELDS)[number]["k"];
/** ช่องที่ดึงทับจากเว็บ ตรงกับช่องกรอกไหน */
const FROM_WEB: Record<RefetchField, (keyof Form)[]> = {
  title: ["titleOrig", "titleEn"],
  date: ["date"],
  studio: ["studio"],
  series: ["series"],
  director: ["director"],
  actresses: ["acts"],
  tags: ["tags"],
  runtime: ["runtime"],
  rating: ["rating"],
  plot: ["plot"],
  cover: ["cover"],
};

export type JavEditProps = { open: boolean; onClose: () => void; m: Movie; meta?: JavMeta };
export function useJavEdit(p: JavEditProps) {
  const { map, save, remove, importNfo } = useJavMeta();
  const toast = useToast();
  const [f, setF] = useState<Form>(EMPTY);
  const put = (k: keyof Form) => (v: string) => setF((cur) => ({ ...cur, [k]: v }));
  const [askDel, setAskDel] = useState(false);
  const [delPick, setDelPick] = useState<DelField[]>([]);
  // นักแสดงที่ดึงทับมา เก็บข้อมูลเต็ม (ชื่อสองภาษา รูป) ไว้ใช้ตอนบันทึก (BUGS ข้อ 518.2)
  const [gotActs, setGotActs] = useState<JavMeta["actresses"]>([]);
  const [busy, setBusy] = useState(false);

  /** ลบบางช่องแล้วข้อมูลเปลี่ยน ไม่เติมฟอร์มใหม่ทั้งชุด ช่องอื่นที่พิมพ์ค้างไว้จะหาย (BUGS ข้อ 709) */
  const keepTyped = useRef(false);
  useEffect(() => {
    if (!p.open) return;
    if (keepTyped.current) {
      keepTyped.current = false;
      return;
    }
    setF(p.meta ? formOf(p.meta) : EMPTY);
    setGotActs([]);
  }, [p.open, p.meta]);

  // ดึงทับเฉพาะช่องที่เลือก ช่องที่ได้ค่าว่างจากเว็บไม่ล้างของเดิม (BUGS ข้อ 518.2)
  const applyGot = (g: JavMeta, fields: RefetchField[]) => {
    const now = formOf(g);
    const keys = fields.flatMap((x) => FROM_WEB[x]).filter((k) => now[k]);
    setF((cur) => ({ ...cur, ...Object.fromEntries(keys.map((k) => [k, now[k]])) }));
    if (fields.includes("actresses") && g.actresses.length) setGotActs(g.actresses);
  };

  const parseFromName = async () => {
    try {
      const r = await javApi.parseCode(p.m.name + "." + p.m.ext);
      if (r.code) {
        put("code")(r.code);
        toast({ kind: "ok", title: "แกะรหัสได้", detail: r.code });
      } else {
        toast({ kind: "info", title: "แกะรหัสจากชื่อไฟล์ไม่เจอ", detail: p.m.name });
      }
    } catch (e) {
      toast({ kind: "bad", title: "แกะรหัสไม่ได้", detail: String(e) });
    }
  };

  const readNfo = async () => {
    setBusy(true);
    try {
      const got = await importNfo(p.m.id, p.m.path);
      if (got) {
        toast({ kind: "ok", title: "อ่านข้อมูลจาก .nfo แล้ว" });
        p.onClose();
      } else {
        toast({ kind: "info", title: "ไม่พบไฟล์ .nfo ข้างไฟล์หนัง" });
      }
    } catch (e) {
      toast({ kind: "bad", title: "อ่าน .nfo ไม่สำเร็จ", detail: String(e) });
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    setBusy(true);
    try {
      // คนที่มีอยู่แล้วเก็บข้อมูลเดิมไว้ (ชื่อสองภาษา ชื่ออื่น รูปนักแสดง) ไม่ล้างทิ้งตอนบันทึก (AUDIT-2026-12-12 ข้อ 70)
      const old = [...gotActs, ...(p.meta?.actresses ?? [])];
      const actresses = f.acts
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .map(
          (name) =>
            old.find((a) => [a.romaji, a.name, a.kanji].includes(name)) ?? {
              name,
              romaji: isRoman(name) ? name : "",
              kanji: isRoman(name) ? "" : name,
              aliases: [],
            },
        );
      const tagList = f.tags
        .split(",")
        .map((s) => s.trim().replace(/^#/, ""))
        .filter(Boolean);
      await save({
        ...p.meta,
        movieId: p.m.id,
        code: f.code.trim().toUpperCase(),
        titleOrig: f.titleOrig.trim(),
        titleEn: f.titleEn.trim(),
        releaseDate: f.date.trim(),
        studio: f.studio.trim(),
        label: p.meta?.label ?? "",
        series: f.series.trim(),
        director: f.director.trim(),
        actresses,
        tags: tagList,
        coverUrl: f.cover,
        source: "manual",
        updatedAt: new Date().toISOString(),
        runtime: f.runtime.replace(/\D/g, ""),
        rating: f.rating.trim(),
        plot: f.plot.trim(),
      });
      toast({ kind: "ok", title: "บันทึกข้อมูลแล้ว", detail: f.code.trim().toUpperCase() || p.m.name });
      p.onClose();
    } catch (e) {
      toast({ kind: "bad", title: "บันทึกไม่สำเร็จ", detail: String(e) });
    } finally {
      setBusy(false);
    }
  };

  const removeMeta = async () => {
    setAskDel(false);
    setBusy(true);
    try {
      const ok = await remove(p.m.id);
      if (ok) {
        toast({ kind: "ok", title: "ลบข้อมูลแล้ว", detail: p.m.name });
        p.onClose();
      } else {
        toast({ kind: "info", title: "ไม่มีข้อมูลให้ลบ" });
      }
    } catch (e) {
      toast({ kind: "bad", title: "ลบข้อมูลไม่สำเร็จ", detail: String(e) });
    } finally {
      setBusy(false);
    }
  };

  const clearFields = async () => {
    const cur = map[p.m.id] ?? p.meta;
    if (!cur || delPick.length === 0) return;
    setAskDel(false);
    setBusy(true);
    try {
      const next: JavMeta = {
        ...cur,
        ...Object.fromEntries(delPick.map((k) => [k, k === "actresses" || k === "tags" ? [] : ""])),
        updatedAt: new Date().toISOString(),
      };
      const typed = DEL_FIELDS.flatMap((x) => (delPick.includes(x.k) && x.form ? [[x.form, ""]] : []));
      setF((was) => ({ ...was, ...Object.fromEntries(typed) }));
      keepTyped.current = true;
      await save(next);
      toast({ kind: "ok", title: "ลบข้อมูลที่เลือกแล้ว", detail: `${delPick.length} ช่อง` });
    } catch (e) {
      keepTyped.current = false;
      toast({ kind: "bad", title: "ลบข้อมูลไม่สำเร็จ", detail: String(e) });
    } finally {
      setBusy(false);
    }
  };
  return {
    p,
    f,
    put,
    busy,
    askDel,
    setAskDel,
    delPick,
    setDelPick,
    applyGot,
    parseFromName,
    readNfo,
    submit,
    removeMeta,
    clearFields,
  };
}
export type JavEditCtx = ReturnType<typeof useJavEdit>;
