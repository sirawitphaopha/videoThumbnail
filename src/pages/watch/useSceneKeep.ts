/* จำฉากจากจุดเริ่มกับจุดจบที่ตั้งไว้ แล้วบอกผลพร้อมปุ่มเลิกทำ (BUGS ข้อ 1112 · แผน encode ชั้น 2.1)
   ฉากเก็บเป็นเวลาใน scenes.json ไม่ตัดไฟล์หนัง ไม่สั่งตัวเล่น หนังจึงเล่นต่อไม่สะดุด */
import { useCallback, useState } from "react";
import type { ToastKind } from "../../components/Toasts";
import { sceneApi } from "../../lib/api";
import { fileSec, getWatch, pickRange, setWatch, watchRate } from "../../lib/watchJob";
import { keepWhy, rangeTo, spanText } from "./sceneMarkCalc";

/** bad กับ warn ค้างจนกดปิด ที่เหลือหายเอง · key เปลี่ยนทุกครั้งที่บอกเรื่องใหม่ */
export type SceneNote = {
  key: number;
  kind: "ok" | "info" | "warn" | "bad";
  text: string;
  detail?: string;
  undo?: () => void;
};

type Said = { kind: ToastKind; title: string; detail?: string };
let nextKey = 1;

/** movieId เลขเรื่องในคลัง ไฟล์ที่ไม่อยู่บนชั้นเป็น null */
export function useSceneKeep(movieId: string | null) {
  const [note, setNote] = useState<SceneNote | null>(null);
  const say = (n: Omit<SceneNote, "key">) => setNote({ ...n, key: nextKey++ });
  const hush = useCallback(() => setNote(null), []);

  const keep = async () => {
    const now = getWatch(),
      fr = watchRate(now.table),
      frame = fr?.frameAt(now.posMs) ?? 0,
      why = fr ? keepWhy(now, frame) : "ปุ่มนี้ยังไม่พร้อม รอสักครู่",
      range = rangeTo(now, frame);
    if (!now.movie || !fr || !range) {
      // กดคีย์ซ้ำหลังเพิ่งจำ ปุ่มเลิกทำยังอยู่ให้กด
      if (why && !note?.undo) say({ kind: "info", text: why });
      return;
    }
    const { movie: path, table } = now,
      marks = { range: now.range, edge: now.edge, picked: now.picked },
      [from, to] = [fr.timeAt(range.a), fr.timeAt(range.b + 1)],
      words = spanText(from, to);
    /** คืนจุดที่ตั้งไว้ให้ลองใหม่ ถ้ายังดูเรื่องเดิมและยังไม่ได้ตั้งจุดใหม่ */
    const putBack = () => {
      const w = getWatch();
      if (w.movie === path && !w.range && !w.edge) setWatch(marks);
    };
    // ล้างจุดก่อนได้คำตอบ ตั้งจุดเริ่มของฉากถัดไปได้ทันที · ช่วงนี้ยังเลือกค้าง เก็บเป็นท่าหรือเสร็จต่อได้ (BUGS ข้อ 1467)
    pickRange(range);
    const asked = Date.now();
    try {
      const scene = await sceneApi.add({
        path,
        movie: movieId,
        from: fileSec(table, from),
        to: fileSec(table, to),
        frames: [range.a, range.b],
      });
      // ช่วงเดิมที่เคยจำแล้ว Rust คืนตัวเก่า เลิกทำตรงนี้จะลบฉากเก่าของผู้ใช้
      if (scene.made < asked) return say({ kind: "info", text: "ฉากนี้เก็บไว้อยู่แล้ว", detail: words });
      const undo = async () => {
        hush();
        try {
          await sceneApi.remove([scene.id]);
          putBack();
          say({ kind: "ok", text: "เลิกเก็บฉากแล้ว", detail: words });
        } catch (e) {
          say({ kind: "bad", text: "เลิกเก็บฉากไม่สำเร็จ ฉากนี้ยังอยู่", detail: String(e) });
        }
      };
      say({ kind: "ok", text: "เก็บฉากแล้ว", detail: words, undo: () => void undo() });
    } catch (e) {
      putBack();
      say({ kind: "bad", text: "เก็บฉากไม่สำเร็จ ฉากนี้ยังไม่ได้บันทึก", detail: String(e) });
    }
  };
  /** รับแบบแถบแจ้งกลาง งานที่ใช้ร่วมกับหน้าอื่นจึงบอกผลที่เดียวกับปุ่ม ไม่เด้งบังจอ (BUGS ข้อ 1459) */
  const tell = ({ kind, title, detail }: Said) => say({ kind, text: title, detail });
  return { note, say, tell, hush, keep: () => void keep() };
}
export type SceneKeep = ReturnType<typeof useSceneKeep>;
