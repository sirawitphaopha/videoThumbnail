/* เรื่องที่ควรรู้ของค่าที่กำลังตั้ง ก่อนกดใช้ (venc_check · BUGS ข้อ 1074) · ขึ้นเฉพาะข้อของหมวดที่เปิดอยู่ */
import { useEffect, useState } from "react";
import { vencodeApi, type EncodeProblem } from "../../../lib/api";
import type { PicTab } from "../../../lib/encode/filters";
import type { Pic } from "./usePicture";

const WAIT_MS = 350;
/** ช่องที่ Rust ชี้มาอยู่หมวดไหน · all คือเกี่ยวกับทุกหมวด เช่น lossless คู่กับตัวกรอง */
function tabOf(field: string): PicTab | "all" | null {
  if (field === "crop") return "crop";
  if (field === "burn") return "text";
  if (field === "picture.filters") return "all";
  if (/^picture\.(short|aspect)/.test(field)) return "size";
  if (/^picture\.filters\.(rotate|flip|pad|scaler|enlarge)/.test(field)) return "size";
  if (/^picture\.filters\.(scan|deint|double|onlyMarked)/.test(field)) return "scan";
  if (/^picture\.filters\.(fps|dedup|fade)/.test(field)) return "fps";
  if (/^picture\.filters\.(noise|deblock|deband|deflicker|deshake)/.test(field)) return "clean";
  if (/^picture\.filters\.(sharpen|chroma)/.test(field)) return "sharp";
  if (/^picture\.filters\.(color|lut)/.test(field)) return "color";
  if (/^picture\.filters\.(logo|text)/.test(field)) return "text";
  return null;
}

export function useDraftCheck({ job, tab, odd, gone }: Pic): EncodeProblem[] {
  const [list, setList] = useState<EncodeProblem[]>([]);
  const key = job && JSON.stringify([job.src, job.spec, job.crop, job.burn]);
  useEffect(() => {
    if (!job) return;
    let live = true;
    const wait = window.setTimeout(
      () =>
        void vencodeApi
          .check(job)
          // ถามไม่ได้ก็ไม่ขึ้นอะไร ข้อที่ห้ามเริ่มยังขึ้นที่แผงขวาของหน้า encode หลังกดใช้
          .catch(() => [])
          .then((got) => {
            if (live) setList(got ?? []);
          }),
      WAIT_MS,
    );
    return () => {
      live = false;
      window.clearTimeout(wait);
    };
    // key คือเนื้อของ job
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return list.filter((p) => {
    const at = tabOf(p.field);
    // เลขคี่กับตัดจนหมด บอกติดช่องไปแล้ว
    if (at === "crop" && p.block && (odd.length || gone)) return false;
    return at === "all" || at === tab;
  });
}
