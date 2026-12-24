/* ค่าของไฟล์ที่รวม ชุดที่เลือกบวกขนาด เฟรมเรต และวิธีจัดภาพคนละสัดส่วน (BUGS ข้อ 1112 · รายงานข้อ 14.13.4)
   ช่องที่ไม่ได้เลือกเองใช้ตามชุด ซึ่งชุดส่วนใหญ่ไม่กำหนด ไฟล์จึงได้เท่าฉากแรก · ฟังก์ชันล้วน */
import type { EncodeSource, VideoEncodeSpec } from "../../../lib/api";
import { filtersOf } from "../../../lib/encode/filtersOff";
import { outFps } from "../../../lib/encode/fps";
import { chromaOf, outSize } from "../../../lib/encode/picture";

/** null คือตามชุด · short 0 กับ fps ว่างคือเท่าฉากแรก */
export type JoinShape = { short: number | null; fps: string | null; fit: Fit | null };
export type Fit = "pad" | "blur" | "crop";
export const FIRST_SHAPE: JoinShape = { short: null, fps: null, fit: null };

export function shaped(spec: VideoEncodeSpec, { short, fps, fit }: JoinShape): VideoEncodeSpec {
  const { picture } = spec,
    filters = filtersOf(picture);
  return {
    ...spec,
    picture: {
      ...picture,
      short: short ?? picture.short,
      aspectFit: fit ?? (picture.aspectFit || "pad"),
      filters: {
        ...filters,
        // เลือกขนาดเองแล้วต้องได้ขนาดนั้นจริง ฉากที่เล็กกว่าขยายให้เท่ากัน
        enlarge: short ? true : filters.enlarge,
        fps: fps === null ? filters.fps : { mode: fps ? "cfr" : "", value: fps },
      },
    },
  };
}

export type JoinOut = { w: number; h: number; fps: number };
/** ขนาดกับเฟรมเรตของไฟล์ที่จะได้ คิดจากหนังของฉากแรก */
export function outOf(spec: VideoEncodeSpec, { video }: EncodeSource): JoinOut {
  return {
    ...outSize(spec.picture, video, chromaOf(spec, video)),
    fps: outFps(filtersOf(spec.picture), video),
  };
}
export const sizeText = ({ w, h }: Pick<JoinOut, "w" | "h">) => `${w} × ${h}`;
