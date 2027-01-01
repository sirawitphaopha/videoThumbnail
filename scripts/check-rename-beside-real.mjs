// เปลี่ยนชื่อหนังในโปรแกรมจริงแล้วซับข้างหนังต้องตามไป ไฟล์ที่ไปไม่ได้ต้องขึ้นแถบเตือนพร้อมชื่อ (BUGS ข้อ 1526)
// ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-rename-beside-real.mjs
// เพิ่มโฟลเดอร์ทดสอบต่อท้ายโฟลเดอร์หนังเดิม แล้วถอดออกตอนจบ หนังจริงกับของที่จำไว้ไม่ถูกแตะ
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { connect, sleep } from "./lib/cdp-client.mjs";
import { realClip } from "./lib/real-film.mjs";

const DIR = "D:/dev/tmp/ชั้นเทสไฟล์ข้างหนัง",
  ROOT = DIR.replaceAll("/", "\\"),
  OLD = "ก่อนเปลี่ยน (2025)",
  NEW = "หลังเปลี่ยน (2025)";
rmSync(DIR, { recursive: true, force: true });
mkdirSync(DIR, { recursive: true });
realClip(`${DIR}/${OLD}.mkv`, { secs: 4, fps: 24, gop: 48 });
writeFileSync(`${DIR}/${OLD}.th.srt`, "1\n00:00:01,000 --> 00:00:02,000\nซับทดสอบ\n");
writeFileSync(`${DIR}/${OLD}.nfo`, "<movie/>");
writeFileSync(`${DIR}/${NEW}.nfo`, "<movie>มีอยู่ก่อน</movie>");

const c = await connect();
const ev = (f, ...a) => c.evaluate(`(${f})(${a.map((x) => JSON.stringify(x)).join(",")})`);
const inv = (cmd, args = {}) =>
  c.evaluate(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args)})`);
let pass = 0,
  fail = 0;
const check = (name, ok, info = "") => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✅" : "❌"} ${name}${info ? `  ${info}` : ""}`);
};
const until = async (f, ms = 20000) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(150)) {
    const got = await f().catch(() => null);
    if (got) return got;
  }
  return null;
};
const mine = async () => (await inv("get_library")).movies.find((m) => m.path.startsWith(ROOT) && !m.missing);
const mouse = (type, x, y, button = "right") =>
  c.send("Input.dispatchMouseEvent", { type, x, y, button, clickCount: type === "mouseMoved" ? 0 : 1 });

const { folders } = (await inv("get_settings")).settings;
const real = (await inv("get_library")).movies.length;
try {
  await inv("set_settings", { patch: { folders: [...folders, ROOT] } });
  await inv("scan_library");
  const film = await until(mine, 90000);
  check("คลังเห็นหนังทดสอบ", !!film);
  await ev(() => {
    const tabs = [...document.querySelectorAll("[data-navbar] button")];
    tabs.find((x) => x.querySelector(".navtxt")?.textContent.trim() === "ดูหนัง")?.click();
  });
  await sleep(600);
  await ev((path, id) => window.__watchOpen(path, id, 0), film.path, film.id);
  const opened = await until(async () => (await inv("mpv_dev_props", { names: ["path"] }))?.[0] === film.path);
  check("หน้าดูหนังเปิดหนังทดสอบ", opened);
  const at = await until(() =>
    ev(() => {
      const r = document.querySelector("[data-vframe]")?.getBoundingClientRect();
      const play = document.querySelector("[data-wplay]");
      return r?.width && play?.getAttribute("aria-disabled") !== "true"
        ? { x: r.x + r.width / 2, y: r.y + r.height / 2 }
        : null;
    }),
  );
  await sleep(800);
  await inv("mpv_watch_pause", { paused: true });
  for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) await mouse(type, at.x, at.y);
  check("เมนูมีข้อเปลี่ยนชื่อหนัง", await until(() => ev(() => !!document.querySelector('[data-mm="rename"]'))));
  await c.click('[data-mm="rename"]');
  const box = "[data-rename-ask] [data-rename] input";
  await until(() => ev((sel) => !!document.querySelector(sel), box));
  await ev(
    (sel, v) => {
      const el = document.querySelector(sel);
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, v);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    },
    box,
    NEW,
  );
  await sleep(400);
  await c.click(box);
  await c.key("Enter");
  const said = await until(() =>
    ev(() => {
      const t = [...document.querySelectorAll(".toast")].find((x) => x.textContent.includes("ไฟล์ข้างหนัง"));
      return t && { warn: t.classList.contains("warn"), text: t.textContent };
    }),
  );
  check("แถบเตือนบอกชื่อไฟล์ที่ยังอยู่ชื่อเดิม", said?.warn && said.text.includes(`${OLD}.nfo`), said?.text);
  const on = (name) => existsSync(`${DIR}/${name}`);
  check("หนังกับซับได้ชื่อใหม่", on(`${NEW}.mkv`) && on(`${NEW}.th.srt`) && !on(`${OLD}.th.srt`));
  check("ไฟล์ที่ชนชื่ออยู่ครบทั้งสองไฟล์", on(`${OLD}.nfo`) && on(`${NEW}.nfo`));
  const now = await mine();
  check("คลังจำเป็นเรื่องเดิม", now?.id === film.id && now.path.endsWith(`${NEW}.mkv`), now?.name);
} finally {
  await inv("mpv_stop", { unload: true }).catch(() => {});
  await inv("set_settings", { patch: { folders } });
  await inv("scan_library");
  await until(async () => !(await mine()), 60000);
  const left = (await inv("get_library")).movies.length;
  check("หนังจริงในคลังอยู่ครบเท่าเดิม", left === real, `${left} เรื่อง`);
  await c.evaluate("location.reload(); true");
  rmSync(DIR, { recursive: true, force: true });
}
console.log(`ผ่าน ${pass} จาก ${pass + fail} ข้อ`);
c.close();
process.exit(fail ? 1 : 0);
