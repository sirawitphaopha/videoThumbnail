/* เล่นไฟล์ภาพเคลื่อนไหวทีละเฟรมตามเวลาที่เขียนไว้ในไฟล์ จึงรู้ว่ากำลังเล่นถึงวินาทีไหน (BUGS ข้อ 1357)
   แท็ก img ไม่บอกเวลา จับเวลาแยกแล้วเพี้ยนจากภาพ · เปิดไฟล์ไม่ได้โยนข้อผิดพลาด ผู้เรียกกลับไปใช้ img */
import type { AnimKind } from "../../../lib/api/anim";

/** ช้ากว่ากำหนดเกินนี้ เช่นหน้าต่างถูกพับไว้ เริ่มนับใหม่จากตอนนี้ ไม่เร่งไล่ตาม */
const LATE_MS = 250;
/** เฟรมที่ไม่บอกเวลา เบราว์เซอร์เล่นเฟรมละเท่านี้ */
const BLANK_SEC = 0.1;

export type Reel = { decoder: ImageDecoder; count: number };
export async function openReel(src: string, kind: AnimKind): Promise<Reel> {
  const data = await (await fetch(src)).arrayBuffer(),
    decoder = new ImageDecoder({ data, type: `image/${kind}` });
  await decoder.tracks.ready;
  await decoder.completed;
  return { decoder, count: decoder.tracks.selectedTrack?.frameCount ?? 0 };
}

type Show = {
  /** at วินาทีที่เฟรมนี้เริ่ม */
  frame: (image: VideoFrame, at: number) => void;
  /** เล่นครบทุกรอบแล้ว */
  end: () => void;
  live: () => boolean;
};
const tick = () => new Promise((go) => requestAnimationFrame(go));

/** loops 0 วนตลอด */
export async function playReel({ decoder, count }: Reel, loops: number, show: Show) {
  let due = performance.now();
  for (let round = 0; !loops || round < loops; round++) {
    let at = 0;
    for (let n = 0; n < count; n++) {
      const { image } = await decoder.decode({ frameIndex: n });
      // ใกล้กว่าครึ่งรอบจอ ขึ้นรอบนี้ตรงเวลากว่ารอบหน้า
      while (show.live() && performance.now() < due - 8) await tick();
      if (!show.live()) return image.close();
      show.frame(image, at);
      const sec = image.duration ? image.duration / 1e6 : BLANK_SEC;
      image.close();
      at += sec;
      due = Math.max(due, performance.now() - LATE_MS) + sec * 1000;
    }
    // ไฟล์ภาพเดียวไม่มีอะไรให้เล่นต่อ
    if (count < 2) break;
  }
  show.end();
}
