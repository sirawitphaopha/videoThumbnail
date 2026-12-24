// Rust จำลองของหน้า encode ครบทุกคำสั่งในข้อตกลง 1.2 ถึง 1.5 คิวเดินได้จริง (BUGS ข้อ 1069 1074 1075 1105) · ใช้คู่กับ docs/mockups/theme-live-app.html
//   import { encodeSim, openEncode } from "./check-encode/sim.mjs";
//   const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
//   await openEncode(page, { seed: [{ file: "main" }, { file: "hdr10", state: "done" }] });
// ลองเร็ว ๆ แบบถ่ายภาพ node scripts/check-encode/sim.mjs [--shot=ไฟล์.png] [--dark] [--seed=main,hdr10:done,broken:fail] [--w=2560] [--h=1440]
//   ชั้นไฟล์ที่แปลง --shelf หรือ --shelf=adult · พันรายการ --many=1000
// สั่งจากหน้าเว็บทาง window.__enc
//   queue คิวตอนนี้ · calls คำสั่งทั้งหมดที่หน้าจอส่ง [{ cmd, args, ok }] · files รายชื่อไฟล์เทส files.main.path
//   hold = 40 ค้างทุกเรื่องที่ทำอยู่ไว้ที่ 40% · hold = null เดินต่อ · steps กี่จังหวะจบหนึ่งเรื่อง tick มิลลิวินาทีต่อจังหวะ
//   drives settings.encode disk trash powered exported · __pickNext คำตอบของกล่องเลือกไฟล์ครั้งถัดไป (ของระบบจำลองเดิม)
//   load([{ file: "main" }]) วางคิวใหม่ทั้งก้อนโดยไม่โหลดหน้า
//   shots ทุกครั้งที่ขอภาพตัวอย่าง [{ id, at, job, state, answer }] · previewWaits = [800, 50] หน่วงคำตอบทีละครั้ง · previewLate = true ตัวเก่ายกเลิกไม่ทัน · previewFail = "เหตุผล"
//   gpus ผลลองการ์ดจอ [{ id, ok, card, why }] gpuTries ลองไปกี่ครั้ง · partsWaits = [800, 50] หน่วงคำสั่งจริงทีละครั้ง · fails = { venc_parse: "เหตุผล" } ทำคำสั่งของชั้น 1.4 ให้ล้ม
//   shelfList() ไฟล์ที่แปลงทั้งสองหน้า · shelfLoad(shelfMany(1000)) วางพันรายการ · shelfLoad(shelfKinds()) กลับไปครบทุกแบบ (sim-shelf.mjs) · shelfBroken = "เหตุผล" อ่าน encodes.json ไม่ได้
//   ตัวเข้ารหัสต้นฉบับ exes: ["x265mod"] ที่เพิ่มไว้ก่อนเปิด · exeFiles.x265mod.path ให้กล่องเลือกไฟล์ · exeGone("x265mod") exeSwap exeBack ไฟล์หาย เปลี่ยนรุ่น กลับมา · exeHold = true ค้างขั้นที่ลองอยู่ (sim-exe.mjs)
//   ห้องลองค่า ใส่ lab: true ตอนเปิด ไม่ใส่คือไม่มีคำสั่ง lab_* cmp_* · วิธีสั่งอยู่ต้นไฟล์ ../check-lab/sim-lab.mjs · ถ่ายภาพเร็วใส่ --lab
//   ตั้งคะแนนให้หา crf กับหาเรื่องที่คุ้ม ใส่ aim: true ตอนเปิด ไม่ใส่คือไม่มีคำสั่งชั้นนั้น · วิธีสั่งอยู่ต้นไฟล์ sim-aim.mjs กับ sim-worth.mjs · ถ่ายภาพเร็วใส่ --aim
//   แบ่งท่อน ใส่ segment: true ตอนเปิดจึงแบ่งจริง ไม่ใส่คือตอบว่าไม่แบ่งทุกเรื่อง · วิธีสั่งอยู่ต้นไฟล์ sim-segment.mjs · ถ่ายภาพเร็วใส่ --segment
//   Dolby Vision กับ HDR10+ ไฟล์ disc dolby8 dolby5 plus กับความสว่างรายฉากในหน้า MediaInfo · วิธีสั่งอยู่ต้นไฟล์ sim-dynamic.mjs
//   หนังจากแผ่น discs กับไฟล์ stereo ที่มีป้ายสามมิติ · วิธีสั่งอยู่ต้นไฟล์ sim-disc.mjs
//   โหลดหน้าใหม่คือปิดแล้วเปิดโปรแกรม คิว ชุดของฉัน และค่าตั้งยังอยู่ · เรื่องที่ค้าง work กลับเป็น wait
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { still } from "../lib/still.mjs";
import { GPUS, advHost, simAdv } from "./sim-adv.mjs";
import { AIM_DEFAULTS, aimParts } from "./sim-aim.mjs";
import { AUTO_DEFAULTS, simAuto } from "./sim-auto.mjs";
import { DISC_DEFAULTS, simDisc } from "./sim-disc.mjs";
import { DYNAMIC_DEFAULTS, simDynamic } from "./sim-dynamic.mjs";
import { simCheck } from "./sim-check.mjs";
import { simDraw } from "./sim-draw.mjs";
import { EXES } from "./exe-files.mjs";
import { simExe } from "./sim-exe.mjs";
import { simFiles } from "./sim-files.mjs";
import { simFilesPicture } from "./sim-files-picture.mjs";
import { simItems } from "./sim-items.mjs";
import { simLook } from "./sim-look.mjs";
import { simPreview } from "./sim-preview.mjs";
import { simQueue } from "./sim-queue.mjs";
import { simRest } from "./sim-rest.mjs";
import { simSeed } from "./sim-seed.mjs";
import { SEGMENT_DEFAULTS, simSegment, simSegmentPlan } from "./sim-segment.mjs";
import { simShape } from "./sim-shape.mjs";
import { simLabCompare } from "../check-lab/sim-lab-compare.mjs";
import { simLab } from "../check-lab/sim-lab.mjs";
import { simScore } from "../check-lab/sim-score.mjs";
import { simShelf } from "./sim-shelf.mjs";
import { simShelfItems } from "./sim-shelf-items.mjs";
import { simShelfKinds } from "./sim-shelf-kinds.mjs";
import { simShelfMore } from "./sim-shelf-more.mjs";
import { encodeTable } from "./table.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");
export const APP = "http://localhost:1420/docs/mockups/theme-live-app.html";
export const PRESETS = JSON.parse(readFileSync(join(ROOT, "src/lib/encode/data/presets.json"), "utf8"));
export const TABLE = encodeTable();

