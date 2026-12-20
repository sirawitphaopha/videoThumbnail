/* ส่วนย่อยของ usePosterRun.ts ภาพตัวอย่างจากหนัง เช็กชื่อไฟล์ใหม่ ทำรูปใหม่จากการ์ดรูป */
import { useEffect, useState } from "react";
import { frameApi, posterApi, type ApplyProblem, type Geometry, type RenameProblem } from "../../lib/api/index";
import { centerCrop } from "./parts";
import type { Po1 } from "./posterCtx";

/** รูปตัวอย่างหนัง เรื่องที่ยังไม่มีปกใช้ภาพจริงจากในหนัง ดึงไม่ได้เป็นพื้นสีตามเดิม (พี่กันสั่ง 9 พ.ย. 2569 "ขยายรูตัวอย่างกนังด้วย") */
export function useMovieFrame(path: string | null, duration: number, hasCover: boolean): string | null {
  const [got, setGot] = useState<{ path: string; url: string } | null>(null);
  const want = hasCover ? null : path;
  useEffect(() => {
    if (!want) return;
    let live = true;
    frameApi.movie(want, duration).then(
      (url) => {
        if (live && url) setGot({ path: want, url });
      },
      () => {
        /* ดึงไม่ได้ ใช้พื้นสี */
      },
    );
    return () => {
      live = false;
    };
  }, [want, duration]);
  return want && got?.path === want ? got.url : null;
}

/** เช็กชื่อตอนพิมพ์ ตัวเช็กเดียวกับปุ่มเปลี่ยนชื่อบนชั้นวาง · ผลที่มาช้ากว่าตัวที่พิมพ์ล่าสุดทิ้ง · ชื่อไฟล์ต้นทางก็ชนได้ จึงเช็กตั้งแต่ใส่ไฟล์
    path ว่างคือไม่ต้องเช็ก (ใส่ปกลงไฟล์เดิม หรือกำลังทำงาน) */
export function useNameCheck(path: string | null, output: Po1["output"], stem: string): RenameProblem | null {
  const [problem, setProblem] = useState<RenameProblem | null>(null);
  useEffect(() => {
    if (!path) return;
    let live = true;
    const t = setTimeout(() => {
      posterApi
        .checkName(path, output, stem)
        .then((r) => {
          if (live) setProblem(r ?? null);
        })
        .catch(() => {});
    }, 120);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [path, output, stem]);
  return path ? problem : null;
}

export type Redo = { mode?: Geometry["mode"]; format?: "jpg" | "png" };
/** เลือกแบบปกหรือชนิดไฟล์จากการ์ดรูป · ทำรูปใหม่ด้วยค่าเดิม เปลี่ยนแค่แบบหรือชนิด · กลับเป็นตัดให้พอดีปก ใช้กรอบกลางรูป */
export async function rechoosePoster(c: Po1, patch: Redo, setRendering: (on: boolean) => void) {
  const { choice, poster, setChoice, toast } = c;
  if (!poster || !choice) return;
  let geo = choice.geo;
  if (patch.mode && patch.mode !== geo.mode) {
    // เปลี่ยนแบบปกบนการ์ดใช้กรอบปกตั้งเสมอ ไม่พาค่าปกนอนไปด้วย (AUDIT ข้อ 8)
    geo = { ...geo, mode: patch.mode, aspect: "" };
    if (patch.mode === "crop") {
      const [x, y, w, h] = centerCrop(poster, geo.rotate);
      geo = { ...geo, x, y, w, h };
    }
  }
  const format = patch.format ?? choice.format;
  setRendering(true);
  try {
    const render = await posterApi.render(geo, format, choice.quality, { choose: true });
    setChoice({ geo, format, quality: choice.quality, render });
  } catch (e) {
    toast({ kind: "bad", title: "ทำรูปโปสเตอร์ไม่ได้", detail: String(e) });
  } finally {
    setRendering(false);
  }
}

/** เหตุผลที่ยังกดปุ่มเริ่มไม่ได้ ว่างคือกดได้ */
export function blockedWhy(
  v: Pick<Po1, "movie" | "choice" | "posterErr"> & {
    rendering: boolean;
    mp4VideoBad: boolean;
    nameProblem: RenameProblem | null;
    posterShort: string | null;
  },
): string | null {
  return !v.movie
    ? "ยังกดไม่ได้ ใส่ไฟล์หนังก่อน"
    : !v.choice
      ? "ยังกดไม่ได้ ใส่รูปโปสเตอร์ก่อน"
      : v.rendering
        ? "รอทำรูปให้เสร็จก่อน"
        : v.posterErr
          ? "ยังกดไม่ได้ รูปล่าสุดใช้ไม่ได้ ใส่รูปใหม่ก่อน"
          : v.mp4VideoBad
            ? "ไฟล์นี้ส่งออกเป็น MP4 ไม่ได้ ใช้ MKV แทน"
            : v.nameProblem
              ? v.nameProblem.title
              : v.posterShort;
}

/** ข้อผิดพลาดจากคำสั่งใส่ปก เป็นก้อนที่หน้าจอแสดงได้เสมอ */
export const problemOf = (e: unknown): ApplyProblem =>
  e && typeof e === "object" && "title" in e
    ? (e as ApplyProblem)
    : { kind: "other", title: "ใส่โปสเตอร์ไม่สำเร็จ", detail: [String(e)] };
