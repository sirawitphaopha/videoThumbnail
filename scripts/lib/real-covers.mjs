// ปกหนังจริงในเครื่องสำหรับตัวตรวจหน้าจำลอง หยิบจากที่เก็บปกของโปรแกรมตอนรัน (BUGS ข้อ 819 พี่กัน "ใช้ของจริงสิ เเล้วจะเทสภาพที่ไม่ใช่ปกทำไม")
// รูปไม่อยู่ในโปรเจกต์ ไม่มีรหัสเรื่องในโค้ด ย่อขยายไปไว้ที่ชั่วคราวของเครื่อง · ถ่ายภาพหน้าจอผ่าน blurred เท่านั้น
// เครื่องที่ไม่มีปกเลย (เครื่องคลาวด์) ใช้รูปแทนสองสี แล้วบอกไว้ในผลตรวจ
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const FF = "src-tauri/tools/ffmpeg.exe",
  OUT = join(tmpdir(), "medikammer-check-covers");
const read = () => {
  try {
    return Object.values(
      JSON.parse(
        readFileSync(join(process.env.LOCALAPPDATA ?? "", "com.pkh.medikammer/jav_covers/covers.json"), "utf8"),
      ),
    );
  } catch {
    return [];
  }
};
/** ใบใหญ่สุดของแต่ละเรื่อง แยกตามที่เครตบอกว่ามีสันไหม */
const pick = (want) =>
  read().flatMap((r) =>
    (r.cands ?? [])
      .filter((c) => want(c.look?.kind) && existsSync(c.path))
      .sort((a, b) => b.w - a.w)
      .slice(0, 1),
  );
const KINDS = { spine: (k) => k === "spine", flat: (k) => k && k !== "spine" };
const FILTER = { full: "", front: "crop=iw*0.474:ih:iw*0.526:0," };

/** ที่อยู่ไฟล์ปกจริงขนาดที่ขอ · n ใบที่เท่าไหร่ · part front เอาแค่ปกหน้า · ไม่มีปกในเครื่องได้ null */
function file(kind, n, w, h, part) {
  const all = pick(KINDS[kind]),
    src = all.length ? all[n % all.length].path : null;
  if (!src || !existsSync(FF)) return null;
  mkdirSync(OUT, { recursive: true });
  const out = join(OUT, `${kind}-${n}-${part}-${w}x${h}.jpg`);
  execFileSync(
    FF,
    [
      "-v",
      "error",
      "-y",
      "-i",
      src,
      "-vf",
      `${FILTER[part]}scale=${w}:${h}`,
      "-frames:v",
      "1",
      "-update",
      "1",
      "-q:v",
      "2",
      out,
    ],
    { windowsHide: true },
  );
  return out;
}
const stand = (w, h) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#d8a"/><rect x="${w * 0.5}" width="${w * 0.5}" height="${h}" fill="#6a8"/></svg>`;

/** เสิร์ฟปกให้หน้าจำลอง map คือ ชื่อรูปในหน้า → { kind, n, w, h, part } · เรียกก่อนเปิดหน้า */
export async function serveCovers(page, map) {
  for (const [name, { kind = "spine", n = 0, w, h, part = "full" }] of Object.entries(map)) {
    const f = file(kind, n, w, h, part);
    if (!f) console.log(`ℹ️ ไม่มีปกจริงในเครื่อง ${name} ใช้รูปแทน`);
    await page.route(`**/${name}*`, (r) =>
      r.fulfill(
        f ? { contentType: "image/jpeg", body: readFileSync(f) } : { contentType: "image/svg+xml", body: stand(w, h) },
      ),
    );
  }
}
/** ถ่ายภาพโดยเบลอรูปปกเฉพาะตอนถ่าย */
export async function blurred(page, shoot) {
  const tag = await page.addStyleTag({
    content: "img, canvas, [style*='background-image'] { filter: blur(14px) !important; }",
  });
  try {
    return await shoot();
  } finally {
    await tag.evaluate((e) => e.remove());
  }
}
