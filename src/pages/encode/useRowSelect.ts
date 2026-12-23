/* เลือกแถวในคิว กดเลือกเรื่องเดียว Ctrl เพิ่มทีละเรื่อง Shift เป็นช่วง (BUGS ข้อ 1069) · ไม่เลือกเลยคือตั้งให้ทั้งคิว */
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import type { EncodeItem } from "../../lib/api";

type Keys = { ctrlKey: boolean; metaKey: boolean; shiftKey: boolean };

export function useRowSelect(items: EncodeItem[]) {
  const [sel, setSel] = useState<ReadonlySet<string>>(new Set());
  /** จุดเริ่มของช่วง Shift */
  const from = useRef<string | null>(null);
  // เรื่องที่ออกจากคิวไปแล้วหลุดจากการเลือกเอง ไม่ต้องคอยล้าง
  const picked = items.filter((x) => sel.has(x.id));

  const latest = useRef({ items, picked });
  useLayoutEffect(() => {
    latest.current = { items, picked };
  });
  /** ฟังก์ชันชิ้นเดิมตลอด แถวที่ไม่เกี่ยวจึงไม่วาดใหม่ */
  const pick = useCallback((id: string, keys?: Keys) => {
    const { items, picked } = latest.current,
      now = new Set(picked.map((x) => x.id));
    if (keys?.shiftKey && from.current) {
      const a = items.findIndex((x) => x.id === from.current),
        b = items.findIndex((x) => x.id === id);
      if (a >= 0 && b >= 0) {
        setSel(new Set(items.slice(Math.min(a, b), Math.max(a, b) + 1).map((x) => x.id)));
        return;
      }
    }
    from.current = id;
    if (keys?.ctrlKey || keys?.metaKey) {
      if (!now.delete(id)) now.add(id);
      setSel(now);
      return;
    }
    // กดเรื่องเดียวที่เลือกอยู่ซ้ำ คือเลิกเลือก กลับไปตั้งทั้งคิว
    setSel(now.size === 1 && now.has(id) ? new Set() : new Set([id]));
  }, []);
  const clear = useCallback(() => setSel(new Set()), []);
  const all = useCallback(() => setSel(new Set(latest.current.items.map((x) => x.id))), []);
  return { picked, pick, clear, all, only: useCallback((id: string) => setSel(new Set([id])), []) };
}
export type RowSelect = ReturnType<typeof useRowSelect>;
