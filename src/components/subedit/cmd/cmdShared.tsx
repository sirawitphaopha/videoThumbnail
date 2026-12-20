/* ของใช้ร่วมของหน้าต่างคำสั่งในหน้าแก้ซับ แถวชื่อซ้ายช่องขวา สวิตช์ บรรทัดบอกผล จำค่าที่ตั้งล่าสุด
   แยกจาก CmdDialogs.tsx ตอนแบ่งไฟล์ (BUGS ข้อ 841) เนื้อโค้ดเดิม */
import { useEffect, type RefObject, useState } from "react";
import type { Tip } from "../../../lib/codecAdv";
import type { Field } from "../../../lib/subCmds";
import InfoTip from "../../InfoTip";
import { Switch } from "../../ui";

/** ช่องของบรรทัดที่เลือกค้นได้ ใช้ทั้งเลือกบรรทัดและค้นแทนที่ */
export const FIELDS: { value: Field; label: string }[] = [
  { value: "text", label: "ข้อความ" },
  { value: "style", label: "สไตล์" },
  { value: "actor", label: "ตัวละคร" },
  { value: "effect", label: "เอฟเฟกต์" },
];

export const load = <T,>(k: string, def: T): T => {
  try {
    const v = JSON.parse(localStorage.getItem(k) ?? "null");
    return v && typeof v === "object" ? { ...def, ...v } : def;
  } catch {
    return def;
  }
};
export const save = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* ไม่มีที่เก็บก็ใช้ได้รอบนี้ */
  }
};
export const num = (s: string) => (/^-?\d+$/.test(s.trim()) ? parseInt(s, 10) : null);

/** แถวในหน้าต่าง ชื่อซ้ายช่องขวา */
export const Row = (p: { label: string; tip?: Tip; children: React.ReactNode }) => (
  <div className="se-drow">
    <span className="se-dlbl">
      {p.label}
      {p.tip && <InfoTip title={p.label} tip={p.tip} />}
    </span>
    {p.children}
  </div>
);
export const Sw = (p: { on: boolean; set: (v: boolean) => void; label: string; data?: string }) => (
  <span className="se-dsw2" data-sw={p.data}>
    <Switch on={p.on} onChange={p.set} label={p.label} />
    {p.label}
  </span>
);
/** ตั้งค่าใหม่ทุกครั้งที่หน้าต่างเปิด ทำในรอบวาดเดียวกัน เปิดมาเห็นค่าที่จำไว้เลย ไม่เห็นค่าเก่าแวบหนึ่ง (BUGS ข้อ 841) */
export function useOnOpen(open: boolean, reset: () => void) {
  const [was, setWas] = useState(false);
  if (open === was) return;
  setWas(open);
  if (open) reset();
}

/** เปิดหน้าต่างแล้วเคอร์เซอร์อยู่ในช่องแรกที่ต้องพิมพ์ ไม่ใช่ที่ปุ่ม ⓘ · หน้าต่างโฟกัสปุ่มแรกหลังลูก จึงรอหนึ่งจังหวะ */
export function useFocusOpen(open: boolean, ref: RefObject<HTMLInputElement | null>) {
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => {
      ref.current?.focus();
      ref.current?.select();
    }, 0);
    return () => clearTimeout(t);
  }, [open, ref]);
}
export const Status = (p: { msg: string | null; bad?: boolean }) =>
  p.msg ? (
    <div className={"small se-dlgmsg" + (p.bad ? " bad" : "")} role={p.bad ? "alert" : "status"} data-dlgmsg>
      {p.msg}
    </div>
  ) : null;
