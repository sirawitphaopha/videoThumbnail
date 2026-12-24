// Rust จำลองของการตัด รวม และรายการเสมือน (แผน encode ชั้น 2.5) · ต่อบน Rust จำลองของฉาก check-scene/sim.mjs และของหน้า encode check-encode/sim.mjs
// มีคิว ชุดตั้งต้น หน้าตั้งค่าละเอียด และชั้นไฟล์ที่แปลงครบ ส่งงานแล้วกดไปดูที่หน้านั้นต่อได้
//   import { openJoin } from "./check-scene-join/sim.mjs";
//   const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
//   await openJoin(page, { url, tone: "night" }); เปิดหน้าฉาก มีสองเรื่อง ดาวเหนือ 6 ฉาก กับ Harbor Lights 2 ฉาก
// ลองเร็ว ๆ แบบถ่ายภาพ ไม่ต้องเปิด vite
//   node scripts/check-scene-join/sim.mjs [--shot=ไฟล์.png] [--dark] [--w=2560] [--h=1440] [--click=css,css]
// สั่งจากหน้าเว็บทาง window.__join
//   odd = { over: { size: "3840 × 2160" } } ฉากนี้ต่อตรง ๆ ไม่ได้ ครบทุกเหตุผลอยู่ ODD ใน sim-films.mjs · noCopy = ["tiny"] ตัดแบบไม่เข้ารหัสใหม่ไม่ได้
//   late = { over: 2 } จบตรงเฟรมไม่ได้ ปลายช้าลงสองเฟรม
//   lost = [ที่อยู่หนัง] หาหนังไม่เจอ · vanish = 0.5 หนังหายตอนทำไปครึ่งทาง · hold = 0.4 ค้างไว้ที่ 40% · hold = null เดินต่อ
//   wait = { scene_cut_plan: true } ยังไม่ตอบ ใส่รหัสฉากแทน true คือค้างเฉพาะฉากนั้น · wait = {} ตอบ
//   truth(id) joinTruth(ids) คำตอบที่ถูก · lists() รายการเสมือน · disk() ไฟล์ที่ทำแล้ว · trash ที่อยู่ในถังขยะ · temp ไฟล์ที่ทำค้าง
// คำสั่งที่หน้าจอส่งอยู่ window.__scene.calls · ทำคำสั่งไหนให้ล้ม window.__scene.fails = { scene_cut: "เหตุผล" } · คิวอยู่ window.__enc.queue
import { pathToFileURL } from "node:url";
import { encodeSim } from "../check-encode/sim.mjs";
import { APP, FILM, sceneSim } from "../check-scene/sim.mjs";
import { still } from "../lib/still.mjs";
import { simJoin } from "./sim-commands.mjs";
import { simDoor } from "./sim-door.mjs";
import { FILMS, NAMES, both } from "./sim-films.mjs";
import { simPlans } from "./sim-plans.mjs";

const DEFAULTS = {
  films: FILMS,
  /** รายการเสมือนที่มีอยู่ก่อน สร้างด้วย listOf ใน sim-films.mjs */
  lists: [],
  odd: {},
  lost: [],
  noCopy: [],
  late: {},
  /** งานหนึ่งงานเดินกี่จังหวะ จังหวะละกี่มิลลิวินาที */
  steps: 10,
  stepMs: 25,
  hold: null,
  vanish: null,
  wait: {},
};
const MINE = Object.keys(DEFAULTS);

/** ใส่ Rust จำลองสามชั้นลงในหน้า เรียกก่อน page.goto · ช่องที่ไม่รู้จักเป็นของ Rust จำลองของฉาก */
export async function joinSim(page, options = {}) {
  const mine = Object.fromEntries(MINE.map((k) => [k, options[k] ?? DEFAULTS[k]])),
    rest = Object.fromEntries(Object.entries(options).filter(([k]) => !MINE.includes(k)));
  await encodeSim(page);
  // สองตัวจำลองจองประตูเดียวกัน จำของหน้า encode ไว้ให้ simDoor เรียกต่อกัน
  await page.addInitScript(() => {
    window.__simBelow = Object.getOwnPropertyDescriptor(window, "__TAURI_INTERNALS__");
  });
  await sceneSim(page, { scenes: both(), ...rest });
  await page.addInitScript({
    content: `((S, film) => {
  (${simPlans})(S, film, ${JSON.stringify(NAMES)});
  (${simJoin})(S, film);
  (${simDoor})();
})(${JSON.stringify(mine)}, ${JSON.stringify(FILM)});`,
  });
}

/** เปิดโปรแกรมจำลองแล้วกดเข้าหน้าฉาก */
export async function openJoin(page, { url = APP, ...options } = {}) {
  await joinSim(page, options);
  await page.goto(url);
  await enterScene(page);
}
export async function enterScene(page) {
  await still(page);
  await page.click('[data-nav="scene"]');
  await page.waitForSelector("[data-scenepage] [data-sp-row]", { state: "visible" });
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
    }),
    errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await openJoin(page, { url: mirror.url, tone: process.argv.includes("--dark") ? "night" : null });
  for (const css of option("click", "").split(",").filter(Boolean)) {
    await page.locator(`${css}:visible`).first().click();
    await page.waitForTimeout(400);
  }
  const out = option("shot", "test-media/ผลเทส/encode-คืนนี้/ภาพ-2.5/ลอง.png");
  await page.screenshot({ path: out });
  const calls = await page.evaluate(() =>
    window.__scene.calls
      .filter((c) => /^scene_(cut|join|stop|lists|list_)/.test(c.cmd))
      .map((c) => `${c.cmd} ${c.ok ? "ได้" : "ไม่ได้"}`),
  );
  console.log(`คำสั่งที่หน้าจอส่ง ${calls.join("  ") || "ไม่มี"}\nภาพ ${out}`);
  if (errors.length) console.log(`หน้าล้ม ${errors.join(" | ")}`);
  await browser.close();
  mirror.close();
}
