// ค่าทุกตัวที่ ffmpeg ที่แนบรับจากตัวเข้ารหัสของการ์ดจอ อ่านจาก ffmpeg -h ไม่พิมพ์มือ (BUGS ข้อ 1075)
// ใช้: node scripts/make-encode-fields/gpu-options.mjs เขียน docs/research/encode/data/gpu-options.json · รันใหม่เมื่ออัปเดต ffmpeg
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const IDS = ["nvenc", "amf", "qsv"].flatMap((card) => ["hevc", "h264", "av1"].map((kind) => `${kind}_${card}`));
const HEAD = /^ {2}-(\S+)\s+<(\w+)>\s+\S+\s*(.*)$/,
  CHOICE = /^ {5}(\S+)\s+(-?\d+)?\s*[E.][D.][F.][VAS.]\S*\s*(.*)$/;

function options(id) {
  const { stdout } = spawnSync("src-tauri/tools/ffmpeg.exe", ["-hide_banner", "-h", `encoder=${id}`], {
    encoding: "utf8",
    windowsHide: true,
  });
  const out = [];
  for (const line of stdout.split(/\r?\n/)) {
    const head = HEAD.exec(line);
    if (head) {
      const [, name, type, rest] = head,
        span = /\(from (\S+) to (\S+)\)/.exec(rest),
        // บางค่าเขียน (default …) ซ้ำสองรอบ เอาตัวท้าย
        def = /.*\(default (.*?)\)\s*$/.exec(rest);
      out.push({
        name,
        type,
        help: rest.replace(/\s*\((?:from|default) .*$/, "").trim(),
        ...(span && { min: span[1], max: span[2] }),
        ...(def && { def: def[1].replace(/^"|"$/g, "") }),
        choices: [],
      });
      continue;
    }
    const pick = CHOICE.exec(line);
    if (pick && out.length) out.at(-1).choices.push({ value: pick[1], ...(pick[3] && { help: pick[3].trim() }) });
  }
  return out;
}

const all = Object.fromEntries(IDS.map((id) => [id, options(id)]));
writeFileSync("docs/research/encode/data/gpu-options.json", `${JSON.stringify(all, null, 1)}\n`);
console.log(IDS.map((id) => `${id} ${all[id].length}`).join(" · "));
