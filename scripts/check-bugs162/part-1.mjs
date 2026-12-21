// part-1 · ส่วนหนึ่งของ check-bugs162.mjs บรรทัด 1 ถึง 216 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// มี ตัวช่วย · ข้อตรวจ แต่ละข้อเปิดหน้าใหม่ ข้อมูลตัวอย่างชุดเดิม · 162.1 นับตัวอักษรต่อวินาทีแบบไทย · 162.2 หน้าแก้ซับ Ctrl+A เลือกทุกบรรทัดได้ทุกที่ F3 ค้นต่อไปใช้ได้ตอนหน้าต่างค้นหาเปิด (ผู้ช่วยตรวจทาน F21)
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { spawn } from "child_process";
import { createRequire } from "module";
import { linesOf } from "../lib/lines.mjs";

if (process.platform === "win32") process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0";
const BASE = "http://127.0.0.1:1420",
  URL = `${BASE}/docs/mockups/theme-live-app.html`;
const SUB_MOVIE = "D:\\หนัง\\ฉากตัด (2024).mkv"; // ข้อมูลตัวอย่างของหน้าแก้ซับ (SE_PATH ใน theme-live-app.html)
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
/** สลับคำตอบของคำสั่งในระบบจำลอง · body เป็นฟังก์ชัน async ได้ตัวแปร a · เรียกตัวเดิมด้วย await window.__fxOverBase.<คำสั่ง>(a) */
const over = (p, cmd, body) =>
  p.evaluate(
    ([c, b]) => {
      const AF = Object.getPrototypeOf(async function () {}).constructor;
      (window.__fxOver ??= {})[c] = new AF("a", b);
    },
    [cmd, body],
  );
const wait = (p, ms) => p.waitForTimeout(ms);
/** เรียกฟังก์ชันจากไฟล์ ts ในหน้า · fn เป็นข้อความ body ที่ได้ตัวแปร m (โมดูล) กับ a (ค่าที่ส่ง) */
const mod = (p, file, body, arg) =>
  p.evaluate(async ([f, b, a]) => new Function("m", "a", b)(await import(f), a), [file, body, arg]);

/** เปิดหน้าแก้ซับด้วยซับตัวอย่าง */
const subEdit = async (p) => {
  await nav(p, "ซับไตเติล");
  await wait(p, 300);
  await p.evaluate((x) => window.__subOpen(x), SUB_MOVIE);
  await p.waitForSelector("[data-se-cps]", { timeout: 8000 });
  await wait(p, 600);
};

// ---------------------------------------------------------------- ข้อตรวจ แต่ละข้อเปิดหน้าใหม่ ข้อมูลตัวอย่างชุดเดิม
const T = {};
/** จุดตัดบรรทัดของกล่อง ⓘ ที่อ่านด้วยตาแล้ว · แก้คำแล้วรัน DUMP=1 อ่านจุดตัดใหม่ก่อนแก้ตารางนี้ */
const TIP_LINES = {
  cps: [
    "จำนวนตัวอักษรที่ต้องอ่านต่อหนึ่งวินาที",
    "นับแบบที่ตาเห็น สระบนล่างกับวรรณยุกต์นับรวมกับพยัญชนะ ⏎ ส่วนแท็ก ช่องว่าง วรรคตอน และตัวขึ้นบรรทัดไม่นับ",
    "เกณฑ์เตือน เกิน 20 ตัวต่อวินาทีคนส่วนใหญ่อ่านไม่ทัน ⏎ ช่องนี้กับช่องในตารางจะเป็นสีเตือน",
    "แนะนำยืดเวลาจบ ตัดคำ หรือแยกเป็นสองบรรทัด",
  ],
  keys: [
    "คีย์ลัดของทุกหน้า ตั้งใหม่แล้วใช้ได้ทันทีโดยไม่ต้องเปิดโปรแกรมใหม่",
    "แก้คีย์ กดปุ่มแก้ไขท้ายแถว แล้วกดคีย์ที่ต้องการในช่องรับคีย์ ⏎ คำสั่งหนึ่งมีได้ถึงสี่คีย์ และเอาคีย์ออกจนไม่มีเลยก็ได้",
    "คีย์ชนกัน คีย์เดียวกันใช้ได้กับคำสั่งเดียวในหน้าเดียวกัน ⏎ ตั้งคีย์ที่คำสั่งอื่นใช้อยู่แล้ว คีย์จะย้ายมาที่คำสั่งนี้",
    "ตอนพิมพ์ในช่อง คีย์ที่ไม่มี Ctrl หรือ Alt เป็นคีย์พิมพ์ตัวอักษร ⏎ จึงใช้ได้เฉพาะตอนไม่ได้พิมพ์ในช่อง",
    "แนะนำตั้งคีย์ที่มี Ctrl นำหน้า ซึ่งใช้ได้ทุกที่",
  ],
  fixed: [
    "คีย์ที่ทุกโปรแกรมของ Windows ใช้แบบเดียวกัน เช่น Esc ปิดหน้าต่าง ⏎ Tab ย้ายช่อง และลูกศรเลื่อนในรายการ จึงไม่เปิดให้ตั้งใหม่ ⏎ เพื่อให้ช่องและหน้าต่างยังใช้ได้แบบที่คุ้นมือ",
  ],
};

