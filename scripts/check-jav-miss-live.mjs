// เตือนเมื่ออ่านรหัสไม่ออก ไม่แน่ใจ หรือหาไม่เจอ แล้วเปลี่ยนชื่อไฟล์จากหน้าต่างเตือน ในโปรแกรมจริง (BUGS ข้อ 1398 1398.1)
// ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-jav-miss-live.mjs [โฟลเดอร์เก็บภาพ]
// คลิปทดสอบทำเองสามไฟล์ใน D:\dev\tmp\ชั้นเทสเตือนชื่อ เติมโฟลเดอร์นี้ต่อท้ายโฟลเดอร์จริงชั่วคราว แล้วคืนค่าเดิม ไม่แตะหนังจริง
// รหัสที่ใช้เป็นค่ายที่ไม่มีจริง ถามเว็บจริงแล้วต้องหาไม่เจอ ไม่กดยืนยันบันทึก จึงไม่มีข้อมูลลงคลัง
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { existsSync, mkdirSync, rmSync } from "node:fs";
import { connect, sleep } from "./lib/cdp-client.mjs";
import { realClip } from "./lib/real-film.mjs";

const SHOTS = process.argv[2];
const WORD = "ลองเตือน";
const DIR = "D:/dev/tmp/ชั้นเทสเตือนชื่อ";
const NAMES = { unread: `HUN-T976 ${WORD}`, guess: `zzqx998 ${WORD}`, gone: `ZZQX-997 ${WORD}` };
const SAMPLE = `HUN-T975 ${WORD}`;
const FIXED = `ZZQY-996 ${WORD}`;
rmSync(DIR, { recursive: true, force: true });
mkdirSync(DIR, { recursive: true });
// คลิปสั้นหนึ่งไฟล์เป็นตัวอย่างหนัง อีกสามไฟล์วนท่อนเดิมให้ยาวกว่า 10 นาที โปรแกรมจึงนับเป็นหนัง (BUGS ข้อ 1397.6)
realClip(`${DIR}/${SAMPLE}.mp4`, { secs: 4, fps: 24, size: "320x180" });
for (const n of Object.values(NAMES))
  execFileSync(
    resolve("src-tauri/tools/ffmpeg.exe"),
    ["-v", "error", "-nostdin", "-stream_loop", "170", "-i", `${DIR}/${SAMPLE}.mp4`, "-c", "copy", `${DIR}/${n}.mp4`],
    { windowsHide: true },
  );

const c = await connect();
let bad = 0,
  all = 0;
