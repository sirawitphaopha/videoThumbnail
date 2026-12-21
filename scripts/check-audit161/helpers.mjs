// helpers · ส่วนหนึ่งของ check-audit161.mjs แบ่งตามหัวข้อ (BUGS ข้อ 936) ไฟล์หลักนำเข้าตามลำดับ ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { spawn } from "child_process";
import { createRequire } from "module";

if (process.platform === "win32") process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0";
const BASE = "http://127.0.0.1:1420",
  URL = `${BASE}/docs/mockups/theme-live-app.html`;
const MOVIE = "D:\\หนัง\\ดาวเหนือ (2023).mkv";
const up = async () => {
  try {
    return (await fetch(URL)).ok;
  } catch {
    return false;
  }
};

// ---------------------------------------------------------------- ตัวช่วย
const nav = (p, label) =>
  p.evaluate((l) => {
    const b = [...document.querySelectorAll("[data-navbar] button")].find(
      (x) => x.querySelector(".navtxt")?.textContent.trim() === l,
    );
    if (!b) throw new Error("ไม่เจอเมนู " + l);
    b.click();
  }, label);
const click = (p, sel) =>
  p.evaluate((s) => {
    const e = document.querySelector(s);
    if (!e) throw new Error("ไม่เจอ " + s);
    e.click();
  }, sel);
const clickText = (p, text, sel = "button,[role=tab],a") =>
  p.evaluate(
    ([t, s]) => {
      const vis = (e) => {
        const r = e.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      };
      const all = [...document.querySelectorAll(s)].filter(vis);
      const hit = all.find((e) => e.innerText.trim() === t) ?? all.find((e) => e.innerText.trim().startsWith(t));
      if (!hit) throw new Error("ไม่เจอปุ่ม " + t);
      hit.click();
    },
    [text, sel],
  );
const pick = (p, path) =>
  p.evaluate((x) => {
    window.__pickNext = x;
  }, path);
/** สลับคำตอบของคำสั่งในระบบจำลอง · body เป็นฟังก์ชัน async ได้ตัวแปร a · เรียกตัวเดิมด้วย await window.__fxOverBase.<คำสั่ง>(a) */
const over = (p, cmd, body) =>
  p.evaluate(
    ([c, b]) => {
      const AF = Object.getPrototypeOf(async function () {}).constructor;
      (window.__fxOver ??= {})[c] = new AF("a", b);
    },
    [cmd, body],
  );
/** สลับคำตอบตั้งแต่ก่อนหน้าโหลด (คำสั่งที่โปรแกรมเรียกตอนเปิด) แล้วโหลดหน้าใหม่ */
const overBoot = async (p, cmd, body) => {
  await p.addInitScript(
    ([c, b]) => {
      const AF = Object.getPrototypeOf(async function () {}).constructor;
      (window.__fxOver ??= {})[c] = new AF("a", b);
    },
    [cmd, body],
  );
  await p.reload();
  await p.waitForSelector("[data-navbar]");
  await wait(p, 1500);
};
const text = (p, sel) => p.evaluate((s) => document.querySelector(s)?.innerText ?? null, sel);
const wait = (p, ms) => p.waitForTimeout(ms);
/** เรียกฟังก์ชันจากไฟล์ ts ในหน้า · fn เป็นข้อความ body ที่ได้ตัวแปร m (โมดูล) กับ a (ค่าที่ส่ง) */
const mod = (p, file, body, arg) =>
  p.evaluate(async ([f, b, a]) => new Function("m", "a", b)(await import(f), a), [file, body, arg]);

// ---------------------------------------------------------------- ข้อตรวจ แต่ละข้อเปิดหน้าใหม่ ข้อมูลตัวอย่างชุดเดิม
const T = {};

export { spawn, createRequire, BASE, URL, MOVIE, up, nav, click, clickText, pick, over, overBoot, text, wait, mod, T };
