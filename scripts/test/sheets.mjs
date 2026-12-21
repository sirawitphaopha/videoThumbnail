// รวมภาพที่ตัวตรวจถ่ายเป็นแผ่นละ 9 ภาพ ไว้ไล่ดูด้วยตาก่อนบอกว่าผ่าน (BUGS ข้อ 834 852)
import { spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { ROOT, git } from "../lib/edited-files.mjs";

const W = 640,
  H = 420,
  PER = 9;

/** ได้ที่อยู่ของแผ่นกลับไป เรียงตามลำดับภาพ ซ้ายไปขวา บนลงล่าง */
export function sheets(images, dir) {
  mkdirSync(dir, { recursive: true });
  const out = [];
  for (let k = 0; k < images.length; k += PER) {
    const part = images.slice(k, k + PER),
      to = join(dir, `แผ่น-${String(k / PER + 1).padStart(2, "0")}.png`);
    const fit = part.map(
      (_, i) =>
        `[${i}:v]scale=${W - 8}:${H - 8}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:gray,setsar=1,format=rgb24[v${i}]`,
    );
    const at = part.map((_, i) => `${(i % 3) * W}_${Math.floor(i / 3) * H}`).join("|");
    const join9 =
      part.length > 1
        ? `${part.map((_, i) => `[v${i}]`).join("")}xstack=inputs=${part.length}:layout=${at}:fill=gray[o]`
        : "[v0]null[o]";
    const r = spawnSync(
      join(ROOT, "src-tauri/tools/ffmpeg.exe"),
      [
        "-v",
        "error",
        "-y",
        ...part.flatMap((f) => ["-i", f]),
        "-filter_complex",
        [...fit, join9].join(";"),
        "-map",
        "[o]",
        "-frames:v",
        "1",
        to,
      ],
      { windowsHide: true, encoding: "utf8" },
    );
    if (r.status !== 0) throw new Error(`รวมภาพไม่สำเร็จ ${r.stderr.trim().split("\n")[0]}`);
    out.push(to);
  }
  return out;
}

/** รวมภาพเป็นแผ่นไว้ดู แล้วคืนภาพเดิมใน git · ภาพใหม่อาจติดชื่อหนังจริง ห้ามค้างรอขึ้น git (BUGS ข้อ 852.1)
    dirty คือไฟล์ที่แก้ค้างอยู่ก่อนเทส ไม่แตะ */
export function look(shots, dirty, to, note, { run = git, merge = sheets, log = console.log } = {}) {
  if (!shots.length) return;
  try {
    log(`ภาพที่ถ่าย ${shots.length} ภาพ รวมเป็น ${merge(shots, to).length} แผ่น ต้องเปิดดูทุกแผ่นก่อนบอกว่าผ่าน ${to}`);
  } catch (e) {
    note("รวมภาพไว้ดู", false, e.message);
  }
  const image = (f) => /\.(png|jpe?g)$/i.test(f);
  const back = run("diff", "--name-only", "--", "docs").filter((f) => image(f) && !dirty.includes(f));
  if (back.length) run("checkout", "--", ...back);
  const left = run("ls-files", "--others", "--exclude-standard", "--", "docs").filter(
    (f) => image(f) && shots.some((x) => x.replaceAll("\\", "/").endsWith(f)),
  );
  if (left.length)
    note("ภาพใหม่ที่ยังไม่อยู่ใน git", false, `${left.length} ภาพ ดูก่อนว่าติดชื่อหนังจริงไหม ${left.slice(0, 3).join(" ")}`);
}
