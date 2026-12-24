/* ค่าที่กำลังแก้ในหน้าต่างตั้งค่าละเอียด (BUGS ข้อ 1075) · แก้ในสำเนา กดใช้จึงส่งเข้าคิว ยกเลิกแล้วคิวไม่เปลี่ยน
   แต่ละตัวเข้ารหัสมีค่าของตัวเอง สลับไปมาแล้วค่าอยู่ครบไม่ปนกัน · ค่าที่พิมพ์แล้วใช้ไม่ได้ยังไม่ลงงาน เก็บไว้เป็นข้อความพร้อมเหตุผลจนกว่าจะแก้ */
import { useMemo, useState } from "react";
import type { EncodeCodec, EncodeTable, VideoEncodeSpec, VideoSpec } from "../../../lib/api";
import {
  freshVideo,
  resetField,
  tidyValue,
  whole,
  wrongValue,
  writeField,
  type AdvField,
} from "../../../lib/encode/advFields";
import { codecIn } from "../../../lib/encode/describe";
import { defaultExe } from "../../../lib/encode/exeDefault";

/** typed ข้อความที่พิมพ์แล้วยังใช้ไม่ได้ กุญแจคือชื่อช่อง */
type Kept = { video: VideoSpec; typed: Record<string, string> };

/** start ค่าตอนเปิด · preset ค่าของชุดที่ใช้เทียบ */
export function useAdvDraft(start: VideoEncodeSpec, preset: VideoSpec, table: EncodeTable) {
  const [encoder, setEncoder] = useState(start.video.encoder);
  const [kept, setKept] = useState<Record<string, Kept>>(() => ({
    [start.video.encoder]: { video: whole(start.video), typed: {} },
  }));
  const codec = codecIn(table, encoder) ?? table.codecs[0]!;

  /** ค่าของชุดในมุมของตัวเข้ารหัสนี้ ชุดใช้คนละตัวก็เทียบกับค่าเริ่มต้นของตัวนี้ */
  const base = useMemo(
    () => (preset.encoder === codec.id ? whole(preset) : freshVideo(codec, preset)),
    [preset, codec],
  );
  const { video, typed } = kept[encoder] ?? { video: base, typed: {} };
  const put = (change: (now: Kept) => Kept) =>
    setKept((all) => ({ ...all, [encoder]: change(all[encoder] ?? { video: base, typed: {} }) }));
  const without = (all: Record<string, string>, name: string) => {
    const { [name]: _gone, ...rest } = all;
    return rest;
  };

  // กล่องเดิมใส่ภาพของตัวเข้ารหัสใหม่ไม่ได้ ใช้กล่องแรกที่ใส่ได้ สลับกลับแล้วได้กล่องเดิมคืน
  const fits = start.container === "raw" ? !!codec.rawExt : codec.containers.includes(start.container),
    container = fits || !codec.containers.length ? start.container : codec.containers[0]!;
  const spec: VideoEncodeSpec = useMemo(() => ({ ...start, container, video }), [start, container, video]);

  return {
    codec,
    base,
    video,
    typed,
    spec,
    /** ค่าของแต่ละตัวแยกกัน แต่ของที่เป็นเรื่องของงาน เครื่องที่จะเปิดดู ป้ายสี และเฟรมหลักตรงต้นบท ตามไปทุกตัว */
    setEncoder: (c: EncodeCodec) => {
      const { device, color, keysAtChapters } = video;
      setKept((all) => {
        const old = all[c.id] ?? {
          video: preset.encoder === c.id ? whole(preset) : freshVideo(c, preset),
          typed: {},
        };
        return { ...all, [c.id]: { ...old, video: { ...old.video, device, color, keysAtChapters } } };
      });
      setEncoder(c.id);
    },
    /** ใช้ไม่ได้เก็บเป็นข้อความ ใช้ได้ลงงานทันที */
    type: (f: AdvField, text: string) =>
      put((now) =>
        wrongValue(f, text)
          ? { ...now, typed: { ...now.typed, [f.name]: text } }
          : { video: writeField(now.video, f, tidyValue(f, text)), typed: without(now.typed, f.name) },
      ),
    /** เลิกตั้ง ให้ตัวเข้ารหัสใช้ค่าของมันเอง */
    unset: (f: AdvField) => put((now) => ({ video: writeField(now.video, f, ""), typed: without(now.typed, f.name) })),
    reset: (f: AdvField) =>
      put((now) => ({ video: resetField(now.video, base, f), typed: without(now.typed, f.name) })),
    /** เข้ารหัสด้วยตัวที่แนบหรือตัวที่เพิ่มเอง ค่าที่ตัวใหม่ไม่มียังจำไว้ */
    setExe: (exe: string) => put((now) => ({ ...now, video: { ...now.video, exe } })),
    setExtra: (extra: string) => put((now) => ({ ...now, video: { ...now.video, extra } })),
    resetAll: () => put(() => ({ video: base, typed: {} })),
    /** ค่าที่อ่านจากคำสั่งหรือจากไฟล์ อาจเป็นคนละตัวเข้ารหัสกับที่เปิดอยู่ */
    take: (next: VideoSpec) => {
      // ตัวที่เพิ่มเองใช้ได้กับชนิดของมันชนิดเดียว เปลี่ยนชนิดแล้วใช้ตัวตั้งต้นของชนิดใหม่
      const exe = next.encoder === encoder ? video.exe : defaultExe(next.encoder);
      setKept((all) => ({ ...all, [next.encoder]: { video: { ...next, exe }, typed: {} } }));
      setEncoder(next.encoder);
    },
  };
}
export type AdvDraft = ReturnType<typeof useAdvDraft>;
