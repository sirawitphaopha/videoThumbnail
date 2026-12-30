// ปุ่มเว็บที่ดึงข้อมูลในตั้งค่าคลังหนังผู้ใหญ่ ในโปรแกรมจริง (BUGS ข้อ 1417.8) ไม่ถามเว็บ ไม่ดึงข้อมูล
// ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-jav-site-skip-live.mjs · จบแล้วคืนค่าเว็บที่ปิดไว้เหมือนเดิม
import { connect, sleep } from "./lib/cdp-client.mjs";

const c = await connect();
let bad = 0;
const check = (name, ok, got = "") => {
  if (!ok) bad++;
  console.log(`${ok ? "✅" : "❌"} ${name}${got === "" ? "" : "  " + JSON.stringify(got)}`);
};
const inv = (cmd, args = {}) =>
  c.evaluate(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args)})`);
const saved = async () => (await inv("get_settings")).settings;
const ROW = `document.querySelector("[data-jav-sites]")`;
const buttons = () =>
  c.evaluate(
    `[...${ROW}.querySelectorAll("[data-jav-ask-site]")].map((b) => ({ site: b.dataset.javAskSite, on: b.getAttribute("aria-pressed") === "true", bg: getComputedStyle(b).backgroundImage + getComputedStyle(b).backgroundColor }))`,
  );
const press = async (site) => {
  await c.evaluate(`${ROW}.querySelector('[data-jav-ask-site="${site}"]').click()`);
  await sleep(500);
};

const before = await saved();
const off = before.javSiteSkip ?? [];
try {
  await c.evaluate(`document.querySelector('button.nav[aria-label="ตั้งค่า"]')?.click()`);
  await sleep(800);
  await c.evaluate(
    `[...document.querySelectorAll("[data-setnav]")].find((b) => b.innerText.trim() === "คลังหนังผู้ใหญ่")?.click()`,
  );
  for (let i = 0; i < 30 && !(await c.evaluate(`!!${ROW}`)); i++) await sleep(200);
  const first = await buttons();
  check("มีปุ่มครบ 19 เว็บ", first.length === 19, first.length);
  check(
    "ปุ่มบอกตรงกับค่าที่บันทึกไว้",
    first.every((b) => b.on === !off.includes(b.site)),
    off,
  );
  const site = first.find((b) => b.on).site;
  await press(site);
  const mid = (await buttons()).find((b) => b.site === site);
  check(`กดปิด ${site} ปุ่มเปลี่ยนสีและบันทึก`, !mid.on && (await saved()).javSiteSkip.includes(site));
  check("ปุ่มปิดกับเปิดสีต่างกัน", mid.bg !== first.find((b) => b.site === site).bg);
  check("ไม่ไปแตะเว็บที่เอาปก", JSON.stringify((await saved()).javCoverSkip) === JSON.stringify(before.javCoverSkip));
  await press(site);
  check(`กดเปิด ${site} คืน`, !(await saved()).javSiteSkip.includes(site));
} finally {
  await inv("set_settings", { patch: { javSiteSkip: off } });
  check("คืนเว็บที่ปิดไว้เหมือนเดิม", JSON.stringify((await saved()).javSiteSkip) === JSON.stringify(off), off);
  await c.close();
}
process.exit(bad ? 1 : 0);
