/* ของที่ถาม Rust ครั้งเดียวแล้วใช้ทั้งหน้า ตารางตัวเข้ารหัส ชุดของฉัน ไดรฟ์ และค่าที่ใช้กับทั้งคิว (BUGS ข้อ 1069) */
import { useSyncExternalStore } from "react";
import { myPresetApi, vencodeApi, vencQueueApi, type EncodeDrive, type EncodeTable, type MyPreset } from "../api";
import { withExe } from "./exeDefault";
import { loadBase, saveBase, type Chosen } from "./presets";

type Got<T> = { data: T | null; error: string | null };

/** ที่เก็บของหนึ่งอย่าง ถามครั้งแรกตอนมีคนใช้ · อ่านไม่ได้ต้องต่างจากไม่มีข้อมูล จึงแยกช่อง error */
function resource<T>(ask: () => Promise<T>) {
  let state: Got<T> = { data: null, error: null },
    asked = false;
  const subs = new Set<() => void>();
  const put = (s: Got<T>) => {
    state = s;
    subs.forEach((f) => f());
  };
  const refresh = async () => {
    asked = true;
    try {
      put({ data: await ask(), error: null });
    } catch (e) {
      put({ data: state.data, error: String(e) });
    }
  };
  const sub = (cb: () => void) => {
    subs.add(cb);
    if (!asked) void refresh();
    return () => {
      subs.delete(cb);
    };
  };
  return { use: () => useSyncExternalStore(sub, () => state), refresh };
}

export const encodeTable = resource<EncodeTable>(vencodeApi.codecs);
export const myPresets = resource<MyPreset[]>(async () => (await myPresetApi.list()) ?? []);
export const encodeDrives = resource<EncodeDrive[]>(async () => (await vencQueueApi.drives()) ?? []);

/** ไดรฟ์ที่โฟลเดอร์นี้อยู่ ที่อยู่ในไดรฟ์ที่ผูกไว้เป็นโฟลเดอร์ใช้ตัวที่ยาวที่สุด */
export const driveOf = (dir: string, drives: EncodeDrive[] | null): EncodeDrive | undefined =>
  drives
    ?.filter((d) => dir.toLowerCase().startsWith(d.root.toLowerCase()))
    .sort((a, b) => b.root.length - a.root.length)[0];

/* ---------- ค่าที่ใช้กับทั้งคิวและไฟล์ที่เพิ่มใหม่ ---------- */
let base: Chosen = loadBase();
const baseSubs = new Set<() => void>();
export function setBase(c: Chosen) {
  base = c;
  saveBase(c);
  baseSubs.forEach((f) => f());
}
/** ที่จดไว้ไม่ได้บอกว่าเข้ารหัสด้วยตัวไหน ได้ตัวตั้งต้นของตอนนี้ */
const resolved = (c: Chosen): Chosen => {
  const spec = withExe(c.spec);
  return spec === c.spec ? c : { ...c, spec };
};
export const baseNow = () => resolved(base);
export const useBase = () =>
  resolved(
    useSyncExternalStore(
      (cb) => {
        baseSubs.add(cb);
        return () => {
          baseSubs.delete(cb);
        };
      },
      () => base,
    ),
  );
