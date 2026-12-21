// part-1 · ส่วนหนึ่งของ check-subprefs.mjs บรรทัด 1 ถึง 90 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { connect, sleep } from "../lib/cdp-client.mjs";

const DIR = path.join(tmpdir(), "medikammer-check-subprefs").replace(/\\/g, "/");
rmSync(DIR, { recursive: true, force: true });
mkdirSync(DIR, { recursive: true });
const SRC = `${DIR}/prefs-test.srt`;
// บรรทัด 1 ขึ้น 0.3 วินาที · บรรทัด 2 ขึ้น 9 วินาที · บรรทัด 3 ห่างบรรทัดก่อน 20 ms · บรรทัด 4 ปกติ
writeFileSync(
  SRC,
  "1\n00:00:01,000 --> 00:00:01,300\nสั้น\n\n2\n00:00:02,000 --> 00:00:11,000\nบรรทัดนี้ขึ้นนานเก้าวินาที\n\n3\n00:00:11,020 --> 00:00:13,000\nชิดบรรทัดก่อนแค่ยี่สิบมิลลิวินาที\n\n4\n00:00:15,000 --> 00:00:17,000\nบรรทัดปกติ\n",
  "utf8",
);

const c = await connect();
const q = (js) => c.evaluate(`(async () => { ${js} })()`);
const results = [];
const check = (name, ok, note = "") => {
  results.push(!!ok);
  console.log(`${ok ? "✅" : "❌"} ${name}${note !== "" ? " · " + note : ""}`);
};
const waitFor = async (js, ms = 8000) => {
  const t = Date.now();
  while (Date.now() - t < ms) {
    if (await q(js)) return true;
    await sleep(120);
  }
  return false;
};
const nav = async (...labels) => {
  await q(
    `[...document.querySelectorAll('[data-navbar] button')].find((x) => ${JSON.stringify(labels)}.includes(x.querySelector('.navtxt')?.textContent.trim()))?.click(); return 1;`,
  );
  await sleep(700);
};
const toSettings = async () => {
  await nav("Settings", "ตั้งค่า");
  await c.setNav("subtitle");
  await sleep(300);
};
const toSub = () => nav("Subtitle", "ซับไตเติล");
const setNum = async (k, v) => {
  await q(
    `const i = document.querySelector('[data-sub-num=${k}]'); i.focus(); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, ${JSON.stringify(String(v))}); i.dispatchEvent(new Event('input', { bubbles: true })); return 1;`,
  );
  await sleep(80);
  await q(`document.querySelector('[data-sub-num=${k}]').blur(); return 1;`);
  await sleep(150);
};
const seg = async (row, label) => {
  await q(
    `[...document.querySelectorAll('[data-sub-row=${row}] button')].map((b) => [b, b.textContent.trim()]).sort((x, y) => (y[1] === ${JSON.stringify(label)}) - (x[1] === ${JSON.stringify(label)})).find(([, t]) => t.startsWith(${JSON.stringify(label)}))?.[0].click(); return 1;`,
  );
  await sleep(150);
};
const prefs = () => q("return JSON.parse(localStorage.getItem('movieShelf.subPrefs') || '{}');");
const probs = () =>
  q(
    "return [...document.querySelectorAll('[data-pad-prob]')].map((b) => b.dataset.padProb + ':' + b.textContent.replace(/\\s+/g, ' ').trim());",
  );
const clickBtn = (text, scope = "document") =>
  q(
    `[...${scope}.querySelectorAll('button')].find((b) => b.textContent.trim() === ${JSON.stringify(text)})?.click(); return 1;`,
  );
const saveAs = async (target) => {
  await clickBtn("บันทึกเป็นไฟล์ใหม่");
  await waitFor("return !!document.querySelector('[role=dialog]');");
  await q(`window.__subSaveAs = ${JSON.stringify(target)}; return 1;`);
  await q(
    "[...document.querySelectorAll('[role=dialog] button')].find((b) => b.textContent.trim() === 'เปลี่ยนที่เก็บ')?.click(); return 1;",
  );
  await sleep(400);
  await q(
    "[...document.querySelectorAll('[role=dialog] button')].find((b) => b.textContent.trim() !== 'ยกเลิก' && b.textContent.trim().endsWith('บันทึก'))?.click(); return 1;",
  );
  await waitFor("return !document.querySelector('[role=dialog]');");
  await sleep(500);
};
const head = (f) => [...readFileSync(f).subarray(0, 3)].map((b) => b.toString(16).padStart(2, "0")).join(" ");

await c.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
const keep = await q("return localStorage.getItem('movieShelf.subPrefs');");
const vkeep = await q("return localStorage.getItem('movieShelf.watchPrefs');");

export {
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
  tmpdir,
  path,
  connect,
  sleep,
  DIR,
  SRC,
  c,
  q,
  results,
  check,
  waitFor,
  nav,
  toSettings,
  toSub,
  setNum,
  seg,
  prefs,
  probs,
  clickBtn,
  saveAs,
  head,
  keep,
  vkeep,
};