/** ตัวกรองภาพที่ปิดทุกตัว ค่าตั้งต้นของ PictureFilters ฝั่ง Rust · ระดับ 1 ถึง 5 · สีทุกช่อง -100 ถึง 100 */
export const FILTERS_OFF = {
  scan: "",
  deint: "bwdif",
  double: false,
  onlyMarked: false,
  fps: { mode: "", value: "" },
  scaler: "lanczos",
  enlarge: false,
  noise: { kind: "", level: 2 },
  deband: 0,
  deblock: 0,
  sharpen: { kind: "", level: 2 },
  chroma: 0,
  color: {
    brightness: 0,
    contrast: 0,
    saturation: 0,
    gamma: 0,
    temperature: 0,
    shadows: [0, 0, 0],
    mids: [0, 0, 0],
    highs: [0, 0, 0],
    gray: false,
  },
  lut: "",
  rotate: 0,
  flip: "",
  pad: { top: 0, bottom: 0, left: 0, right: 0 },
  fadeIn: 0,
  fadeOut: 0,
  dedup: false,
  deflicker: false,
  deshake: false,
  logo: null,
  text: null,
  aspectX: 0.5,
};

const GB = 1e9;
const DEFAULTS = {
  /** เรื่องที่อยู่ในคิวตั้งแต่เปิด { file: ชื่อใน files หรือ path, preset, state, reading, spec, … ช่องอื่นของ EncodeItem } */
  seed: [],
  seedPreset: "matroska-h265-hq",
  settings: { encode: { dir: "D:\\Medikammer Encode", jobs: 1, priority: "idle" } },
  drives: [
    { root: "C:\\", free: 41 * GB, total: 476 * GB, app: true },
    { root: "D:\\", free: 512 * GB, total: 2000 * GB, app: false },
    { root: "E:\\", free: 1.2 * GB, total: 4000 * GB, app: false },
  ],
  /** ชุดของฉันที่มีอยู่ก่อน [{ id, name, spec }] */
  mine: [],
  /** ข้อความของคิวที่อ่านไฟล์ไม่ได้ */
  broken: null,
  /** รหัสโทนสี night คือมืด */
  tone: null,
  /** หน่วงคำตอบของ venc_queue ใช้ดูหน้าตอนกำลังโหลดคิว */
  queueMs: 0,
  /** ตรวจก่อนเริ่มนานเท่าไหร่ ใช้ดูตอนกำลังเตรียม */
  startMs: 0,
  readMs: 60,
  estimateMs: 300,
  /** หาขอบดำกับภาพสลับเส้นของหนึ่งเรื่อง · ตั้งนานไว้ดูตอนกำลังหา */
  lookMs: 80,
  /** ภาพตัวอย่างหนึ่งครั้ง · previewWaits ใช้ก่อนทีละตัว */
  previewMs: 40,
  previewWaits: [],
  previewLate: false,
  previewFail: null,
  /** หน้าตั้งค่าละเอียด · ลองการ์ดจอหนึ่งรอบ กับต่อคำสั่งจริงหนึ่งครั้ง */
  gpus: GPUS,
  gpuMs: 300,
  gpuTries: 0,
  partsMs: 15,
  partsWaits: [],
  fails: {},
  /** ไฟล์ที่แปลงแล้ว null คือครบทุกแบบ (sim-shelf-items.mjs shelfKinds) · อ่านรายการ อ่านรายละเอียด อ่านชั้นหนังใหม่ นานเท่าไหร่ */
  shelf: null,
  shelfBroken: null,
  shelfMs: 20,
  /** ค้างรายการไว้จนกว่าจะเป็นเท็จ ใช้ดูหน้าตอนกำลังโหลด */
  shelfHold: false,
  moreMs: 30,
  moreWaits: [],
  /** ไดรฟ์ที่หลับอยู่ตอบกลับหลังเปิดนานเท่านี้ · เรื่องที่ให้ปฏิเสธทุกคำสั่ง { เลขรายการ: เหตุผล } */
  wakeMs: 600_000,
  shelfRefuse: {},
  scanMs: 80,
  /** ปกเต็มที่เก็บไว้ left ยังไม่ได้เก็บอีกกี่เรื่อง · unused ที่ไม่มีใครใช้แล้ว */
  coversFull: { dir: "D:\\Medikammer\\covers-full", count: 412, bytes: 486_300_000, left: 37, on: true, trouble: null },
  coversUnused: { count: 25, bytes: 30_100_000 },
  /** ตัวเข้ารหัสต้นฉบับ exes ชื่อย่อใน exe-files.mjs ที่เพิ่มไว้ก่อนเปิด · exeMs ต่อหนึ่งขั้นของการลอง */
  exeFiles: EXES,
  exes: null,
  exeDefault: null,
  exeMs: 60,
  exeHold: false,
  /** ห้องลองค่ากับคะแนนทั้งไฟล์ (../check-lab/) · labMs ต่อหนึ่งระดับ scoreMs วัดทั้งไฟล์ · labSaved ฉากที่จำไว้ [{ id, name, from, to }] */
  lab: false,
  labMs: 150,
  labScenesMs: 40,
  labScenesFail: null,
  labHold: null,
  labFail: {},
  labScoreFail: {},
  labRefuse: null,
  labNotes: {},
  labSaved: [{ id: "s1", name: "ฉากดาวตก", from: 32.5, to: 41 }],
  scoreMs: 200,
  scoreHold: false,
  scoreFail: null,
  ...AIM_DEFAULTS,
  ...SEGMENT_DEFAULTS,
  ...DYNAMIC_DEFAULTS,
  ...DISC_DEFAULTS,
  ...AUTO_DEFAULTS,
  tick: 30,
  steps: 25,
  hold: null,
};

