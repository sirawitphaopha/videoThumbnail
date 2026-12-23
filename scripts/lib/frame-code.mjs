// อ่านเลขเฟรมจากแถบบนภาพของไฟล์เทสระบบ encode บอกได้ว่าเฟรมหาย ซ้ำ หรือสลับ (BUGS ข้อ 1068)
// ใช้: node scripts/lib/frame-code.mjs <ไฟล์> [--from=0] [--to=1439] [--crop=กว้าง:สูง:ซ้าย:บน]
// แถบคือสี่เหลี่ยม 12 ช่องกลางภาพ 11 ช่องแรกเป็นบิตของเลขเฟรมจากบิตต่ำสุด ช่องสุดท้ายทำให้จำนวนช่องขาวเป็นเลขคี่
// จำนวนช่องขาวเป็นเลขคี่จึงมีทั้งขาวและดำในทุกเฟรม ใช้กลางระหว่างสองค่านั้นเป็นเกณฑ์ ภาพ HDR หรือภาพที่ปรับความสว่างแล้วก็อ่านได้
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

/** ตำแหน่งบนภาพสูง 1080 · ตัววาดอยู่ scripts/make-test-media/encode-scenes.mjs ใช้ค่าชุดเดียวกัน */
export const STRIP = { x: 768, y: 32, cell: 32, bits: 11, margin: 16, height: 1080 };

const TOOLS = join(dirname(fileURLToPath(import.meta.url)), "../../src-tauri/tools");
const CELLS = STRIP.bits + 1,
  /** ย่อแต่ละช่องเหลือกี่จุด อ่านเฉพาะจุดกลาง ขอบช่องที่เบลอจากการบีบไม่กวน */
  DOTS = 8,
  ROW = CELLS * DOTS;
/** ขาวกับดำห่างกันน้อยกว่านี้ถือว่าแถบไม่อยู่ในภาพ */
const MIN_CONTRAST = 24;

function run(tool, args) {
  const r = spawnSync(join(TOOLS, `${tool}.exe`), args, { windowsHide: true, maxBuffer: 2 ** 30 });
  if (r.status !== 0) throw new Error(`${tool} อ่านไฟล์ไม่ได้ ${r.error?.message ?? r.stderr.toString("utf8").trim()}`);
  return r.stdout;
}

/** ขนาดภาพของวิดีโอหลัก ไม่นับปก · AVIF เคลื่อนไหวมีภาพนิ่งหนึ่งเฟรมเป็นสายแรก ตัวเรื่องอยู่สายถัดไป จึงเอาสายที่เฟรมมากสุด */
function size(file) {
  const out = run("ffprobe", [
    "-v",
    "error",
    "-select_streams",
    "V",
    "-show_entries",
    "stream=width,height,nb_frames",
    "-of",
    "json",
    file,
  ]);
  const streams = JSON.parse(out).streams,
    counts = streams.map((s) => Number(s.nb_frames) || 0),
    at = counts.indexOf(Math.max(...counts)),
    { width, height } = streams[at];
  return { w: width, h: height, x: 0, y: 0, at };
}

function decode(cells) {
  const high = Math.max(...cells),
    low = Math.min(...cells);
  if (high - low < MIN_CONTRAST) return null;
  const bits = cells.map((v) => (v > (high + low) / 2 ? 1 : 0));
  if (bits.reduce((a, b) => a + b) % 2 === 0) return null;
  return bits.slice(0, STRIP.bits).reduce((n, b, k) => n + b * 2 ** k, 0);
}

/**
 * เลขเฟรมของทุกเฟรมตามลำดับที่เล่น เฟรมที่อ่านไม่ออกเป็น null
 * crop คือส่วนของภาพที่ความสูงเท่ากับภาพเดิมทั้งความสูง { w, h, x, y } ใช้กับชุดที่เติมขอบ ไม่ใส่คือทั้งภาพ
 */
