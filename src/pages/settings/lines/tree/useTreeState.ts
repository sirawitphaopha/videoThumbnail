/* ค่าที่หน้าผังไฟล์จำในเครื่อง ธีม การเรียง ชุดไฟล์ มุมมอง และกิ่งที่กางไว้ของแต่ละฝั่ง (BUGS ข้อ 1181) */
import { useState } from "react";
import type { Preset, Sort } from "./treeCalc";

export type Side = "a" | "b";
/** pair ดูคู่สองฝั่งเมื่อจอกว้างพอ · long ฝั่งเดียวเต็มความกว้าง */
export type Look = "pair" | "long";
type Saved = { theme: string; sort: Sort; preset: Preset; look: Look; open: Record<Side, string[]> };

const KEY = "files-tree";
/** สองฝั่งเปิดคนละกิ่งตั้งแต่แรก หน้าจอกับ Rust จะได้ดูคู่กันเลย */
const START: Saved = {
  theme: "app",
  sort: "name",
  preset: "all",
  look: "pair",
  open: { a: ["src", "src/pages"], b: ["src-tauri", "src-tauri/src"] },
};

function load(): Saved {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<Saved> | null;
    if (!s) return START;
    const list = (k: Side) =>
      Array.isArray(s.open?.[k]) ? s.open[k].filter((x) => typeof x === "string") : START.open[k];
    return {
      theme: typeof s.theme === "string" ? s.theme : START.theme,
      sort: s.sort === "lines" || s.sort === "born" ? s.sort : "name",
      preset: s.preset === "code" || s.preset === "live" ? s.preset : "all",
      look: s.look === "long" ? "long" : "pair",
      open: { a: list("a"), b: list("b") },
    };
  } catch {
    return START; // อ่านไม่ได้หรือค่าเพี้ยน ใช้ค่าตั้งต้น
  }
}

export function useTreeState() {
  const [s, setS] = useState<Saved>(load);
  const save = (n: Partial<Saved>) =>
    setS((was) => {
      const next = { ...was, ...n };
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        /* เก็บไม่ได้ ใช้ค่าในหน้าไปก่อน */
      }
      return next;
    });
  return { s, save, setOpen: (side: Side, list: string[]) => save({ open: { ...s.open, [side]: list } }) };
}
export type TreeState = ReturnType<typeof useTreeState>;
