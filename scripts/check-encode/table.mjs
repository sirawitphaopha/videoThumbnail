// ตารางตัวเข้ารหัสกับกล่องไฟล์ อ่านจากโค้ด Rust ตรง ๆ (BUGS ข้อ 1069) · Rust จำลองใช้แทนคำตอบของ venc_codecs เพิ่มหรือแก้แถวฝั่ง Rust แล้วไม่ต้องแก้ที่นี่
// ตารางของ Rust เขียนเป็นค่าคงที่ล้วน เปลี่ยนเครื่องหมายไม่กี่ตัวก็เป็น JavaScript อ่านด้วยตัวแปลของ node ได้เลย
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";

const RUST = join(dirname(fileURLToPath(import.meta.url)), "../../src-tauri/src/vencode");
const read = (file) => readFileSync(join(RUST, file), "utf8").replaceAll("\r\n", "\n");

/** ช่องที่ Rust ไม่ส่งให้หน้าจอ (serde skip) */
const INSIDE = ["quality", "pixels", "raw_muxer", "muxer", "ways"];
const camel = (name) => name.replace(/_(\w)/g, (_, c) => c.toUpperCase());

/** คำของวิธีคุมคุณภาพ ชื่อใน Rust → คำที่หน้าจอได้ เช่น Crf → crf (choice.rs) */
const MODES = Object.fromEntries(
  [
    ...read("choice.rs")
      .split("RateMode {")[1]
      .split("\n    }")[0]
      .matchAll(/(\w+) = "(\w+)"/g),
  ].map((m) => [m[1], m[2]]),
);

/** ค่าคงที่ของ Rust เป็นข้อความ JavaScript · const fn ข้ามไป ตัวแทนอยู่ใน HELPERS */
const toJs = (rust) =>
  rust
    .replace(/^use .*;$/gm, "")
    .replace(/^(pub(\(super\))? )?const fn [\s\S]*?^}$/gm, "")
    .replace(/^(pub(\(super\))? )?const (\w+): [^=]+ =/gm, "const $3 =")
    .replaceAll("codec_gpu::", "")
    .replace(/\bRateMode::(\w+)/g, (_, name) => JSON.stringify(MODES[name]))
    .replace(/\bLossless::Option\(("[^"]*")\)/g, "$1")
    .replace(/\b(Quality|Pixels|Lossless)::(\w+)/g, '"$2"')
    .replace(/\b(Codec|CrfRange|Container|Ways) \{/g, "{")
    .replaceAll("&[", "[")
    .replace(/\.\.(\w+(?:\([^)]*\))?)/g, "base: $1");

/** ..BASE ของ Rust เติมเฉพาะช่องที่ไม่ได้เขียน ตรงข้ามกับ ... ของ JavaScript จึงเก็บไว้ในช่อง base แล้วค่อยรวมตอนอ่านจบ */
const HELPERS = `
const flat = ({ base, ...own }) => ({ ...(base ? flat(base) : {}), ...own });
const None = null, Some = (x) => x;
const crf = (min, max, def) => {
  const range = { min, max, default: def, step: 1, higher_is_better: false };
  return Object.defineProperty(range, "by", { value: (step) => ({ ...range, step }) });
};
const on = (card, picture) => {
  const { format, codec, containers, raw_ext, raw_why, raw_muxer, hdr } = flat(picture);
  return { ...flat(card), format, codec, containers, raw_ext, raw_why, raw_muxer, hdr };
};
`;

/** ของใน pub const <ชื่อ>: [..] = [ … ]; แยกออกมา ตัวแถวการ์ดจออ้างค่าของไฟล์ตาราง และตารางอ้างแถวการ์ดจอ จึงต้องวางตารางไว้ท้ายสุด */
function splitTable(text, name) {
  const at = text.indexOf(`pub const ${name}:`),
    end = text.indexOf("\n];", at) + 3;
  if (at < 0 || end < 3) throw new Error(`หาตาราง ${name} ในโค้ด Rust ไม่เจอ`);
  return { rest: text.slice(0, at) + text.slice(end), table: text.slice(at, end) };
}

const outside = (row) =>
  Object.fromEntries(
    Object.entries(row)
      .filter(([k]) => !INSIDE.includes(k))
      .map(([k, v]) => [camel(k), k === "crf" ? outside(v) : v]),
  );

/** ตรงกับ EncodeTable ใน src/lib/api/vencode.ts */
export function encodeTable() {
  const { rest, table } = splitTable(read("codec_table.rs"), "CODECS"),
    boxes = read("containers.rs"),
    box = boxes.slice(boxes.indexOf("const RAW:"), boxes.indexOf("pub fn find")),
    js = [rest, read("codec_gpu.rs"), table].map(toJs).join("\n"),
    codecs = runInNewContext(`(() => {${HELPERS}${js}\nreturn CODECS.map(flat);})()`),
    containers = runInNewContext(`(() => {${HELPERS}${toJs(box)}\nreturn CONTAINERS.map(flat);})()`);
  const out = { codecs: [...codecs].map(outside), containers: [...containers].map(outside) };
  const empty = [...out.codecs, ...out.containers].filter((r) => !r.id || !r.label);
  if (out.codecs.length < 20 || out.containers.length < 8 || empty.length)
    throw new Error(`อ่านตารางจาก Rust ได้ไม่ครบ ตัวเข้ารหัส ${out.codecs.length} กล่องไฟล์ ${out.containers.length}`);
  return JSON.parse(JSON.stringify(out));
}
