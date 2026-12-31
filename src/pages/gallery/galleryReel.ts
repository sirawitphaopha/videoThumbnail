/* ภาพเคลื่อนไหวของฉากที่ยังไม่มีไฟล์ รวมจากภาพเล็กของหนังสิบภาพ ขึ้นตอนชี้ช่อง (BUGS ข้อ 1113)
   ได้เป็นภาพไฟล์เดียว เล่นได้เหมือนไฟล์ GIF ไม่ต้องเปิดตัวเล่นหนัง · ขยายดูเล่นจากไฟล์หนัง (GalPlayer.tsx) */
import { sceneApi, thumbUrl, type SavedScene } from "../../lib/api";
import { canvasOf, loadPicture } from "./pictures";
import { webpReel } from "./webpReel";

/** ฉากละสิบภาพ สูงกี่จุด · fast slow ภาพละกี่มิลลิวินาที ฉากยาวเล่นเร็วกว่าจริง · keep จำไว้กี่ฉาก */
const PLAN = { height: 216, count: 10, fast: 200, slow: 500, keep: 40 };

/** เวลาเริ่มของเฟรมที่กระจายทั่วฉาก กับเวลาที่แสดงภาพละกี่มิลลิวินาที */
export function reelPlan(s: Pick<SavedScene, "from" | "to" | "frames">): { times: number[]; ms: number } {
  const frames = s.frames[1] - s.frames[0] + 1,
    seconds = s.to - s.from,
    count = Math.min(PLAN.count, frames);
  return {
    times: Array.from({ length: count }, (_, i) => s.from + (Math.floor((i * frames) / count) / frames) * seconds),
    ms: Math.min(PLAN.slow, Math.max(PLAN.fast, (seconds * 1000) / count)),
  };
}

async function webpOf(im: HTMLImageElement, height: number): Promise<Uint8Array> {
  const canvas = canvasOf(im, height),
    blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/webp", 0.86));
  if (blob?.type !== "image/webp") throw new Error("แปลงภาพของฉากไม่ได้");
  return new Uint8Array(await blob.arrayBuffer());
}

async function make(s: SavedScene): Promise<string> {
  const { times, ms } = reelPlan(s),
    // ชี้ช่องใหม่ คำขอของช่องเก่าถูกแทนที่
    paths = await sceneApi.strip(s.file.path, times, PLAN.height, "gallery-cell"),
    urls = paths.map(thumbUrl).filter((u): u is string => !!u);
  if (!urls.length) throw new Error("ดึงภาพของฉากไม่ได้");
  const pics = await Promise.all(urls.map(loadPicture)),
    { naturalWidth: width, naturalHeight: height } = pics[0],
    files = await Promise.all(pics.map((im) => webpOf(im, height)));
  return URL.createObjectURL(new Blob([webpReel(files, width, height, ms)], { type: "image/webp" }));
}

const kept = new Map<string, Promise<string>>();
/** ภาพเคลื่อนไหวของฉากนี้ จำไว้ตามช่วง · ทำไม่ได้ปฏิเสธพร้อมเหตุผลและลองใหม่ได้ */
export function sceneReel(s: SavedScene): Promise<string> {
  const key = `${s.file.path}|${s.frames.join("-")}`,
    old = kept.get(key);
  if (old) {
    // ใช้ล่าสุดไว้ท้าย
    kept.delete(key);
    kept.set(key, old);
    return old;
  }
  const job = make(s);
  kept.set(key, job);
  job.catch(() => kept.get(key) === job && kept.delete(key));
  for (const [k, v] of kept) {
    if (kept.size <= PLAN.keep) break;
    kept.delete(k);
    void v.then(URL.revokeObjectURL, () => {});
  }
  return job;
}
