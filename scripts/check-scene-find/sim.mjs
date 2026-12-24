// Rust จำลองของการหาฉากจากบทพูดและเล่นตามแท็ก (แผน encode ชั้น 2.6) · ต่อบน Rust จำลองของการตัดและรวม check-scene-join/sim.mjs โดยไม่แก้ไฟล์ของตัวนั้น
//   import { openFind } from "./check-scene-find/sim.mjs";
//   const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
//   await openFind(page, { url, tone: "night" }); เปิดหน้าฉากของดาวเหนือ · คลังทั่วไปห้าเรื่อง คลังผู้ใหญ่สามเรื่อง
// ลองเร็ว ๆ แบบถ่ายภาพ ไม่ต้องเปิด vite
//   node scripts/check-scene-find/sim.mjs [--shot=ไฟล์.png] [--dark] [--w=2560] [--h=1440] [--click=css,css] [--type=คำค้น] [--film=1]
// สั่งจากหน้าเว็บทาง window.__find
//   truth("ทะเล", { scope, adult }) คำตอบที่ถูก · state(false) สรุปของคลัง
//   edit(ที่อยู่หนัง, { tracks: [...] }) ไฟล์ซับเปลี่ยน · hold = true ค้างไว้ไม่อ่านต่อ · read(ที่อยู่หนัง) อ่านเรื่องที่ค้างให้จบ · wait = true ยังไม่ตอบคำค้น
// ตอนเปิด openFind(page, { unread: [ที่อยู่หนัง] }) เรื่องที่ยังไม่ได้อ่าน · films เปลี่ยนชุดหนังทั้งชุด · at เปิดเรื่องไหนไว้ที่วินาทีเท่าไหร่
// คำสั่งที่หน้าจอส่งอยู่ window.__scene.calls · ทำให้ล้มหรือช้า window.__scene.fails กับ waits · หนังหาย ใส่ lost ตอนเปิด แบบเดียวกับชั้น 2.5
import { pathToFileURL } from "node:url";
import { APP } from "../check-scene/sim.mjs";
import { joinSim } from "../check-scene-join/sim.mjs";
import { still } from "../lib/still.mjs";
import { simFind } from "./sim-commands.mjs";
import { ADULT_DIR, FILMS, NORTH_FILM, tagged } from "./sim-films.mjs";

const DEFAULTS = {
  films: FILMS,
  /** เรื่องที่ยังไม่ได้อ่านตอนเปิดโปรแกรม */
  unread: [],
  hold: false,
  wait: false,
  readMs: 120,
};

/** ใส่ Rust จำลองลงในหน้า เรียกก่อน page.goto · ช่องที่ไม่รู้จักเป็นของชั้นล่าง */
export async function findSim(page, options = {}) {
  const mine = Object.fromEntries(Object.keys(DEFAULTS).map((k) => [k, options[k] ?? DEFAULTS[k]])),
    rest = Object.fromEntries(Object.entries(options).filter(([k]) => !(k in DEFAULTS)));
  await joinSim(page, { scenes: tagged(), ...rest });
  await page.addInitScript({ content: `(${simFind})(${JSON.stringify(mine)}, ${JSON.stringify(ADULT_DIR)});` });
}

/** เปิดเรื่องนี้ในหน้าฉาก รอจนตารางเฟรมมา */
export async function show(page, { path, id }, seconds = 5) {
  await page.evaluate(([path, id, ms]) => window.__watchOpen(path, id, ms), [path, id, seconds * 1000]);
  await page.waitForFunction((path) => {
    const { movie, load } = window.__watch();
    return movie === path && load === "ok" && document.querySelector('[data-scenepage][data-state="ready"]');
  }, path);
}

/** เปิดโปรแกรมจำลองแล้วเข้าหน้าฉากของเรื่องหนึ่ง */
export async function openFind(page, { url = APP, film = NORTH_FILM, at, ...options } = {}) {
  await findSim(page, options);
  await page.goto(url);
  await still(page);
  await page.click('[data-nav="scene"]');
  await page.waitForSelector("[data-scenepage]", { state: "visible" });
  await show(page, film, at);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await import("../lib/browsers.mjs");
  const { chromium } = await import("playwright"),
    { openMirror } = await import("../check-encode/mirror.mjs"),
    option = (name, or) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? or,
    mirror = await openMirror(),
    browser = await chromium.launch({ args: [`--explicitly-allowed-ports=${new URL(mirror.url).port}`] }),
    page = await browser.newPage({ viewport: { width: Number(option("w", 1280)), height: Number(option("h", 800)) } }),
    errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await openFind(page, {
    url: mirror.url,
    tone: process.argv.includes("--dark") ? "night" : null,
    film: FILMS[Number(option("film", 0))],
  });
  for (const css of option("click", "").split(",").filter(Boolean))
    await page.locator(`${css}:visible`).first().click();
  if (option("type")) {
    await page.locator("[data-sf-q]").fill(option("type"));
    await page.waitForFunction(() => window.__scene.calls.some((c) => c.cmd === "scene_lines_find" && c.ok !== null));
  }
  const out = option("shot", "test-media/ผลเทส/encode-คืนนี้/ภาพ-2.6/ลอง.png");
  await page.screenshot({ path: out });
  const calls = await page.evaluate(() =>
    window.__scene.calls
      .filter((c) => /^scene_(lines|add|list_save)/.test(c.cmd))
      .map((c) => `${c.cmd} ${JSON.stringify(c.args)} ${c.ok ? "ได้" : "ไม่ได้"}`),
  );
  console.log(`คำสั่งที่หน้าจอส่ง\n${calls.join("\n") || "ไม่มี"}\nภาพ ${out}`);
  if (errors.length) console.log(`หน้าล้ม ${errors.join(" | ")}`);
  await browser.close();
  mirror.close();
}
