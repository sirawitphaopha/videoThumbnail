/* คำขอเปิดคู่มือ encode ตรงหัวข้อ จากปุ่ม ⓘ และชื่อค่าในหน้าตั้งค่าละเอียด (แผน encode ชั้น 3.1) */
import { useSyncExternalStore } from "react";

/** book รหัสเล่ม เช่น x265 basics filters · key ชื่อค่าหรือรหัสกล่อง ⓘ · n กดหัวข้อเดิมซ้ำก็เลื่อนไปหา */
export type EncodeAsk = { book: string; key: string | null; n: number };

let ask: EncodeAsk | null = null;
const listeners = new Set<() => void>();
export function askEncodeGuide(book: string, key: string | null = null) {
  ask = { book, key, n: (ask?.n ?? 0) + 1 };
  listeners.forEach((l) => l());
}
export const useEncodeAsk = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => ask,
  );
