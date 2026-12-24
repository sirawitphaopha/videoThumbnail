/* ตัวเข้ารหัสตั้งต้นของแต่ละชนิด จากค่าตั้ง encode.exeDefault (แผน encode ชั้น 3.2)
   lib/settings.tsx ส่งมาทุกครั้งที่ค่าตั้งเปลี่ยน ชุดตั้งต้นกับคิวอ่านได้โดยไม่ต้องรู้จักที่เก็บค่าตั้ง */
import type { VideoEncodeSpec } from "../api";

type Defaults = Readonly<Record<string, string>>;
const NONE: Defaults = {};
let defaults = NONE;

export const setExeDefaults = (d: Defaults | undefined) => {
  defaults = d ?? NONE;
};
export const exeDefaults = () => defaults;
/** ว่างคือตัวที่แนบ */
export const defaultExe = (codec: string) => defaults[codec] ?? "";

/** ชุดที่ไม่ได้บอกว่าใช้ตัวไหน ได้ตัวตั้งต้นของชนิดนั้น · ที่บอกไว้แล้วคงเดิม รวมถึงว่างที่แปลว่าตัวที่แนบ
    ไม่ได้ตั้งตัวไหนเป็นค่าตั้งต้น ได้ชิ้นเดิม งานที่ส่งจึงเหมือนก่อนมีเรื่องนี้ทุกช่อง */
export function withExe(spec: VideoEncodeSpec): VideoEncodeSpec {
  const exe = defaultExe(spec.video.encoder);
  return exe && spec.video.exe === undefined ? { ...spec, video: { ...spec.video, exe } } : spec;
}