/** รันในหน้าเว็บก่อนสคริปต์อื่น ดักจังหวะที่ระบบจำลองวาง __TAURI_INTERNALS__ แล้วรับคำสั่งของระบบ encode ไว้เอง */
function install(S, parts) {
  Object.assign(S, {
    commands: {},
    calls: [],
    disk: new Set(),
    trash: [],
    powered: null,
    exported: null,
    trashFail: null,
  });
  window.__enc = S;
  window.__allPages = true;
  let real;
  Object.defineProperty(window, "__TAURI_INTERNALS__", {
    configurable: true,
    get: () => real,
    set(bridge) {
      real = bridge;
      const base = bridge.invoke;
      S.base = (cmd, args) => base(cmd, args);
      bridge.invoke = async (cmd, args = {}) => {
        const call = { cmd, args, ok: null };
        S.calls.push(call);
        try {
          const f = S.commands[cmd],
            r = f ? structuredClone(await f(structuredClone(args))) : await base(cmd, args);
          call.ok = true;
          return r ?? null;
        } catch (e) {
          call.ok = false;
          throw e;
        }
      };
      for (const part of parts) part(S);
      S.open();
    },
  });
}

/** หน้าจอรู้จักช่อง exe แล้ว · ยังไม่รู้จัก ต้องไม่ส่งช่องใหม่ไปให้ ไม่งั้นหน้าจอนับว่าค่าต่างจากชุด */
const hasExe = () => /^\s*exe\??: string/m.test(readFileSync(join(ROOT, "src/lib/api/vencode.ts"), "utf8"));

