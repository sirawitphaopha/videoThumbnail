/* ถาม Rust ว่าค่าของแต่ละเรื่องขัดกันไหม ก่อนกดเริ่ม (venc_check · BUGS ข้อ 1069) · จังหวะการถามกับการจำคำตอบอยู่ askItems.ts */
import { vencodeApi, type EncodeItem, type EncodeProblem, type ExeItem } from "../api";
import { ASK_MAX, itemAsker } from "./askItems";
import { exeById } from "./exeList";
import { useExes } from "./exes";

export const CHECK_MAX = ASK_MAX;

const asker = itemAsker<EncodeProblem[]>((job) =>
  vencodeApi.check(job).then(
    (list) => list ?? [],
    // อ่านไฟล์ไม่ได้ Rust จะบอกเหตุในแถวหรือตอนเริ่มอยู่แล้ว ไม่ขึ้นซ้ำตรงนี้
    () => [],
  ),
);

/** ชื่อไฟล์กับโฟลเดอร์ไม่มีผลกับข้อที่ขัดกัน · เลือกตัวเข้ารหัสที่เพิ่มเองไว้ ไฟล์ของมันหายหรือลองใหม่ผ่านแล้วต้องถามใหม่แม้ค่าของเรื่องเท่าเดิม */
const keyOf = (it: EncodeItem, exes: ExeItem[] | null) => {
  const { src, spec, tracks, cut, crop, burn, zones } = it.job,
    own = exeById(exes, spec.video.exe);
  return JSON.stringify([
    src,
    spec,
    tracks,
    cut,
    crop ?? null,
    burn ?? null,
    zones ?? [],
    own ? [own.state, own.exe.path, own.exe.version] : null,
  ]);
};

export type Checks = { of: (it: EncodeItem) => EncodeProblem[] | null; left: number };
/** items เรื่องที่ยังไม่เริ่ม เรียงตามที่อยากรู้ก่อน */
export function useChecks(items: EncodeItem[]): Checks {
  const exes = useExes().list,
    { of, left } = asker.useAnswers(items, (it) => keyOf(it, exes));
  return { of: (it) => of(it) ?? null, left };
}
