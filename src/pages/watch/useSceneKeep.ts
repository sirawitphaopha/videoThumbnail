/* จำฉากจากจุดเริ่มกับจุดจบที่ตั้งไว้ แล้วบอกผลพร้อมปุ่มเลิกทำ (BUGS ข้อ 1112 · แผน encode ชั้น 2.1)
   ฉากเก็บเป็นเวลาใน scenes.json ไม่ตัดไฟล์หนัง ไม่สั่งตัวเล่น หนังจึงเล่นต่อไม่สะดุด */
import { useCallback, useState } from "react";
import { sceneApi, type SavedScene } from "../../lib/api";
import { patchScene } from "../../lib/savedScenes";
import { fileSec, getWatch, setRange, watchRate } from "../../lib/watchJob";
import type { Range } from "../framegrab/grabCalc";
import { spanText, type Marks } from "./sceneMarkCalc";

/** bad ค้างจนกดปิด ที่เหลือหายเอง · key เปลี่ยนทุกครั้งที่บอกเรื่องใหม่ */
export type SceneNote = {
  key: number;
  kind: "ok" | "info" | "bad";
  text: string;
  detail?: string;
  undo?: () => void;
  /** ฉากของหนังผู้ใหญ่ที่เพิ่งจำ เลือกท่าได้จากแถบนี้เลย (BUGS ข้อ 1230 · แผนแท็กฉากข้อ 1.1) */
  pose?: { have: string[]; pick: (pose: string) => void };
};

let nextKey = 1;

/** เหตุผลที่ยังจำฉากไม่ได้ ครบสองจุดแล้วคืน null */
export function keepWhy({ range, edge }: Marks): string | null {
  if (range) return null;
  if (!edge) return "ตั้งจุดเริ่มกับจุดจบของฉากก่อน จึงจะจำฉากได้";
  return `ตั้งจุด${edge.side === "a" ? "จบ" : "เริ่ม"}ของฉากก่อน จึงจะจำฉากได้`;
}

const poseText = ({ poses }: SavedScene) =>
  poses.length ? `ท่า ${poses.map((p) => p.replaceAll("/", " / ")).join(" และ ")}` : undefined;

/** movieId เลขเรื่องในคลัง ไฟล์ที่ไม่อยู่บนชั้นเป็น null */
export function useSceneKeep(movieId: string | null) {
  const [note, setNote] = useState<SceneNote | null>(null);
  const say = (n: Omit<SceneNote, "key">) => setNote({ ...n, key: nextKey++ });
  const hush = useCallback(() => setNote(null), []);

  const keep = async () => {
    const now = getWatch(),
      fr = watchRate(now.table),
      why = fr ? keepWhy(now) : "ปุ่มนี้ยังไม่พร้อม รอสักครู่";
    if (!now.movie || !fr || !now.range) {
      // กดคีย์ซ้ำหลังเพิ่งจำ ปุ่มเลิกทำยังอยู่ให้กด
      if (why && !note?.undo) say({ kind: "info", text: why });
      return;
    }
    const { movie: path, table, range } = now,
      [from, to] = [fr.timeAt(range.a), fr.timeAt(range.b + 1)],
      words = spanText(from, to);
    /** คืนจุดที่ตั้งไว้ให้ลองใหม่ ถ้ายังดูเรื่องเดิมและยังไม่ได้ตั้งจุดใหม่ */
    const putBack = (r: Range) => {
      const w = getWatch();
      if (w.movie === path && !w.range && !w.edge) setRange(r);
    };
    // ล้างก่อนได้คำตอบ ตั้งจุดเริ่มของฉากถัดไปได้ทันที
    setRange(null);
    /** ใส่หรือเอาท่าออก แล้วแถบเดิมบอกผล ปุ่มเลิกทำยังอยู่ */
    const posing = (scene: SavedScene, say1: (s: SavedScene) => void): SceneNote["pose"] =>
      !scene.adult
        ? undefined
        : {
            have: scene.poses,
            pick: (pose) => {
              const had = scene.poses.includes(pose),
                poses = had ? scene.poses.filter((p) => p !== pose) : [...scene.poses, pose];
              sceneApi.set(scene.id, { poses }).then(
                (next) => {
                  patchScene(next);
                  say1(next);
                },
                (e) => say({ kind: "bad", text: "ใส่ท่าไม่สำเร็จ ฉากนี้จำไว้แล้วแต่ยังไม่มีท่า", detail: String(e) }),
              );
            },
          };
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
      if (scene.made < asked) {
        const old = (s: SavedScene) =>
          say({ kind: "info", text: `ฉาก ${words} จำไว้อยู่แล้ว`, detail: poseText(s), pose: posing(s, old) });
        return old(scene);
      }
      const undo = async () => {
        hush();
        try {
          await sceneApi.remove([scene.id]);
          putBack(range);
          say({ kind: "ok", text: `เลิกจำฉาก ${words} แล้ว` });
        } catch (e) {
          say({ kind: "bad", text: "เลิกจำฉากไม่สำเร็จ ฉากนี้ยังอยู่", detail: String(e) });
        }
      };
      const kept = (s: SavedScene) =>
        say({
          kind: "ok",
          text: `จำฉาก ${words} แล้ว`,
          detail: poseText(s),
          undo: () => void undo(),
          pose: posing(s, kept),
        });
      kept(scene);
    } catch (e) {
      putBack(range);
      say({ kind: "bad", text: "จำฉากไม่สำเร็จ ฉากนี้ยังไม่ได้บันทึก", detail: String(e) });
    }
  };
  return { note, say, hush, keep: () => void keep() };
}
export type SceneKeep = ReturnType<typeof useSceneKeep>;
