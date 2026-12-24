// หนังสิบนาทีที่เผาเลขเฟรมไว้ กับตัวเทียบไฟล์สองไฟล์ทีละเฟรม ทั้งเลขและเวลา (แผน encode ชั้น 5.1) · อ่านจากไฟล์ตรง ๆ ไม่เชื่อที่โปรแกรมบอก
// ทำจากไฟล์เทส 1 นาทีต่อกันสิบรอบ เลขเฟรมจึงวนทุก 1,440 เฟรม · ย่อเหลือ 540 จุด ถอดเร็ว ไฟล์ราวร้อย MB อยู่ในโฟลเดอร์ชั่วคราว
import { rmSync } from "node:fs";
import { probe } from "../check-encode-live/kit.mjs";
import { ffmpeg } from "../check-lab/live-media.mjs";
import { readFrames } from "../lib/frame-code.mjs";
import { ENCODE_MEDIA, encodeMedia } from "../make-test-media/encode-files.mjs";
import { probe as times } from "../make-test-media/encode-tools.mjs";

const LOOP = ENCODE_MEDIA.main.to + 1;
/** MKV เก็บเวลาเป็นมิลลิวินาที ปัดคนละทางได้หนึ่ง (ข้อตกลง 5.1 หัวข้อ 0) */
const SLACK = 0.0015;

/** หนังยาว minutes นาที มีภาพกับเสียงหนึ่งแทร็ก */
export async function longFilm(to, minutes = 10) {
  const picture = `${to}.ภาพ.mkv`,
    main = encodeMedia("main"),
    again = ["-stream_loop", minutes - 1, "-i"];
  await ffmpeg([
    ["-i", main, "-map", "0:V:0", "-vf", "scale=-2:540", "-c:v", "libx264"],
    ["-preset", "ultrafast", "-crf", 20, "-g", 48, picture],
  ]);
  try {
    await ffmpeg([
      [again, picture, again, main].flat(),
      ["-map", "0:v", "-map", "1:a:0", "-c:v", "copy", "-c:a", "ac3", "-b:a", "192k", "-t", minutes * 60, to],
    ]);
  } finally {
    rmSync(picture, { force: true });
  }
  return minutes * LOOP;
}

/** เวลาของทุกเฟรมตามลำดับที่เล่น วินาที */
const timesOf = (file) =>
  times(file, "-show_entries", "packet=pts_time")
    .packets.map((p) => Number(p.pts_time))
    .sort((a, b) => a - b);

/** เลขเฟรมที่ไม่ตรงกับที่ต้องเป็น บอกจุดแรกพอให้รู้ว่าขาด ซ้ำ หรือเลื่อน */
export function numbersWrong(file, count) {
  const seen = readFrames(file),
    first = seen.findIndex((n, i) => n !== i % LOOP);
  return [
    ...(seen.length === count ? [] : [`ได้ ${seen.length} เฟรม ต้องได้ ${count}`]),
    ...(first < 0 ? [] : [`เฟรมที่ ${first} เป็นเลข ${seen[first]} ต้องเป็น ${first % LOOP}`]),
  ];
}
/** ไฟล์ที่แบ่งท่อนเทียบกับไฟล์ที่ทำรวดเดียว · คืนรายการที่ไม่เท่า ว่างคือเท่าทุกอย่าง */
export function pairWrong(split, once, count) {
  const [a, b] = [split, once].map(timesOf),
    off = a.findIndex((at, i) => Math.abs(at - b[i]) > SLACK),
    [x, y] = [split, once].map(probe);
  return [
    ...numbersWrong(split, count),
    ...(a.length === b.length ? [] : [`เวลามี ${a.length} เฟรม ทำรวดเดียวมี ${b.length}`]),
    ...(off < 0 ? [] : [`เวลาของเฟรมที่ ${off} เป็น ${a[off]} ทำรวดเดียวเป็น ${b[off]}`]),
    ...["video", "audio", "subs", "chapters", "cover"]
      .filter((k) => JSON.stringify(x[k]) !== JSON.stringify(y[k]))
      .map((k) => `${k} เป็น ${JSON.stringify(x[k])} ทำรวดเดียวเป็น ${JSON.stringify(y[k])}`),
    ...(Math.abs(x.seconds - y.seconds) < 0.05 ? [] : [`ยาว ${x.seconds} ทำรวดเดียวยาว ${y.seconds}`]),
  ];
}