/** ใส่ Rust จำลองลงในหน้า เรียกก่อน page.goto */
export async function encodeSim(page, options = {}) {
  const cfg = { ...DEFAULTS, ...options };
  delete cfg.url;
  cfg.exeOn = !!cfg.exes || hasExe();
  cfg.settings = { encode: { ...DEFAULTS.settings.encode, ...options.encode } };
  const parts = [
    simFiles,
    simFilesPicture,
    simShape,
    simCheck,
    simItems,
    simQueue,
    simSeed,
    simRest,
    simLook,
    simDraw,
    simPreview,
    simAdv,
    simShelfItems,
    simShelfKinds,
    simShelfMore,
    simShelf,
    simExe,
    // ปิดไว้เป็นค่าตั้งต้น ตัวตรวจอื่นได้ Rust จำลองชุดเดิมทุกคำสั่ง
    ...(cfg.lab ? [simLabCompare, simScore, simLab] : []),
    ...aimParts(cfg),
    simSegmentPlan,
    simSegment,
    simDynamic,
    simDisc,
    simAuto,
  ]
    .map(String)
    .join(",\n");
  const data = JSON.stringify({ ...cfg, table: TABLE, presets: PRESETS, filtersOff: FILTERS_OFF });
  await advHost(page);
  await page.addInitScript({ content: `(${install})(${data}, [${parts}]);` });
}

/** เปิดโปรแกรมจำลองแล้วกดเข้าหน้า encode รอจนคิวขึ้น */
export async function openEncode(page, options = {}) {
  await encodeSim(page, options);
  await page.goto(options.url ?? APP);
  await enterEncode(page);
}
export async function enterEncode(page) {
  await still(page);
  await page.click('[data-nav="encode"]');
  await page.waitForSelector("[data-encodepage]", { state: "visible" });
}
/** เปิดโปรแกรมจำลองแล้วกดเข้าชั้นไฟล์ที่แปลง ทั่วไปหรือผู้ใหญ่ */
export async function openShelf(page, { adult = false, ...options } = {}) {
  await encodeSim(page, options);
  await page.goto(options.url ?? APP);
  await enterShelf(page, adult);
}
/** เปิดหัวข้อหนึ่งในหน้าตั้งค่า */
export async function enterSettings(page, section) {
  await still(page);
  await page.click('[data-nav="settings"]');
  await page.click(`[data-setnav="${section}"]`);
}
export async function enterShelf(page, adult = false) {
  await still(page);
  await page.click(`[data-nav="${adult ? "encadult" : "encshelf"}"]`);
  await page.waitForSelector(`[data-encshelf="${adult ? "adult" : "normal"}"]`, { state: "visible" });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0";
  const { chromium } = await import("playwright");
  const option = (name, or) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? or;
  const seed = option("seed", "main,hdr10:done,broken:fail,vertical:work,long")
    .split(",")
    .filter(Boolean)
    .map((s) => ({ file: s.split(":")[0], state: s.split(":")[1] ?? "wait" }));
  const browser = await chromium.launch();
  const page = await browser.newPage({
    viewport: { width: Number(option("w", 1280)), height: Number(option("h", 800)) },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const tone = process.argv.includes("--dark") ? "night" : null,
    adult = option("shelf") === "adult",
    shelf = adult || process.argv.includes("--shelf"),
    many = Number(option("many", 0)),
    exes = option("exes")?.split(",").filter(Boolean) ?? null,
    section = option("settings");
  if (shelf) await openShelf(page, { adult, tone });
  else
    await openEncode(page, {
      seed,
      hold: 40,
      tone,
      exes,
      lab: process.argv.includes("--lab"),
      aim: process.argv.includes("--aim"),
      segment: process.argv.includes("--segment"),
    });
  if (section) await enterSettings(page, section);
  if (many)
    await page.evaluate(([n, adult]) => window.__enc.shelfLoad(window.__enc.shelfMany(n, adult)), [many, adult]);
  await page.waitForTimeout(800);
  const out = option("shot", `test-media/ผลเทส/encode-คืนนี้/${shelf ? "ภาพ-1.5" : "ภาพ-1.2"}/ลอง.png`);
  await page.screenshot({ path: out });
  const state = await page.evaluate(
    (shelf) =>
      shelf
        ? window.__enc
            .shelfList()
            .slice(0, 40)
            .map((x) => `${x.id} · ${x.title.slice(0, 40)}`)
        : window.__enc.queue.items.map((i) => `${i.title} · ${i.state}`),
    shelf,
  );
  console.log(state.join("\n"), `\nภาพ ${out}`, errors.length ? `\nหน้าล้ม ${errors.join(" | ")}` : "");
  await browser.close();
}
