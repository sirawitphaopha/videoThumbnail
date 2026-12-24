// Rust จำลองของหน้าเทียบเฟรม ครบทุกคำสั่ง cmp_* ในข้อตกลง 4.1 (แผน encode ชั้น 4.1) · ต่อบน Rust จำลองของฉาก check-scene/sim.mjs
//   import { openCompare } from "./check-compare/sim.mjs";
//   const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.25 });
//   await openCompare(page, { files: ["main", "x265", "small"], at: 48 });
// ลองเร็ว ๆ แบบถ่ายภาพ ไม่ต้องเปิด vite
//   node scripts/check-compare/sim.mjs [--files=main,x265,small,web] [--shot=ไฟล์.png] [--dark] [--w=2560] [--h=1440] [--dpr=1.25] [--at=48] [--click=css,css]
// ชื่อไฟล์ตัวอย่างอยู่ sim-files.mjs main x265 small web tv cut crop hdr fakehdr stranger broken
// สั่งจากหน้าเว็บทาง window.__cmp
//   go({ files: [{ path, id }], at }) เปิดหน้าเทียบอีกรอบ · about(ที่อยู่ภาพ) ภาพนั้นของไฟล์ไหน เฟรมไหนของต้นฉบับ · sets() ชุดที่บันทึก
//   shots ทุกครั้งที่ขอภาพ [{ path, at, state: wait | ok | cancelled | fail }] · frameMs openMs pickMs matchMs diffMs นานเท่าไหร่
//   slow = [{ path, at, ms }] หน่วงเฉพาะไฟล์หรือเวลานั้น · late = true คำขอเก่ายกเลิกไม่ทัน ตอบมาทีหลัง
//   scored ทุกครั้งที่วัดคะแนนทั้งไฟล์ [{ ask, answer }] · scoreHold = true ค้างกลางทาง · scoreFail = "เหตุผล"
//   converted: ["x265"] ใส่ตอนเปิด ไฟล์พวกนี้อยู่ในชั้นไฟล์ที่แปลง · gone = [path] ไฟล์หายกลางทาง · types = { [path]: "B" } บังคับชนิดเฟรม · broken = "เหตุผล" อ่าน compares.json ไม่ได้
// คำสั่งที่หน้าจอส่งอยู่ window.__scene.calls · ทำคำสั่งไหนให้ล้ม window.__scene.fails = { cmp_pick: "เหตุผล" } · โหลดหน้าใหม่คือปิดแล้วเปิดโปรแกรม ชุดกับ offset ที่จำไว้ยังอยู่
import { pathToFileURL } from "node:url";
import { APP, sceneSim } from "../check-scene/sim.mjs";
import { still } from "../lib/still.mjs";
import { enterCompare } from "./enter.mjs";
import { simCommands } from "./sim-commands.mjs";
import { simSets } from "./sim-sets.mjs";
import { MARK, simDraw } from "./sim-draw.mjs";
import { FILES, SECONDS, pathOf } from "./sim-files.mjs";
import { simScore } from "../check-lab/sim-score.mjs";

const DEFAULTS = {
  seconds: SECONDS,
  likes: [100, 612, 1210.5],
  frameMs: 25,
  openMs: 40,
  pickMs: 60,
  matchMs: 120,
  diffMs: 25,
  slow: [],
  late: false,
  gone: [],
  types: {},
  broken: null,
  /** ไฟล์ตัวอย่างที่อยู่ในชั้นไฟล์ที่แปลง */
  converted: [],
  /** วัดคะแนนทั้งไฟล์ (../check-lab/sim-score.mjs) · scoreHold ค้างกลางทาง scoreFail ข้อความที่วัดไม่ได้ */
  scoreMs: 200,
  scoreHold: false,
  scoreFail: null,
};

/** รันในหน้าเว็บก่อนสคริปต์อื่น */
function install(S, mark, draw, sets, commands, score, enter) {
  draw(S, mark);
  sets(S);
  commands(S);
  // เสียไปแค่ไหนดูจากความหยาบที่วาดไว้ ต้นฉบับไม่เสีย
  S.filmOf = (path) => {
    const { facts, seconds, coarse = 1 } = S.files.find((f) => f.path === path),
      truth = S.truth(path);
    return { seconds: seconds ?? S.seconds - truth, fps: facts.fps, loss: (coarse - 1) * 1.6, truth };
  };
  score(S);
  Object.assign(S.commands, S.scoreCommands);
  S.go = enter;
  window.__cmp = S;
  window.__simMore = { ...window.__simMore, ...S.commands };
}

/** ใส่ Rust จำลองลงในหน้า เรียกก่อน page.goto · tone "night" โหมดมืด */
export async function compareSim(page, { tone, fails, converted = [], ...options } = {}) {
  const data = JSON.stringify({
    ...DEFAULTS,
    ...options,
    converted: converted.map(pathOf),
    files: Object.values(FILES),
  });
  await page.addInitScript({
    content: `(${install})(${data}, ${JSON.stringify(MARK)}, ${simDraw}, ${simSets}, ${simCommands}, ${simScore}, ${enterCompare});`,
  });
  await sceneSim(page, { tone, ...(fails && { fails }) });
}
/** ชื่อเรียกใน sim-files.mjs เป็นที่อยู่ไฟล์ที่ส่งให้หน้าจอ */
export const reqOf = (files, at) => ({
  files: files.map((key) => ({ path: pathOf(key), ...(FILES[key]?.id && { id: FILES[key].id }) })),
  ...(at !== undefined && { at }),
});

/** เปิดโปรแกรมจำลองแล้วเข้าหน้าเทียบ */
export async function openCompare(page, { url = APP, files = ["main", "x265"], at, ...options } = {}) {
  await compareSim(page, options);
  await page.goto(url);
  await still(page);
  await page.evaluate((req) => window.__cmp.go(req), reqOf(files, at));
  await page.waitForSelector("[data-comparepage]", { state: "attached" });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await import("../lib/browsers.mjs");
  const { chromium } = await import("playwright"),
    { openMirror } = await import("../check-encode/mirror.mjs"),
    option = (name, or) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? or,
    mirror = await openMirror(),
    browser = await chromium.launch({ args: [`--explicitly-allowed-ports=${new URL(mirror.url).port}`] }),
    page = await browser.newPage({
      viewport: { width: Number(option("w", 1280)), height: Number(option("h", 800)) },
      deviceScaleFactor: Number(option("dpr", 1)),
    }),
    errors = [],
    at = option("at");
  page.on("pageerror", (e) => errors.push(e.message));
  await openCompare(page, {
    url: mirror.url,
    files: option("files", "main,x265,small").split(","),
    tone: process.argv.includes("--dark") ? "night" : null,
    ...(at && { at: Number(at) }),
  });
  await page.waitForTimeout(1200);
  for (const css of option("click", "").split(",").filter(Boolean)) {
    await page.locator(`${css}:visible`).first().click();
    await page.waitForTimeout(400);
  }
  const out = option("shot", "test-media/ผลเทส/encode-คืนนี้/ภาพ-4.1/ลอง.png");
  await page.screenshot({ path: out });
  const calls = await page.evaluate(() =>
    window.__scene.calls.filter((c) => c.cmd.startsWith("cmp_")).map((c) => `${c.cmd} ${c.ok ? "ได้" : "ไม่ได้"}`),
  );
  console.log(`คำสั่งที่หน้าจอส่ง ${calls.join(" · ") || "ไม่มี"}\nภาพ ${out}`);
  if (errors.length) console.log(`หน้าล้ม ${errors.join(" | ")}`);
  await browser.close();
  mirror.close();
}
