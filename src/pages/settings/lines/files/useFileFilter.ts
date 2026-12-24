/* ตัวกรองของหน้าจำนวนไฟล์ จำในเครื่องแยกจากหน้าบรรทัดโค้ด (BUGS ข้อ 1178)
   ชุดสำเร็จรูป ทั้งหมด เฉพาะ Code ใช้งานจริง ใช้คู่กับติ๊กทีละชนิดของมุมที่ดู แต่ละมุมจำที่ติ๊กของตัวเอง */
import { useState } from "react";
import type { FileFilter, Metric, Preset } from "./fileCalc";
import type { View } from "./fileKinds";

const KEY = "files-filter2";
const START: FileFilter = { preset: "all", view: "role", metric: "files", off: { role: [], lang: [], ext: [] } };

function load(): FileFilter {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<FileFilter> | null;
    if (!s) return START;
    const off = (v: View) => (Array.isArray(s.off?.[v]) ? s.off[v].filter((x) => typeof x === "string") : []);
    return {
      preset: s.preset === "code" || s.preset === "live" ? s.preset : "all",
      view: s.view === "lang" || s.view === "ext" ? s.view : "role",
      metric: s.metric === "size" || s.metric === "ratio" ? s.metric : "files",
      off: { role: off("role"), lang: off("lang"), ext: off("ext") },
    };
  } catch {
    return START; // อ่านไม่ได้หรือค่าเพี้ยน ใช้ค่าตั้งต้น
  }
}

export function useFileFilter() {
  const [f, setF] = useState<FileFilter>(load);
  const save = (n: Partial<FileFilter>) => {
    const next = { ...f, ...n };
    setF(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* เก็บไม่ได้ ใช้ค่าในหน้าไปก่อน */
    }
  };
  const setOff = (ids: string[]) => save({ off: { ...f.off, [f.view]: ids } });
  const hidden = f.off[f.view];
  return {
    f,
    setPreset: (preset: Preset) => save({ preset }),
    setView: (view: View) => save({ view }),
    setMetric: (metric: Metric) => save({ metric }),
    /** เอาออกทั้งชุด หรือใส่กลับทั้งชุดเมื่อไม่เหลืออยู่ในกราฟแล้ว */
    toggle: (ids: string[]) =>
      setOff(
        ids.every((id) => hidden.includes(id))
          ? hidden.filter((x) => !ids.includes(x))
          : [...new Set([...hidden, ...ids])],
      ),
    showAll: () => setOff([]),
    hide: setOff,
    reset: () => save({ preset: "all", metric: "files", off: START.off }),
  };
}
export type FileFilterState = ReturnType<typeof useFileFilter>;
