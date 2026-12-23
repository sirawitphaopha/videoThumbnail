/* ภาพเคลื่อนไหวของฉากที่ยังไม่มีไฟล์ รวมจากภาพเล็กของหนัง (BUGS ข้อ 1113) · ในช่องสิบภาพ เต็มจอละเอียดกว่า
   ได้เป็นภาพไฟล์เดียว ช่องภาพกับตัวดูเต็มจอจึงเล่นได้เหมือนไฟล์ GIF ไม่ต้องเปิดตัวเล่นหนัง */
import { sceneApi, thumbUrl, type SavedScene } from "../../lib/api";
import { canvasOf, loadPicture } from "./pictures";
import { webpReel } from "./webpReel";

export type ReelSize = "cell" | "full";
type Plan = {
  /** สูงกี่จุด */ height: number;
  /** ภาพต่อวินาทีของหนังที่อยากได้ กับจำนวนน้อยสุดมากสุด */ rate: number;
  least: number;
  most: number;
  /** ภาพละกี่มิลลิวินาที ฉากยาวเล่นเร็วกว่าจริง */ fast: number;
  slow: number;
  /** จำไว้กี่ฉาก */ keep: number;
};
const PLAN: Record<ReelSize, Plan> = {
  cell: { height: 216, rate: 0, least: 10, most: 10, fast: 200, slow: 500, keep: 40 },
  full: { height: 720, rate: 6, least: 10, most: 60, fast: 40, slow: 700, keep: 3 },
};

/** เวลาเริ่มของเฟรมที่กระจายทั่วฉาก กับเวลาที่แสดงภาพละกี่มิลลิวินาที */
export function reelPlan(
  s: Pick<SavedScene, "from" | "to" | "frames">,
  size: ReelSize,
): { times: number[]; ms: number } {
  const p = PLAN[size],
    frames = s.frames[1] - s.frames[0] + 1,
    seconds = s.to - s.from,
    want = Math.min(p.most, Math.max(p.least, Math.round(seconds * p.rate))),
    count = Math.min(want, frames);
  return {
    times: Array.from({ length: count }, (_, i) => s.from + (Math.floor((i * frames) / count) / frames) * seconds),
    ms: Math.min(p.slow, Math.max(p.fast, (seconds * 1000) / count)),
  };
}

async function webpOf(im: HTMLImageElement, height: number): Promise<Uint8Array> {
  const canvas = canvasOf(im, height),
    blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/webp", 0.86));
  if (blob?.type !== "image/webp") throw new Error("แปลงภาพของฉากไม่ได้");
  return new Uint8Array(await blob.arrayBuffer());
}

async function make(s: SavedScene, size: ReelSize): Promise<string> {
  const { times, ms } = reelPlan(s, size),
    // ชี้ช่องใหม่ คำขอของช่องเก่าถูกแทนที่
    paths = await sceneApi.strip(s.file.path, times, PLAN[size].height, `gallery-${size}`),
    urls = paths.map(thumbUrl).filter((u): u is string => !!u);
  if (!urls.length) throw new Error("ดึงภาพของฉากไม่ได้");
  const pics = await Promise.all(urls.map(loadPicture)),
    { naturalWidth: width, naturalHeight: height } = pics[0],
    files = await Promise.all(pics.map((im) => webpOf(im, height)));
  return URL.createObjectURL(new Blob([webpReel(files, width, height, ms)], { type: "image/webp" }));
}

const kept: Record<ReelSize, Map<string, Promise<string>>> = { cell: new Map(), full: new Map() };
/** ภาพเคลื่อนไหวของฉากนี้ จำไว้ตามช่วง · ทำไม่ได้ปฏิเสธพร้อมเหตุผลและลองใหม่ได้ */
export function sceneReel(s: SavedScene, size: ReelSize): Promise<string> {
  const map = kept[size],
    key = `${s.file.path}|${s.frames.join("-")}`,
    old = map.get(key);
  if (old) {
    // ใช้ล่าสุดไว้ท้าย
    map.delete(key);
    map.set(key, old);
    return old;
  }
  const job = make(s, size);
  map.set(key, job);
  job.catch(() => map.get(key) === job && map.delete(key));
  for (const [k, v] of map) {
    if (map.size <= PLAN[size].keep) break;
    map.delete(k);
    void v.then(URL.revokeObjectURL, () => {});
  }
  return job;
}