// 162.1 นับตัวอักษรต่อวินาทีแบบไทย -------------------------------------
T[1] = async (p, check) => {
  const r = await mod(
    p,
    "/src/lib/subText.ts",
    `const B = String.fromCharCode(92);
    return { thi: m.readChars("ที่"), tiao: m.readChars("เที่ยว"), nam: m.readChars("น้ำใจ"), punct: m.readChars("ไป!? ไหน... (ครับ)"), en: m.readChars("Hello, world."), mixed: m.readChars("ฉัน OK นะ"),
      cps: m.cps({ text: "{" + B + "i1}ที่นี่{" + B + "i0}" + B + "Nเที่ยว", start: 0, end: 1000 }) };`,
  );
  check(
    "162.1 สระบน สระล่าง วรรณยุกต์ สระอำ นับรวมกับพยัญชนะ ที่ 1 เที่ยว 4 น้ำใจ 3 แบบ Aegisub",
    r.thi === 1 && r.tiao === 4 && r.nam === 3,
    JSON.stringify(r),
  );
  check(
    "162.1 ไม่นับวรรคตอนกับช่องว่าง ไป!? ไหน... (ครับ) ได้ 8 Hello, world. ได้ 10",
    r.punct === 8 && r.en === 10 && r.mixed === 6,
    JSON.stringify(r),
  );
  check("162.1 ตัวต่อวินาทีของหน้าแก้ซับไม่นับแท็กกับตัวขึ้นบรรทัด ที่นี่ เที่ยว ใน 1 วินาทีได้ 6", r.cps === 6, JSON.stringify(r));
  const v = await mod(
    p,
    "/src/components/subviewer/TextView.tsx",
    `return [m.cpsChars("ที่นี่ไม่มีใครรู้"), m.cpsChars("น้ำใจ ไม่เคยเปลี่ยน!")];`,
  );
  check("162.1 ตัวดูซับใช้ตัวนับเดียวกัน ที่นี่ไม่มีใครรู้ 9 น้ำใจ ไม่เคยเปลี่ยน! 13", v[0] === 9 && v[1] === 13, JSON.stringify(v));
  // ช่องตัวต่อวินาทีใต้ช่องพิมพ์กับคอลัมน์ในตารางใช้ตัวนับใหม่
  await subEdit(p);
  const ui = await p.evaluate(async () => {
    const row =
      document.querySelector("[data-se-grid] tbody tr.sel, [data-se-grid] tbody tr[aria-selected=true]") ??
      document.querySelector("[data-se-grid] tbody tr");
    return { box: document.querySelector("[data-se-cps]")?.innerText ?? null, row: !!row };
  });
  check("162.1 ช่องตัวต่อวินาทีใต้ช่องพิมพ์ขึ้นตัวเลข", !!ui.box && /\d+ ตัวต่อวินาที/.test(ui.box), JSON.stringify(ui));
  // กล่อง ⓘ ของช่องนี้บอกวิธีนับใหม่ จุดตัดบรรทัดตรงความหมาย (หน้าต่าง 1280 × 800)
  await click(p, '[data-info="ตัวอักษรต่อวินาที"]');
  await p.waitForSelector('[data-tip="ตัวอักษรต่อวินาที"]');
  await wait(p, 300);
  const lines = await linesOf((code) => p.evaluate(`(async () => { ${code} })()`), '[data-tip="ตัวอักษรต่อวินาที"]');
  if (process.env.DUMP) console.log(JSON.stringify(lines, null, 1));
  const want = TIP_LINES.cps;
  check(
    "162.1 กล่อง ⓘ ตัวอักษรต่อวินาทีบอกว่าสระบนล่างวรรณยุกต์นับรวมกับพยัญชนะ ตัดบรรทัดตามที่ตรวจไว้",
    !!lines && JSON.stringify(lines) === JSON.stringify(want),
    JSON.stringify(lines),
  );
};

