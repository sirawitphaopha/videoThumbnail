// หนังเทสของหน้าติดแท็กฉากสองไฟล์ (BUGS ข้อ 1229) · เรียกจาก make-test-media.mjs --only=tagging
// เลขบนภาพคือเลขเฟรม นับจากศูนย์ · กล่องขาววิ่งซ้ายไปขวารอบละหนึ่งนาที แต่ละช่องของแผนที่จึงไม่เหมือนกัน · คีย์เฟรมทุก 2 วินาที
import { existsSync, mkdirSync, renameSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { ffmpeg, probe } from "./encode-tools.mjs";
import { BLACK, FPS, TAGGING_DIR, TAGGING_MEDIA, cutsOf, lengthOf, taggingMedia } from "./tagging-files.mjs";

const FONT = "fontfile='C\\:/Windows/Fonts/tahoma.ttf'";

function picture(key) {
  const { rooms } = TAGGING_MEDIA[key],
    starts = [0, ...cutsOf(key)],
    fill = (color, from, to) => `drawbox=color=${color}:t=fill:enable='between(t,${from},${to - 0.001})'`;
  return [
    ...rooms.map((r, i) => fill(r.color, starts[i], starts[i] + r.long)),
    `drawtext=${FONT}:text='■':x='mod(t,60)/60*(w-60)':y=220:fontsize=90:fontcolor=white`,
    `drawtext=${FONT}:text='%{frame_num}':x=24:y=20:fontsize=72:fontcolor=white`,
    ...rooms.flatMap((r, i) => (r.black ? [fill("black", starts[i], starts[i] + BLACK)] : [])),
  ].join(",");
}

const force = process.argv.includes("--force");
mkdirSync(TAGGING_DIR, { recursive: true });
for (const key of Object.keys(TAGGING_MEDIA)) {
  const { name } = TAGGING_MEDIA[key],
    out = taggingMedia(key),
    part = join(TAGGING_DIR, `กำลังทำ-${key}.mkv`),
    seconds = lengthOf(key);
  if (existsSync(out) && !force) {
    console.log(`มีแล้ว  แท็กฉาก/${name}`);
    continue;
  }
  try {
    // prettier-ignore
    ffmpeg([
      "-f", "lavfi", "-i", `color=c=black:s=640x360:r=${FPS}:d=${seconds}`,
      "-f", "lavfi", "-i", `sine=f=220:r=48000:d=${seconds}`,
      "-vf", picture(key), "-c:v", "libx264", "-preset", "ultrafast", "-crf", 26, "-g", 2 * FPS, "-pix_fmt", "yuv420p",
      "-c:a", "aac", "-b:a", "64k", part,
    ]);
    const got = Number(probe(part, "-show_entries", "format=duration").format.duration);
    if (Math.abs(got - seconds) > 0.2) throw new Error(`ยาว ${got} วินาที ต้องได้ ${seconds}`);
    renameSync(part, out);
    console.log(`สร้างแล้ว  แท็กฉาก/${name} ${(statSync(out).size / 1e6).toFixed(1)} MB`);
  } catch (e) {
    rmSync(part, { force: true });
    console.log(`พัง  แท็กฉาก/${name}\n${e.message}`);
    process.exitCode = 1;
  }
}
