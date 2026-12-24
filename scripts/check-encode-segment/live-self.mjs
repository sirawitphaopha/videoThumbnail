// พิสูจน์ตัวเทียบของตัวลองจริงเอง ไม่ต้องเปิดโปรแกรม (แผน encode ชั้น 5.1) · แบ่งสามท่อนด้วย ffmpeg ตามข้อตกลง 5.1 หัวข้อ 0 แล้วต่อกลับ ต้องเทียบผ่าน
// ทำผิดทีละแบบ เฟรมขาด เฟรมซ้ำ สลับท่อน เวลาเลื่อน ต้องไม่ผ่านทุกแบบ
import { mkdirSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { ffmpeg } from "../check-lab/live-media.mjs";
import { mkvmerge } from "../make-test-media/encode-tools.mjs";
import { longFilm, pairWrong } from "./live-media.mjs";

const FPS = 24,
  RIGHT = [
    [0, 400],
    [400, 900],
    [900, 1440],
  ];
/** ท่อนละ [เฟรมแรก เฟรมถัดจากเฟรมสุดท้าย] ตามลำดับที่ต่อ */
const WRONG = {
  เฟรมหายที่รอยต่อ: [RIGHT[0], [401, 900], RIGHT[2]],
  เฟรมซ้ำที่รอยต่อ: [[0, 401], RIGHT[1], RIGHT[2]],
  ต่อผิดลำดับ: [RIGHT[1], RIGHT[0], RIGHT[2]],
  "ท่อนเลื่อนไปหนึ่งเฟรม จำนวนรวมเท่าเดิม": [RIGHT[0], [401, 901], RIGHT[2]],
};
const X264 = ["-c:v", "libx264", "-preset", "ultrafast", "-crf", 23];

export async function selfTest() {
  const temp = resolve(`test-media/ผลเทส/encode-segment-self-${process.pid}`),
    film = join(temp, "หนัง.mkv"),
    at = (name) => join(temp, `${name}.mkv`);
  let missed = 0;
  const say = (ok, name, info) => {
    if (!ok) missed++;
    console.log(`${ok ? "✓" : "✗"} ${name} · ${info || "เทียบแล้วเท่ากันทุกอย่าง"}`);
  };
  mkdirSync(temp, { recursive: true });
  try {
    const count = await longFilm(film, 1);
    const once = at("รวดเดียว");
    await ffmpeg([["-i", film, "-map", "0:v", "-map", "0:a", ...X264, "-c:a", "copy", once]]);
    /** chapters คือปล่อยให้บทของทั้งเรื่องติดไปกับทุกท่อน ต่อแล้วบทซ้ำ */
    const join3 = async (name, cuts, chapters = false) => {
      const files = [];
      for (const [i, [from, to]] of cuts.entries()) {
        const file = at(`${name}-${i}`);
        const seek = from ? ["-ss", (from - 0.5) / FPS] : [];
        await ffmpeg([
          [...seek, "-i", film, "-map", "0:v", "-frames:v", to - from, "-vf", "setpts=PTS-STARTPTS"],
          [...(chapters ? [] : ["-map_chapters", -1]), ...X264, file],
        ]);
        files.push(file);
      }
      mkvmerge(
        "-o",
        at(name),
        files.flatMap((f, i) => (i ? ["+", f] : [f])),
        "-D",
        film,
      );
      return at(name);
    };
    const good = pairWrong(await join3("ถูก", RIGHT), once, count);
    say(!good.length, "แบ่งสามท่อนแล้วต่อถูก ต้องผ่าน", good.join(" · "));
    for (const [name, cuts] of Object.entries(WRONG)) {
      const found = pairWrong(await join3(name, cuts), once, count);
      say(found.length > 0, `${name} ต้องไม่ผ่าน`, found.join(" · "));
    }
    const twice = pairWrong(await join3("บทซ้ำ", RIGHT, true), once, count);
    say(twice.length > 0, "บทติดไปกับทุกท่อน ต้องไม่ผ่าน", twice.join(" · "));
    const late = at("เวลาเลื่อน");
    await ffmpeg([["-itsoffset", 0.04, "-i", once, "-map", "0:v", "-map", "0:a", "-c", "copy", late]]);
    const found = pairWrong(late, once, count);
    say(found.length > 0, "เวลาเลื่อนไปหนึ่งเฟรม ต้องไม่ผ่าน", found.join(" · "));
  } finally {
    rmSync(temp, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  }
  console.log(missed ? `\nตัวเทียบตัดสินผิด ${missed} แบบ` : "\nตัวเทียบตัดสินถูกทุกแบบ");
  return missed;
}