export function readFrames(file, { crop } = {}) {
  const main = size(file),
    pic = crop ?? main,
    scale = pic.h / STRIP.height,
    // ปัดเป็นเลขคู่ ตัวตัดภาพ 4:2:0 เลื่อนได้ทีละสองจุด
    even = (n) => Math.round(n / 2) * 2,
    w = even(CELLS * STRIP.cell * scale),
    h = Math.max(2, even(STRIP.cell * scale)),
    x = even(pic.x + (pic.w - w) / 2),
    y = even(pic.y + STRIP.y * scale);
  const graph = `crop=${w}:${h}:${x}:${y}:exact=1,scale=${ROW}:${DOTS}:flags=area,format=gray`;
  // prettier-ignore
  const raw = run("ffmpeg", [
    "-hide_banner", "-nostdin", "-loglevel", "error", "-i", file, "-map", `0:V:${main.at}`,
    "-vf", graph, "-fps_mode", "passthrough", "-f", "rawvideo", "-",
  ]);
  const inner = [DOTS / 2 - 1, DOTS / 2];
  return Array.from({ length: raw.length / (ROW * DOTS) }, (_, frame) => {
    const at = frame * ROW * DOTS;
    return decode(
      Array.from({ length: CELLS }, (_, cell) => {
        const dots = inner.flatMap((row) => inner.map((col) => raw[at + row * ROW + cell * DOTS + col]));
        return dots.reduce((a, b) => a + b) / dots.length;
      }),
    );
  });
}

/** เทียบกับเฟรมที่ต้องได้ from ถึง to รวมเฟรมสุดท้าย · ok คือได้ครบ เรียง ไม่ซ้ำ ไม่เกิน และอ่านออกทุกเฟรม */
export function checkRun(list, { from = 0, to = 1439 } = {}) {
  const seen = new Map();
  for (const n of list) if (n !== null) seen.set(n, (seen.get(n) ?? 0) + 1);
  const wanted = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const result = {
    count: list.length,
    want: wanted.length,
    missing: wanted.filter((n) => !seen.has(n)),
    repeated: [...seen].filter(([, times]) => times > 1).map(([n]) => n),
    extra: [...seen.keys()].filter((n) => n < from || n > to),
    /** เฟรมที่เลขน้อยกว่าเฟรมก่อนหน้า */
    swapped: list.filter((n, i) => i > 0 && n !== null && list[i - 1] !== null && n < list[i - 1]),
    /** ลำดับในไฟล์ของเฟรมที่อ่านแถบไม่ออก */
    unreadable: list.flatMap((n, i) => (n === null ? [i] : [])),
  };
  const bad = ["missing", "repeated", "extra", "swapped", "unreadable"].some((k) => result[k].length);
  return { ok: !bad && result.count === result.want, ...result };
}

/** ผลเป็นข้อความบรรทัดเดียว */
export function describeRun(r) {
  const NAMES = { missing: "ขาด", repeated: "ซ้ำ", extra: "เกินช่วง", swapped: "สลับ", unreadable: "อ่านไม่ออก" };
  const parts = Object.entries(NAMES)
    .filter(([k]) => r[k].length)
    .map(([k, name]) => `${name} ${r[k].length} เฟรม (${r[k].slice(0, 6).join(" ")}${r[k].length > 6 ? " …" : ""})`);
  return `${r.count} เฟรม จาก ${r.want}${parts.length ? ` · ${parts.join(" · ")}` : r.ok ? " เรียงครบ ไม่ขาด ไม่ซ้ำ" : ""}`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [file] = process.argv.slice(2).filter((a) => !a.startsWith("--")),
    option = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
  if (!file) {
    console.log("ใช้: node scripts/lib/frame-code.mjs <ไฟล์> [--from=0] [--to=1439] [--crop=กว้าง:สูง:ซ้าย:บน]");
    process.exit(2);
  }
  const [w, h, x, y] = (option("crop") ?? "").split(":").map(Number);
  const result = checkRun(readFrames(file, h ? { crop: { w, h, x, y } } : {}), {
    from: Number(option("from") ?? 0),
    to: Number(option("to") ?? 1439),
  });
  console.log(`${result.ok ? "✓" : "✗"} ${describeRun(result)}`);
  process.exit(result.ok ? 0 : 1);
}
