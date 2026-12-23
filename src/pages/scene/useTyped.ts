/* ช่องพิมพ์ที่บันทึกเองเมื่อหยุดพิมพ์ ออกจากช่อง หรือไปฉากอื่น (BUGS ข้อ 1112)
   ค่าจากข้างนอก (เลิกทำ แก้จากหน้าอื่น) เข้ามาแทนได้เฉพาะตอนไม่มีของที่พิมพ์ค้าง */
import { useCallback, useEffect, useRef, useState } from "react";

const REST_MS = 700;

export function useTyped(value: string, onSave: (v: string) => void) {
  const [text, setText] = useState(value),
    [was, setWas] = useState(value),
    [dirty, setDirty] = useState(false);
  if (value !== was) {
    setWas(value);
    if (!dirty) setText(value);
  }
  const save = () => {
    if (!dirty) return;
    setDirty(false);
    if (text !== value) onSave(text);
  };
  const live = useRef(save);
  // oxlint-disable-next-line react/refs -- อ่านในตัวจับเวลากับตอนถอดช่องเท่านั้น
  live.current = save;
  const now = useCallback(() => live.current(), []);
  useEffect(() => {
    if (!dirty) return;
    const id = setTimeout(now, REST_MS);
    return () => clearTimeout(id);
  }, [dirty, text, now]);
  useEffect(() => now, [now]);
  return {
    text,
    type: (v: string) => {
      setText(v);
      setDirty(true);
    },
    save: now,
  };
}