const check = (name, ok, got = "") => {
  all++;
  if (!ok) bad++;
  console.log(`${ok ? "✅" : "❌"} ${name}${got === "" ? "" : "  " + JSON.stringify(got)}`);
};
const inv = (cmd, args = {}) =>
  c.evaluate(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args)})`);
const until = async (js, ms = 15000) => {
  for (const t = Date.now(); Date.now() - t < ms; await sleep(150)) {
    const r = await c.evaluate(js).catch(() => null);
    if (r) return r;
  }
  return null;
};
const type = (sel, v) =>
  c.evaluate(`(() => { const e = document.querySelector(${JSON.stringify(sel)});
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(e, ${JSON.stringify(v)});
    e.dispatchEvent(new Event("input", { bubbles: true })); return true; })()`);
const scan = async (done) => {
  await inv("scan_library");
  for (let i = 0; i < 100; i++) {
    const r = await inv("get_library");
    if (!r.scanning && done(r.movies)) return r.movies;
    await sleep(300);
  }
  return [];
};
/** หน้าจอจำค่าตั้งไว้ตอนเปิด เปลี่ยนโฟลเดอร์จากข้างนอกแล้วต้องโหลดใหม่ */
const reload = async () => {
  await c.evaluate("location.reload()").catch(() => {});
  await sleep(1500);
  await until(`!!document.querySelector('button.nav[aria-label="คลังหนังผู้ใหญ่"]')`, 20000);
};
const mine = (m) => m.name.includes(WORD);
/** สภาพหน้าต่างเตือน แถวละเรื่อง กับของที่ล้นกรอบ */
const POP = `(() => { const d = document.querySelector("[data-jav-miss]"); if (!d) return null;
  const box = d.closest("[role=dialog]"), r = box.getBoundingClientRect();
  return { groups: [...d.querySelectorAll("[data-jav-miss-group]")].map((g) => g.dataset.javMissGroup),
    rows: [...d.querySelectorAll("[data-jav-miss-row]")].map((x) => ({ kind: x.dataset.kind, text: x.innerText.replace(/\\s+/g, " ") })),
    fetch: box.querySelector("[data-jav-miss-fetch]").innerText.trim(), off: box.querySelector("[data-jav-miss-fetch]").getAttribute("aria-disabled"),
    inside: r.top >= 0 && r.bottom <= innerHeight, over: [...box.querySelectorAll("*")].filter((e) => e.scrollWidth > e.clientWidth + 1 && e.clientWidth && getComputedStyle(e).overflowX !== "visible").length }; })()`;
const row = (word) =>
  `[...document.querySelectorAll("[data-jav-miss-row]")].find((x) => x.innerText.includes(${JSON.stringify(word)}))`;
const press = (word, btn) => c.evaluate(`${row(word)}?.querySelector(${JSON.stringify(btn)})?.click()`);
const shot = async (name, sel, pad) => {
  if (!SHOTS) return;
  await sleep(450); // หน้าต่างค่อย ๆ ขึ้น ถ่ายตอนหยุดแล้ว
  await c.shot(`${SHOTS}/${name}.png`, sel, pad);
};

const before = (await inv("get_settings")).settings;
try {
  await inv("set_settings", {
    patch: { adultFolders: [...(before.adultFolders ?? []), DIR.replaceAll("/", "\\")], javView: "grid" },
  });
  const movies = (await scan((ms) => ms.filter(mine).length === 4 && ms.filter(mine).every((m) => m.duration))).filter(
    mine,
  );
  check("เตรียม คลังเห็นคลิปทดสอบสี่ไฟล์", movies.length === 4);
  await reload();
  await c.evaluate(`document.querySelector('button.nav[aria-label="คลังหนังผู้ใหญ่"]').click()`);
  await until(`document.querySelectorAll('[data-pageslot="adult"] [data-jav-open-batch]').length > 0`);
  await sleep(1200);
  const search = `input[aria-label="ค้นหาคลังหนังผู้ใหญ่"]`;
  const box =
    await c.evaluate(`(() => { const e = [...document.querySelectorAll(${JSON.stringify(search)})].find((x) => x.getClientRects().length);
    if (!e) return false; e.setAttribute("data-miss-search", ""); return true; })()`);
  check("เตรียม เจอช่องค้นหา", box);
  await type("[data-miss-search]", WORD);
  await sleep(900);

  await c.evaluate(`document.querySelector("[data-jav-open-batch]").click()`);
  const first = await until(POP);
  if (!first) throw new Error("หน้าต่างเตือนไม่ขึ้น");
  check("เปิดหน้าต่างดึงข้อมูลแล้วเตือนขึ้นมาเอง ทั้งอ่านไม่ออกและไม่แน่ใจ", first?.groups.join() === "unread,guess", first?.groups);
  check("เรื่องที่อ่านรหัสได้แน่นอนไม่โดนเตือน", first && !first.rows.some((x) => x.text.includes("ZZQX-997 ลอง")));
  check(
    "เรื่องที่ไม่แน่ใจบอกรหัสที่เดา",
    first?.rows.some((x) => x.kind === "guess" && x.text.includes("เดาว่าเป็น ZZQX-998")),
  );
  check("ยังไม่ได้แก้สักเรื่อง ปุ่มดึงกดไม่ได้", first?.off === "true", first?.fetch);
  check("หน้าต่างอยู่ในจอ ไม่มีของล้น", first?.inside && !first.over, first && { inside: first.inside, over: first.over });
  await shot("เตือนตอนเปิด", "[role=dialog]:has([data-jav-miss])");

  check("ตัวอย่างหนังไม่โดนเตือน", first && !first.rows.some((x) => x.text.includes("HUN-T975")));
  const pill = await c.evaluate(
    `(() => { const r = [...document.querySelectorAll("[data-jav-batch-wrap] tbody tr")].find((x) => x.innerText.includes("HUN-T975")); return { pill: r?.querySelector("[data-jav-sample]")?.innerText, on: r?.querySelector("[data-jav-pick]").getAttribute("aria-checked"), all: document.querySelectorAll("[data-jav-batch-wrap] [data-jav-sample]").length }; })()`,
  );
  check(
    "ในตารางมีป้ายตัวอย่างหนังเฉพาะคลิปสั้น และไม่เลือกให้",
    pill.pill === "ตัวอย่างหนัง" && pill.on === "false" && pill.all === 1,
    pill,
  );

  await press("zzqx998", "[data-jav-miss-sure]");
  await press("HUN-T976", "[data-jav-miss-rename]");
  await until(`!!document.querySelector("[data-jav-miss] [data-rename] input")`);
  await type("[data-jav-miss] [data-rename] input", FIXED);
  await sleep(500);
  await shot("กำลังเปลี่ยนชื่อ", "[role=dialog]:has([data-jav-miss])");
  await c.click("[data-jav-miss] [data-rename] .btn-main");
  const fixed = await until(
    `(() => { const p = ${POP}; return p && p.rows.every((x) => x.kind === "ok") ? p : null; })()`,
  );
  check("เปลี่ยนชื่อไฟล์บนดิสก์จริง", existsSync(`${DIR}/${FIXED}.mp4`) && !existsSync(`${DIR}/${NAMES.unread}.mp4`));
  check(
    "แก้แล้วบอกรหัสใหม่ ปุ่มดึงนับสองเรื่อง",
    fixed?.rows.some((x) => x.text.includes("รหัส ZZQY-996")) && /\(2\)/.test(fixed.fetch) && !fixed.off,
    fixed,
  );

  await c.click("[data-jav-miss-fetch]");
  await until(`!document.querySelector("[data-jav-miss]")`, 3000);
  const gone = await until(POP, 150000);
  check("ดึงแล้วหาไม่เจอ เตือนขึ้นมาอีกครั้งครบสองเรื่อง", gone?.groups.join() === "notfound" && gone.rows.length === 2, gone);
  check(
    "บอกว่ากี่เว็บไม่มีเรื่องนี้",
    gone?.rows.every((x) => /ไม่มี ZZQ[XY]-99\d ใน \d+ เว็บที่ตอบมา/.test(x.text)),
  );
  await shot("หาไม่เจอ", "[role=dialog]:has([data-jav-miss])");
  await c.click("[data-jav-miss-later]");
  await sleep(400);
  const cell = await c.evaluate(
    `({ rename: document.querySelectorAll('[data-jav-miss-open="notfound"]').length, all: document.querySelector("[data-jav-miss-all]")?.innerText.trim() })`,
  );
  check("ปิดแล้วในตารางยังมีปุ่มเปลี่ยนชื่อ และปุ่มเปิดรายการบนหัวหน้าต่าง", cell.rename === 2 && /\(2\)/.test(cell.all ?? ""), cell);
  await shot("ตารางหลังปิดเตือน", ".jbatch-top", 10);
  await c.click("[data-jav-miss-all]");
  check("กดปุ่มบนหัวหน้าต่างแล้วเปิดรายการได้อีก", (await until(POP, 3000))?.rows.length === 2);
  await c.click("[data-jav-miss-later]");
  await sleep(300);
  await c.click("[data-jav-close]");
  await sleep(400);

  // แผงรายละเอียดของเรื่องที่อ่านไม่ออก
  await inv("rename_movie", { id: movies.find((m) => m.name === NAMES.unread).id, stem: NAMES.unread });
  await sleep(600);
  await c.evaluate(
    `[...document.querySelectorAll('[data-pageslot="adult"] [data-movie]')].find((x) => x.dataset.movie.includes("HUN-T976"))?.click()`,
  );
  await until(`!!document.querySelector("[data-jav-name-hint]")`, 5000);
  await sleep(700); // แผงเลื่อนเข้ามาจนหยุด
  await c.evaluate(`document.querySelector("[data-jav-name-hint]")?.scrollIntoView({ block: "center" })`);
  await sleep(300);
  const hint = await until(
    `(() => { const e = document.querySelector("[data-jav-name-hint]"); return e && { kind: e.dataset.javNameHint, text: e.innerText.replace(/\\s+/g, " "), over: e.scrollWidth > e.clientWidth + 1 }; })()`,
    5000,
  );
  check(
    "แผงรายละเอียดบอกว่าอ่านรหัสไม่ออก มีปุ่มเปลี่ยนชื่อไฟล์",
    hint?.kind === "unread" && hint.text.includes("เปลี่ยนชื่อไฟล์") && !hint.over,
    hint,
  );
  await shot("แผงรายละเอียด", "[data-jav-card]", 10);
  await c.click("[data-jav-name-hint] button");
  check(
    "กดแล้วเปิดหน้าต่างเปลี่ยนชื่อของเรื่องนั้น",
    !!(await until(`document.querySelector("[data-rename-ask] input")?.value.includes("HUN-T976")`, 4000)),
  );
  await c.key("Escape");
} finally {
  await c.evaluate(`document.querySelector("[data-jav-miss-later]")?.click()`).catch(() => {});
  await sleep(300);
  await c
    .evaluate(
      `document.querySelector("[data-jav-close]")?.click(); document.querySelector('[data-pageslot="adult"] [data-detailclose]')?.click()`,
    )
    .catch(() => {});
  if (await c.evaluate(`!!document.querySelector("[data-miss-search]")`).catch(() => false))
    await type("[data-miss-search]", "");
  await inv("set_settings", { patch: { adultFolders: before.adultFolders ?? [], javView: before.javView } });
  await scan((ms) => !ms.some(mine));
  await reload();
  rmSync(DIR, { recursive: true, force: true });
}
const now = await inv("get_settings");
check(
  "คืนโฟลเดอร์คลังกับมุมมองเหมือนเดิม",
  JSON.stringify(now.settings.adultFolders) === JSON.stringify(before.adultFolders) &&
    now.settings.javView === before.javView,
);
check("คลังไม่มีคลิปทดสอบเหลือ", !(await inv("get_library")).movies.some(mine));
console.log(`\n${bad ? "❌" : "✅"} ผ่าน ${all - bad} จาก ${all} ข้อ`);
process.exit(bad ? 1 : 0);