// 162.2 หน้าแก้ซับ Ctrl+A เลือกทุกบรรทัดได้ทุกที่ F3 ค้นต่อไปใช้ได้ตอนหน้าต่างค้นหาเปิด (ผู้ช่วยตรวจทาน F21) ---------
const seState = (p) =>
  p.evaluate(() => {
    const s = window.__subEdit.get();
    return {
      sel: s.sel.length,
      active: s.active,
      n: s.doc.events.length,
      text: s.doc.events.find((e) => e.id === s.active)?.text ?? "",
    };
  });
const blur = (p) =>
  p.evaluate(() => {
    document.activeElement?.blur?.();
  });
T[2] = async (p, check) => {
  await subEdit(p);
  await blur(p);
  await p.keyboard.press("Control+KeyA");
  await wait(p, 200);
  const all = await seState(p);
  check("162.2 Ctrl+A ตอนไม่ได้โฟกัสตารางเลือกทุกบรรทัด", all.sel === all.n && all.n > 1, JSON.stringify(all));
  // ในช่องพิมพ์ Ctrl+A ยังเลือกข้อความในช่อง ไม่เลือกทุกบรรทัด
  await p.evaluate(() => {
    const s = window.__subEdit.get();
    window.__subEdit.select([s.doc.events[3].id], s.doc.events[3].id);
  });
  await wait(p, 200);
  await p.focus("[data-se-text]");
  await p.keyboard.press("Control+KeyA");
  await wait(p, 200);
  const inField = await seState(p);
  const fieldSel = await p.evaluate(() => {
    const t = document.querySelector("[data-se-text]");
    return t.selectionEnd - t.selectionStart;
  });
  check(
    "162.2 Ctrl+A ในช่องพิมพ์เลือกข้อความในช่อง ไม่เลือกทุกบรรทัด",
    inField.sel === 1 && fieldSel > 0,
    JSON.stringify({ inField, fieldSel }),
  );
  // F3 ระหว่างหน้าต่างค้นหาเปิด ไปบรรทัดที่มีคำถัดไปทีละบรรทัด
  await blur(p);
  await p.evaluate(() =>
    window.__subEdit.select([window.__subEdit.get().doc.events[0].id], window.__subEdit.get().doc.events[0].id),
  );
  await wait(p, 200);
  await p.keyboard.press("Control+KeyF");
  await p.waitForSelector("[data-find-text]");
  await wait(p, 300);
  await p.fill("[data-find-text]", "ดาว");
  const seen = [];
  for (let i = 0; i < 3; i++) {
    await p.keyboard.press("F3");
    await wait(p, 250);
    seen.push(await seState(p));
  }
  const open = await p.evaluate(() => !!document.querySelector("[data-find]"));
  check(
    "162.2 F3 ตอนหน้าต่างค้นหาเปิดไปบรรทัดที่มีคำค้นทีละบรรทัด หน้าต่างยังเปิดอยู่",
    open && seen.every((x) => x.text.includes("ดาว")) && new Set(seen.map((x) => x.active)).size === 3,
    JSON.stringify({ open, seen }),
  );
  // คีย์ลัดอื่นของหน้ายังไม่ทะลุหน้าต่างค้นหา Ctrl+A ในหน้าต่างไม่เลือกทุกบรรทัด
  await p.focus("[data-find-text]");
  await p.keyboard.press("Control+KeyA");
  await wait(p, 200);
  const st = await seState(p);
  check("162.2 คีย์ลัดอื่นยังไม่ทำงานตอนหน้าต่างค้นหาเปิด", st.sel === 1, JSON.stringify(st));
};

export {
  spawn,
  createRequire,
  linesOf,
  BASE,
  URL,
  SUB_MOVIE,
  up,
  nav,
  click,
  clickText,
  over,
  wait,
  mod,
  subEdit,
  T,
  TIP_LINES,
  seState,
  blur,
};
